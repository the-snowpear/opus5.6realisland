// 山体材质：沿层理投影的石英砂岩 + 岩阶苔草 + 海浪浸润 + 玉髓晶体。
#include <xs_common>
#include <xs_world>
#include <xs_lighting>
#include <xs_strata>

uniform float uNight;
uniform mat4 uInscriptions[INSCRIPTION_COUNT];
uniform vec2 uInscriptionSpans[INSCRIPTION_COUNT];
uniform sampler2D uInscriptionMap;  // 近似有向距离，0.5 为笔画边缘

in vec3 vWorld;
in vec3 vNormal;
in vec4 vSurface;  // r 天光遮蔽 g 凸度 b 草木 a 玉髓
in vec2 vAux;      // x 层理偏移 y 层理硬度
out vec4 fragColor;

const float STRATA_RANGE = 80.0;
#if PARALLAX_STEPS > 0 && !defined(MIRROR_PASS)
/** 近处崖面的视差位移：沿视线在主投影方向的高度场中步进，返回世界空间偏移。 */
vec3 parallax(vec3 q, vec3 dx, vec3 dy, vec3 v, vec3 n, float side, float amount, float phase) {
  const float DEPTH = 0.62;
  const float SCALE = 1.0 / 11.0;
  bool alongZ = side > 0.5;
  vec4 grad = (alongZ ? vec4(dx.xy, dy.xy) : vec4(dx.zy, dy.zy)) * SCALE;
  vec3 ray = -v / max(dot(v, n), 0.3) * DEPTH * amount;
  float before = 0.0;
  float gapBefore = 0.0;
  for (int i = 0; i < PARALLAX_STEPS; i++) {
    float t = (float(i) + phase) / float(PARALLAX_STEPS);
    vec3 r = q + ray * t;
    vec2 uv = alongZ ? r.xy + vec2(37.0, 11.0) : r.zy;
    float gap = t - (1.0 - textureGrad(uAlbedoMaps, vec3(uv * SCALE, CLIFF), grad.xy, grad.zw).a) * 1.35 + 0.18;
    if (gap >= 0.0) return ray * mix(before, t, gapBefore / min(gapBefore - gap, -1e-4));
    before = t;
    gapBefore = gap;
  }
  return ray;
}
#endif

/** 砂岩固有色：岩层冷暖相间，叠加铁锈、地衣与经年雨痕。 */
vec3 weatherCliff(vec3 albedo, vec3 p, float macro, float patchy) {
  float hardness = vAux.y;
  albedo *= 1.0 + hardness * 0.34;
  vec3 gray = vec3(luma(albedo));
  float tone = macro + hardness * 0.12;
  albedo = mix(albedo, gray * vec3(0.9, 0.97, 1.02), smoothstep(0.62, 0.3, tone) * 0.85);
  albedo = mix(albedo, gray * vec3(1.5, 0.96, 0.6), smoothstep(0.52, 0.8, tone) * 0.6);

  float streak = valueNoise3(p * vec3(0.5, 0.011, 0.5)) * 0.55 + valueNoise3(p * vec3(1.7, 0.03, 1.7) + 7.0) * 0.45;
  float wash = smoothstep(0.46, 0.78, streak) * smoothstep(0.3, 0.62, patchy);
  albedo = mix(albedo, gray * vec3(0.22, 0.25, 0.25), wash * 0.82);

  float lichen = smoothstep(0.5, 0.72, valueNoise3(p * 0.21) * 0.6 + valueNoise3(p * 0.83) * 0.4 + (0.5 - patchy) * 0.4);
  return mix(albedo, gray * vec3(0.82, 1.06, 0.84), lichen * 0.5);
}

