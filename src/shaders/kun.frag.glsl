// 鲲的肌理：玄青脊背缀着周天星图，腹色如珠；灵脉循侧线自首流向尾，入夜明灭。
#include <xs_common>
#include <xs_world>
#include <xs_lighting>
#include <xs_strata>

uniform float uNight;

in vec3 vWorld;
in vec3 vNormal;
in vec3 vLocal;
#ifdef FIN
  in vec3 vFin;  // x 鳍条序号 y 自根到梢 z 沿程（米）
#else
  in vec4 vSurface;  // r 天光遮蔽 g 凸度 b 苔草
  in vec4 vTraits;   // r 岩石 g 玉髓 b 眼
  in mat3 vAxes;
#endif
out vec4 fragColor;

const vec3 INK = vec3(0.012, 0.04, 0.058);     // 脊背的玄青
const vec3 TEAL = vec3(0.03, 0.135, 0.15);     // 体侧的青碧
const vec3 PEARL = vec3(0.5, 0.56, 0.52);      // 腹部的珠白

/** 自首流向尾的明灭。 */
float pulse(float along, float offset) {
  float wave = 0.5 + 0.5 * sin(along * 0.05 + uTime * 0.8 + offset);
  return 0.35 + 0.65 * wave * wave * wave;
}

#ifdef FIN

/** 鳍膜的实度：骨条致密，膜面向外渐透，梢头化入空气。 */
float finDensity(float bone, float tip) {
  float film = mix(1.0, 0.62, smoothstep(0.12, 0.75, tip));
  return mix(film, 1.0, bone * 0.7) * smoothstep(1.0, 0.93, tip);
}

/** 鳍膜：根部沉着如墨，向外渐薄渐透；鳍条如骨，羽枝细密。 */
Surface shadeFin(vec3 n, vec3 v, float bone) {
  Surface s = defaultSurface();
  float tip = vFin.y;
  float arc = vFin.z;
  float aside = abs(fract(vFin.x) - 0.5);
  float barb = 0.5 + 0.5 * sin((arc + aside * 7.0) * 3.4);
  float thin = smoothstep(0.04, 0.55, tip);
  float mottled = valueFbm(vec2(arc * 0.05, vFin.x * 0.13));
  float shade = sat(tip * 1.1 + (mottled - 0.5) * 0.55);
  vec3 film = mix(vec3(0.016, 0.085, 0.11), vec3(0.075, 0.3, 0.3), smoothstep(0.0, 0.6, shade));
  film = mix(film, vec3(0.36, 0.5, 0.42), smoothstep(0.55, 1.05, shade));
  s.albedo = mix(INK * (0.7 + 0.8 * mottled), film * (0.8 + 0.3 * barb), thin);
  s.albedo = mix(s.albedo, INK, bone * mix(0.75, 0.35, tip));
  s.roughness = mix(0.36, 0.48, thin);
  s.transmission = vec3(0.3, 1.0, 0.9) * thin * (1.0 - 0.7 * bone) * 2.2;
  // 斜睨时泛起珠光
  float glancing = pow(1.0 - abs(dot(n, v)), 3.0);
  s.albedo += vec3(0.16, 0.1, 0.22) * glancing * thin * (0.5 + 0.5 * sin(arc * 0.16 + mottled * 9.0));
  float edge = smoothstep(0.84, 0.95, tip);
  s.emissive = uJadeColor * (bone * thin * 0.45 + edge * 0.5) * pulse(vLocal.z - arc * 0.6, floor(vFin.x) * 0.35) * mix(0.16, 1.0, uNight);
  return s;
}

#else

/** 躯干某站的大致半径，把绕身角度换算为弧长。 */
float girth(float z) {
  return z > 18.0 ? 19.0 * sqrt(max(1.0 - sq((z - 18.0) / 78.0), 0.03)) : mix(19.0, 4.2, smoothstep(18.0, -92.0, z));
}

float segmentDistance(vec2 p, vec2 a, vec2 b) {
  vec2 d = b - a;
  return length(p - a - d * sat(dot(p - a, d) / dot(d, d)));
}

/** 周天星图：每格一星，大小不一，其中一些与邻星相连成宿。返回 x 星 y 连线 z 该星的随机数。 */
vec3 starChart(vec2 p, float cell, float squeeze, float pixel) {
  vec2 scale = vec2(cell, cell * squeeze);
  vec2 home = floor(p / cell);
  vec2 q = p * vec2(1.0, squeeze);
  vec3 chart = vec3(0.0, 1e3, 0.0);
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 id = home + vec2(x, y);
      vec2 h = hash22(id);
      vec2 a = (id + 0.2 + 0.6 * h) * scale;
      float size = cell * mix(0.035, 0.095, sq(sq(h.y)));
      float star = smoothstep(size + pixel, max(size - pixel, 0.0), distance(q, a));
      if (star > chart.x) chart.xz = vec2(star, h.x);
      if (fract(h.x * 7.31) > 0.58) continue;
      vec2 next = id + (fract(h.y * 9.7) < 0.72 ? vec2(1.0, floor(fract(h.x * 23.0) * 3.0) - 1.0) : vec2(0.0, 1.0));
      vec2 b = (next + 0.2 + 0.6 * hash22(next)) * scale;
      chart.y = min(chart.y, segmentDistance(q, a, b));
    }
  }
  chart.y = smoothstep(0.1 + pixel, 0.03, chart.y) * min(1.0, 0.12 / pixel);
  return chart;
}

