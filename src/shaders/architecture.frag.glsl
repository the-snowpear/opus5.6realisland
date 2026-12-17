// 营造材质：一张图层数组覆盖全部构件，叠加风化、苔痕与夜间灯火。
#include <xs_common>
#include <xs_world>
#include <xs_lighting>

uniform sampler2DArray uAlbedoMaps;  // rgb 反照率(sRGB) a 高度
uniform sampler2DArray uNormalMaps;  // rg 法线 b 粗糙度 a AO

in vec3 vWorld;
in vec3 vNormal;
in vec2 vUv;
in vec4 vTint;
in vec3 vGrain;
flat in vec4 vPart;
flat in float vSeed;
out vec4 fragColor;

const float METALNESS[LAYER_COUNT] = LAYER_METALNESS;

bool isStone(int layer) {
  return layer == LAYER_STONE || layer == LAYER_CARVED || layer == LAYER_ASHLAR || layer == LAYER_PAVING;
}

/** 经年风化：背阴处积垢，石面生苔，檐下留雨痕。 */
void weather(inout Surface s, int layer, vec3 p, vec3 n, float ao, float height) {
  float patchy = valueFbm(vec2(p.x + p.y * 0.6, p.z - p.y * 0.4) * 0.31 + vSeed * 17.0);
  float fine = valueNoise3(p * 2.3);
  float grime = sat((1.0 - ao) * 0.9 + (patchy - 0.5) * 0.7);
  s.albedo *= mix(1.0, 0.62, grime * 0.8);

  if (isStone(layer)) {
    float along = dot(p.xz, vec2(-n.z, n.x));
    float streak = valueNoise(vec2(along * 1.9, p.y * 0.12)) * (1.0 - abs(n.y));
    s.albedo *= mix(1.0, 0.6, smoothstep(0.5, 0.95, streak + patchy * 0.25) * 0.75);
    float moss = smoothstep(0.52, 0.78, patchy + (1.0 - ao) * 0.35 + (0.5 - height) * 0.4 + (fine - 0.5) * 0.3);
    moss *= 0.35 + 0.65 * sat(n.y * 0.5 + 0.5);
    s.albedo = mix(s.albedo, vec3(0.055, 0.075, 0.028) * (0.7 + 0.8 * fine), moss * 0.62);
    s.roughness = mix(s.roughness, 0.95, moss);
  } else if (layer == LAYER_GLAZE || layer == LAYER_TILE) {
    // 琉璃窑变与积尘：逐片深浅不一，瓦沟里落着松针与苔
    float shift = hash12(floor(vUv * 4.0) + vSeed * 91.0);
    s.albedo *= mix(vec3(0.72, 0.82, 0.92), vec3(1.25, 1.16, 1.0), shift);
    float litter = smoothstep(0.5, 0.82, patchy + (0.45 - height) * 0.5 + (fine - 0.5) * 0.25);
    s.albedo = mix(s.albedo, vec3(0.07, 0.075, 0.035), litter * 0.55);
    s.roughness = mix(s.roughness, 0.9, litter * 0.8);
  } else if (layer == LAYER_LACQUER || layer == LAYER_RAILING || layer == LAYER_PAINT) {
    float faded = smoothstep(0.45, 0.8, patchy + (fine - 0.5) * 0.4);
    s.albedo = mix(s.albedo, vec3(luma(s.albedo)) * vec3(1.25, 1.05, 0.9), faded * 0.3);
    s.roughness = mix(s.roughness, 0.85, faded * 0.6);
  }
}

/** 窗纸透出的灯火：各扇明暗不一，偶有熄灯；灯笼由内而外透亮。 */
vec3 lamplight(int layer, float height, vec3 n, vec3 v) {
  float amount = vPart.y;
  if (layer == LAYER_LATTICE) {
    float paper = smoothstep(0.36, 0.26, height);
    float room = hash12(floor(vec2(vUv.x * 0.5, 0.0)) + vSeed * 53.0);
    float flicker = 0.94 + 0.06 * sin(uTime * 3.1 + room * 40.0);
    float falloff = 0.65 + 0.35 * sin(fract(vUv.y) * PI);
    return uLanternColor * vec3(1.0, 0.92, 0.8) * paper * falloff * flicker * amount * mix(0.12, 1.0, smoothstep(0.12, 0.3, room)) * 0.8;
  }
  vec3 tint = mix(vTint.rgb * 1.6, vec3(1.0, 0.3, 0.06), 0.5);
  return tint * uLanternColor.r * amount * (0.5 + 1.1 * sq(sat(dot(n, v)))) * 0.45;
}

/** 青玉：暗绿底色，絮纹与边缘透出内光。 */
void shadeJade(inout Surface s, float height, vec3 n, vec3 v) {
  float rim = pow(1.0 - sat(dot(n, v)), 2.5);
  float cloud = valueNoise3(vGrain * 1.7 + uTime * 0.05);
  s.albedo *= 0.75;
  s.roughness = 0.14;
  s.emissive = uJadeColor * vPart.y * (0.16 + 0.9 * rim + 0.5 * cloud * cloud + 0.35 * height);
}

void main() {
  vec3 p = vWorld;
  vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  float phase = dither(gl_FragCoord.xy, uFrame);
  int layer = int(vPart.x);

  vec4 a = texture(uAlbedoMaps, vec3(vUv, vPart.x), uLodBias);
  if (layer == LAYER_RAILING && linstep(0.1, 0.32, a.a) < phase * 0.98 + 0.01) discard;
  vec4 b = texture(uNormalMaps, vec3(vUv, vPart.x), uLodBias);

  Surface s = defaultSurface();
  s.albedo = toLinear(a.rgb) * vTint.rgb;
  s.roughness = b.b;
  s.metalness = METALNESS[layer];
  s.occlusion = b.a * mix(0.14, 1.0, vTint.a);
  vec2 bump = b.rg * 2.0 - 1.0;
  s.normal = normalize(tangentFrame(n, p, vUv) * vec3(bump, sqrt(max(1.0 - dot(bump, bump), 0.05))));
  if (layer == LAYER_FABRIC) s.transmission = vec3(0.6, 0.54, 0.44);

  vec3 v = normalize(cameraPosition - p);
  if (layer == LAYER_JADE) shadeJade(s, a.a, n, v);
  else weather(s, layer, vGrain, n, vTint.a, a.a);
  if (vPart.y > 0.0 && layer != LAYER_JADE) s.emissive = lamplight(layer, a.a, n, v);
  fragColor = shadeSurface(s, p, n, phase);
}