/** 玉髓：沿折射视线取多层内部纹理，得到通透的晶体纵深。 */
void shadeJade(inout Surface s, vec3 p, vec3 v, float amount, float height) {
  vec3 cell = floor(p * 0.55 + valueNoise3(p * 0.3) * 1.6);
  vec3 n = normalize(s.normal + (hash33(cell) - 0.5) * 0.75);
  vec3 inside = refract(-v, n, 0.62);
  float glow = 0.0;
  float vein = 0.0;
  for (int i = 0; i < 3; i++) {
    vec3 q = p + inside * (0.8 + 2.6 * float(i));
    float ridge = 1.0 - abs(valueNoise3(q * 0.23 + float(i) * 9.0) * 2.0 - 1.0);
    vein = max(vein, pow(ridge, 7.0) * (1.0 - 0.28 * float(i)));
    glow += valueNoise3(q * 0.11 + 3.0) / 3.0;
  }
  float rim = pow(1.0 - sat(dot(n, v)), 3.0);
  float pulse = 0.85 + 0.15 * sin(uTime * 0.6 + p.y * 0.04 + glow * 6.0);
  // 青玉为底，絮状白棉与墨绿水线交织
  float cotton = smoothstep(0.5, 0.78, valueNoise3(p * 0.9 + inside * 1.5) * 0.6 + valueNoise3(p * 2.7) * 0.4);
  vec3 albedo = mix(vec3(0.03, 0.14, 0.105), vec3(0.17, 0.4, 0.31), sat(glow * 1.1 + height * 0.25));
  albedo = mix(albedo, vec3(0.52, 0.66, 0.56), cotton * 0.55);
  albedo = mix(albedo, vec3(0.36, 0.62, 0.5), vein * 0.6);
  vec3 light = uJadeColor * (0.03 + 0.34 * glow * glow + 1.5 * vein + 0.3 * rim) * pulse * mix(0.5, 1.0, uNight);
  s.albedo = mix(s.albedo, albedo, amount);
  s.normal = normalize(mix(s.normal, n, amount));
  s.roughness = mix(s.roughness, 0.2, amount);
  s.transmission = vec3(0.5, 0.95, 0.75) * amount;
  s.emissive = light * amount;
}

/** 摩崖石刻：阴刻描朱，刀口留影，久经风雨而斑驳。 */
void engrave(inout Surface s, vec3 p, vec3 n, vec3 dx, vec3 dy, float patchy, float height) {
  for (int i = 0; i < INSCRIPTION_COUNT; i++) {
    vec3 q = (uInscriptions[i] * vec4(p, 1.0)).xyz;
    vec2 span = uInscriptionSpans[i];
    if (abs(q.x) > 0.5 || q.y < 0.0 || q.y > span.y || abs(q.z) > 1.0) continue;
    mat3 axes = mat3(uInscriptions[i]);
    float facing = dot(n, normalize(vec3(axes[0].z, axes[1].z, axes[2].z)));
    if (facing < 0.1) continue;

    float cell = span.x + floor(q.y);
    vec2 corner = vec2(mod(cell, INSCRIPTION_GRID.x), floor(cell / INSCRIPTION_GRID.x));
    vec2 uv = (corner + vec2(q.x + 0.5, fract(q.y))) / INSCRIPTION_GRID;
    vec4 grad = vec4((axes * dx).xy, (axes * dy).xy) / INSCRIPTION_GRID.xyxy;
    float ink = textureGrad(uInscriptionMap, uv, grad.xy, grad.zw).r;
    vec2 e = vec2(0.006, 0.0) / INSCRIPTION_GRID;
    vec2 slope = vec2(textureGrad(uInscriptionMap, uv + e.xy, grad.xy, grad.zw).r, textureGrad(uInscriptionMap, uv + e.yx, grad.xy, grad.zw).r) - ink;

    float carved = smoothstep(0.4, 0.62, ink) * smoothstep(0.1, 0.35, facing);
    float worn = smoothstep(0.44, 0.74, patchy * 0.6 + (1.0 - height) * 0.55);
    vec3 cinnabar = vec3(0.5, 0.032, 0.016) * (0.65 + 0.7 * height);
    s.albedo = mix(s.albedo, cinnabar, carved * (0.94 - 0.5 * worn));
    s.roughness = mix(s.roughness, 0.8, carved);
    s.occlusion *= 1.0 - 0.45 * carved * smoothstep(0.95, 0.55, ink);
    s.normal = normalize(s.normal + (normalize(vec3(axes[0].x, axes[1].x, axes[2].x)) * slope.x - vec3(0.0, slope.y, 0.0)) * 5.0 * smoothstep(0.1, 0.35, facing));
  }
}