/** 玉晶与玉瘤：通透的青碧，内里有光。 */
void shadeJade(inout Surface s, vec3 p, vec3 n, vec3 v, float amount) {
  float cloud = valueNoise3(p * 0.9);
  float rim = pow(1.0 - sat(dot(n, v)), 2.0);
  s.albedo = mix(s.albedo, mix(vec3(0.05, 0.22, 0.17), vec3(0.4, 0.62, 0.52), cloud * cloud), amount);
  s.roughness = mix(s.roughness, 0.16, amount);
  s.transmission = vec3(0.5, 0.95, 0.75) * amount;
  s.emissive += uJadeColor * amount * (0.25 + 0.9 * rim + 0.8 * cloud * cloud) * pulse(p.z, 0.0) * mix(0.4, 1.0, uNight);
}

/** 眼：墨瞳金睛，目光缓缓游移。 */
void shadeEye(inout Surface s, float amount) {
  vec2 gaze = vec2(0.14 * sin(uTime * 0.21) + 0.06 * sin(uTime * 0.67), 0.1 * sin(uTime * 0.17 + 1.0));
  vec2 q = (vLocal.zy - vec2(41.0, -4.6)) / 2.1 - gaze;
  float r = length(q);
  float a = atan(q.y, q.x);
  float fiber = valueNoise(vec2(a * 9.0, r * 5.0)) * 0.6 + valueNoise(vec2(a * 23.0, r * 3.0)) * 0.4;
  vec3 iris = mix(vec3(0.95, 0.55, 0.12), vec3(0.2, 0.5, 0.36), smoothstep(0.28, 0.66, r)) * (0.45 + 0.9 * fiber);
  vec3 color = mix(vec3(0.004), iris, smoothstep(0.24, 0.3, r));
  color = mix(color, vec3(0.012, 0.02, 0.022), smoothstep(0.6, 0.72, r));
  s.albedo = mix(s.albedo, color, amount);
  s.roughness = mix(s.roughness, 0.06, amount);
  s.emissive = mix(s.emissive, iris * smoothstep(0.24, 0.32, r) * smoothstep(0.7, 0.5, r) * uJadeColor.g * 0.55, amount);
}

/** 皮肤：背深腹浅，星图与灵脉隐现其间。 */
Surface shadeSkin(vec3 p, vec3 n) {
  Surface s = defaultSurface();
  float angle = atan(p.x, p.y - 0.8);            // 自背脊中线量起
  vec2 q = vec2(p.z, angle * 19.0);
  float squeeze = girth(p.z) / 19.0;
  float pixel = length(fwidth(p)) * 0.5;
  float mottled = valueFbm(vec2(q.x * 0.05, q.y * 0.09)) ;
  float fine = valueNoise3(p * 1.7) * 0.6 + valueNoise3(p * 4.3) * 0.4;

  // 背腹的分界随花斑参差
  float depth = cos(angle) + (mottled - 0.5) * 1.1;
  float back = smoothstep(-0.42, 0.5, depth);
  vec3 skin = mix(PEARL, TEAL, smoothstep(-0.75, -0.3, depth));
  skin = mix(skin, INK, back);
  skin *= 0.82 + 0.36 * fine;
  skin *= 1.0 + clamp(vSurface.g - 0.5, -0.4, 0.3) * 1.7;   // 腹褶与皱纹的明暗
  skin = mix(skin, vec3(0.02, 0.1, 0.12), smoothstep(-78.0, -94.0, p.z));   // 尾柄渐成鳍色
  s.albedo = skin;
  s.roughness = mix(0.5, 0.36, back) + (fine - 0.5) * 0.16;

  // 星图：背上最密，向腹部隐没
  float sky = smoothstep(-0.25, 0.35, cos(angle)) * smoothstep(-96.0, -70.0, p.z) * (1.0 - vTraits.r);
  vec3 major = starChart(q, 7.4, squeeze, pixel);
  vec3 minor = starChart(q + 31.0, 2.3, squeeze, pixel);
  float twinkle = 0.65 + 0.35 * sin(uTime * (1.0 + 2.0 * major.z) + major.z * 40.0);
  float stars = (major.x + minor.x * 0.4) * sky;
  float lines = major.y * sky;
  s.albedo = mix(s.albedo, vec3(0.5, 0.68, 0.66), stars * 0.8 + lines * 0.3);

  // 灵脉：循侧线首尾相贯，旁逸云纹
  float lateral = (abs(q.y) - 19.0 * (1.62 + 0.09 * sin(p.z * 0.07))) * squeeze;
  float main = smoothstep(0.42 + pixel, 0.12, abs(lateral)) + 0.5 * smoothstep(0.2 + pixel, 0.05, abs(lateral - 1.5 - 0.6 * sin(p.z * 0.11)));
  float field = valueFbm(vec2(p.z * 0.034 + lateral * 0.02, abs(q.y) * 0.075 + 4.0)) * 7.0;
  float scroll = smoothstep(fwidth(field) * 1.5 + 0.035, 0.0, abs(fract(field) - 0.5)) * smoothstep(10.0, 1.0, abs(lateral + 1.5));
  float veins = (main + scroll * 0.55) * smoothstep(46.0, 30.0, p.z) * smoothstep(-96.0, -60.0, p.z);
  s.albedo = mix(s.albedo, vec3(0.2, 0.55, 0.46), sat(veins) * 0.5);

  vec3 starlight = mix(vec3(0.75, 1.0, 0.95), vec3(1.0, 0.86, 0.62), step(0.82, major.z)) * uJadeColor.g;
  s.emissive = (starlight * (stars * 1.5 * twinkle + lines * 0.28) + uJadeColor * veins * 0.75) * pulse(p.z, 0.0) * mix(0.16, 1.0, uNight);
  return s;
}

/** 背上的山石与苔草，纹理按比例缩小。 */
Surface shadeLand(vec3 p, vec3 n) {
  const float SCALE = 2.6;
  vec3 q = p * SCALE;
  vec3 dx = dFdx(q) * exp2(uLodBias);
  vec3 dy = dFdy(q) * exp2(uLodBias);
  float wx = pow(abs(n.x), 8.0);
  float wz = pow(abs(n.z), 8.0);
  float side = wz / max(wx + wz, 1e-5);
  float macro = valueFbm(q.xz * 0.02 + q.y * 0.01);
  Texel coarse = fetchSide(q, dx, dy, side, 1.0 / 47.0, CLIFF);
  Texel rock = fetchSide(q, dx, dy, side, 1.0 / 11.0, CLIFF);
  rock.albedo *= mix(vec3(1.0), coarse.albedo * 2.9, 0.6);
  rock.bump += coarse.bump;
  rock = blend(rock, fetchTop(q, dx, dy, 1.0 / 11.0, SOIL), smoothstep(0.5, 0.8, n.y));
  Texel moss;
  if (n.y > 0.5) moss = fetchTop(q, dx, dy, 1.0 / 8.0, MOSS);
  else moss = fetchSide(q, dx, dy, side, 1.0 / 8.0, MOSS);
  moss.albedo *= mix(vec3(0.72, 1.04, 0.95), vec3(1.35, 1.12, 0.62), smoothstep(0.35, 0.7, macro));
  float growth = smoothstep(0.2, 0.55, vSurface.b + (macro - 0.5) * 0.4 + (rock.height - 0.5) * 0.3);
  Texel t = blend(rock, moss, growth);
  Surface s = defaultSurface();
  s.albedo = t.albedo * 0.9 * (1.0 + clamp(vSurface.g - 0.5, -0.32, 0.3) * 1.5);
  s.roughness = t.roughness;
  s.occlusion = t.occlusion;
  s.normal = normalize(n + t.bump - n * dot(t.bump, n));
  return s;
}

#endif

void main() {
  vec3 p = vWorld;
  vec3 n = normalize(vNormal);
  vec3 v = normalize(cameraPosition - p);
  float phase = dither(gl_FragCoord.xy, uFrame);
  #ifdef FIN
    float bone = smoothstep(0.34, 0.5, abs(fract(vFin.x) - 0.5)) ;
    if (finDensity(bone, vFin.y) < phase) discard;
    Surface s = shadeFin(n, v, bone);
    s.normal = n;
  #else
    vec3 local = normalize(n * vAxes);
    Surface s = shadeSkin(vLocal, local);
    s.normal = local;
    if (vTraits.r > 0.02) {
      Surface land = shadeLand(vLocal, local);
      float t = smoothstep(0.35, 0.65, vTraits.r + (valueNoise3(vLocal * 0.9) - 0.5) * 0.5);
      s.albedo = mix(s.albedo, land.albedo, t);
      s.roughness = mix(s.roughness, land.roughness, t);
      s.occlusion = mix(s.occlusion, land.occlusion, t);
      s.normal = normalize(mix(s.normal, land.normal, t));
      s.emissive *= 1.0 - t;
    }
    s.normal = normalize(vAxes * s.normal);
    if (vTraits.g > 0.02) shadeJade(s, vLocal, n, v, vTraits.g);
    if (vTraits.b > 0.02) shadeEye(s, vTraits.b);
    s.occlusion *= vSurface.r;
  #endif
  fragColor = shadeSurface(s, p, n, phase);
}