void main() {
  vec3 p = vWorld;
  vec3 n = normalize(vNormal);
  vec3 dx = dFdx(p) * exp2(uLodBias);
  vec3 dy = dFdy(p) * exp2(uLodBias);
  vec3 toEye = cameraPosition - p;
  float dist = length(toEye);
  float phase = dither(gl_FragCoord.xy, uFrame);

  // 中景以几何面法线强化岩石的棱面感，贴近后改由纹理承担
  vec3 facet = normalize(cross(dx, dy));
  facet *= sign(dot(facet, n));
  n = normalize(mix(n, facet, 0.45 * smoothstep(320.0, 90.0, dist) * smoothstep(18.0, 70.0, dist)));

  float macro = valueFbm(vec2(p.x + p.y * 0.35, p.z - p.y * 0.35) * 0.013);
  float patchy = valueFbm(vec2(p.x - p.y * 0.5, p.z + p.y * 0.5) * 0.047 + 9.0);

  // 崖壁：三种尺度叠合，远近都有可读的岩层
  vec3 q = vec3(p.x, p.y + vAux.x * STRATA_RANGE, p.z);
  float wx = pow(abs(n.x), 8.0);
  float wz = pow(abs(n.z), 8.0);
  float side = wz / max(wx + wz, 1e-5);
  #if PARALLAX_STEPS > 0 && !defined(MIRROR_PASS)
    float nearby = smoothstep(75.0, 40.0, dist) * smoothstep(0.75, 0.5, abs(n.y));
    if (nearby > 0.0) q += parallax(q, dx, dy, toEye / dist, n, side, nearby, phase);
  #endif
  Texel coarse = fetchSide(q, dx, dy, side, 1.0 / 47.0, CLIFF);
  #ifdef MIRROR_PASS
    Texel fine = coarse;
  #else
    Texel fine = fetchSide(q, dx, dy, side, 1.0 / 11.0, CLIFF);
  #endif
  Texel broad = fetchSide(q, dx, dy, side, 1.0 / 190.0, CLIFF);

  Surface s = defaultSurface();
  s.albedo = weatherCliff(fine.albedo * mix(vec3(1.0), coarse.albedo * 2.9, 0.6) * mix(vec3(1.0), broad.albedo * 2.9, 0.5), p, macro, patchy) * 0.86;
  s.roughness = fine.roughness;
  s.occlusion = mix(fine.occlusion, 1.0, 0.3) * mix(coarse.occlusion, 1.0, 0.25) * mix(broad.occlusion, 1.0, 0.4);
  vec3 bump = fine.bump * 1.1 + coarse.bump * 1.15 + broad.bump * 0.8;
  float height = fine.height;

  // 顶面：裸岩、腐土与苔草按坡度和噪声过渡
  const float GROUND = 1.0 / 7.0;
  float flatness = smoothstep(0.42, 0.72, n.y + (patchy - 0.5) * 0.35);
  if (flatness > 0.0) {
    Texel rock = fetchTop(p, dx, dy, GROUND * 0.6, ROCK);
    Texel soil = fetchTop(p, dx, dy, GROUND, SOIL);
    Texel top = blend(rock, soil, smoothstep(0.42, 0.62, vSurface.b * 0.6 + macro * 0.6 + (soil.height - rock.height) * 0.4));
    float t = smoothstep(0.3, 0.7, flatness + (top.height - height) * 0.5);
    s.albedo = mix(s.albedo, top.albedo, t);
    s.roughness = mix(s.roughness, top.roughness, t);
    s.occlusion = mix(s.occlusion, top.occlusion, t);
    bump = mix(bump, top.bump, t);
    height = mix(height, top.height, t);
  }

  // 凸棱泛白、缝隙积尘
  s.albedo *= 1.0 + clamp(vSurface.g - 0.5, -0.32, 0.3) * 1.5;

  float growth = vSurface.b + (patchy - 0.5) * 0.5 + (height - 0.5) * 0.35 + (0.5 - vSurface.g) * 0.4;
  float moss = smoothstep(0.32, 0.6, growth);
  if (moss > 0.0) {
    Texel m;
    if (n.y > 0.5) m = fetchTop(p, dx, dy, GROUND * 0.85, MOSS);
    else m = fetchSide(p, dx, dy, side, GROUND * 0.85, MOSS);
    vec3 green = m.albedo * mix(vec3(0.72, 1.04, 0.95), vec3(1.35, 1.12, 0.62), smoothstep(0.35, 0.7, macro));
    moss = smoothstep(0.25, 0.75, moss + (m.height - 0.5) * 0.5);
    s.albedo = mix(s.albedo, green, moss);
    s.roughness = mix(s.roughness, m.roughness, moss);
    s.occlusion = mix(s.occlusion, m.occlusion, moss);
    bump = mix(bump, m.bump * 0.9, moss);
  }

  float wet = smoothstep(6.5, 1.2, p.y + (patchy - 0.5) * 5.0);
  s.albedo *= mix(1.0, 0.42, wet);
  s.roughness = mix(s.roughness, 0.32, wet);
  s.normal = normalize(n + bump - n * dot(bump, n));

  engrave(s, p, n, dx, dy, patchy, height);

  float jade = smoothstep(0.28, 0.62, vSurface.a + (height - 0.5) * 0.35);
  if (jade > 0.0) shadeJade(s, p, toEye / dist, jade, height);

  s.occlusion *= vSurface.r;
  fragColor = shadeSurface(s, p, normalize(vNormal), phase);
}
