// 天穹外观与大气透视。需先包含 xs_common 与 xs_world。
uniform sampler2D uSkyPano;
uniform sampler2D uCloudPano;
#ifndef XS_ENV_PANO
#define XS_ENV_PANO
uniform sampler2D uEnvPano;
#endif
uniform vec3 uDiskDir;    // 日（月）轮的方位
uniform vec3 uDiskColor;
uniform vec2 uDisk;       // x 角半径（弧度） y 1 为月轮，绘出月海
uniform float uStarlight;
uniform vec3 uGalaxyPole;   // 银河大圆的法向
uniform vec3 uGalaxyCore;   // 银心方向
uniform float uGalaxyLight;
uniform vec3 uFogExtinction;  // 海平面处每米消光（随高度指数衰减）
uniform float uFogHeight;
uniform float uFogGlow;

const float CLOUD_PANO_LOW = -2.0;
const float CLOUD_PANO_SPAN = 92.0;

vec2 cloudPanoUv(vec3 d) {
  float el = degrees(asin(clamp(d.y, -1.0, 1.0)));
  return vec2(atan(d.x, d.z) / TAU + 0.5, sqrt(sat((el - CLOUD_PANO_LOW) / CLOUD_PANO_SPAN)));
}
vec3 cloudPanoDirection(vec2 uv) {
  float el = radians(CLOUD_PANO_LOW + CLOUD_PANO_SPAN * uv.y * uv.y);
  float az = (uv.x - 0.5) * TAU;
  return vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el));
}

/**
 * 银河：自天顶斜贯而下，落在天玦缺环之后，与天玦垂练相接。
 * 银心处鼓起暖色星云，中央一道暗尘裂谷，两侧星云成团，零星的粉色星云点缀其间。返回 rgb 光与 a 星密度。
 */
vec4 galaxy(vec3 d) {
  float b = dot(d, uGalaxyPole);
  vec3 along = d - uGalaxyPole * b;
  vec2 g = vec2(atan(dot(cross(uGalaxyCore, along), uGalaxyPole), dot(uGalaxyCore, along)), b);
  float l = g.x;
  float bulge = exp(-sq(l / 0.3) - sq(b / 0.1));
  float reach = 0.3 + 0.7 * exp(-sq(l / 1.9));
  float width = 0.085 * (1.0 + 0.4 * (valueFbm(vec2(l * 3.0, 1.7)) - 0.5)) + 0.05 * exp(-sq(l / 0.5));
  float band = exp(-sq(b / width)) * reach;
  float haze = exp(-sq(b / (width * 2.6))) * reach;
  // 星云：沿光带拉长的亮团
  float clouds = valueFbm(g * vec2(12.0, 26.0) + 3.1);
  float grain = valueFbm(g * vec2(40.0, 60.0) + 11.0);
  // 暗尘：一道蜿蜒的主裂谷，外加若干分叉的尘丝
  float lane = abs(b + 0.018 * sin(l * 3.4 + 1.0) + (valueFbm(g * vec2(5.0, 9.0)) - 0.5) * 0.05);
  float rift = smoothstep(0.034 + 0.02 * bulge, 0.0, lane) * smoothstep(0.15, 0.55, valueFbm(g * vec2(6.0, 14.0) + 7.0) + bulge * 0.3);
  float ridge = 1.0 - abs(valueFbm(g * vec2(9.0, 22.0) + 31.0) * 2.0 - 1.0);
  float dark = sat(rift * 0.85 + smoothstep(0.78, 0.98, ridge) * band * 0.45);
  float glow = (band * (0.3 + 1.4 * smoothstep(0.3, 0.85, clouds)) * (0.6 + 0.8 * grain) + haze * 0.2 + bulge * 2.6) * (1.0 - dark);
  vec3 tint = mix(vec3(0.5, 0.62, 1.0), vec3(1.0, 0.7, 0.42), sat(bulge * 1.15));
  // 零星的粉色星云
  float nebula = smoothstep(0.74, 0.9, valueFbm(g * 10.0 + 21.0)) * band * (1.0 - dark);
  vec3 light = tint * glow * 0.22 + vec3(1.0, 0.32, 0.48) * nebula * 0.3;
  return vec4(light * uGalaxyLight, band * (1.0 - dark));
}
vec3 starField(vec3 d) {
  vec4 milky = galaxy(d);
  vec3 color = milky.rgb;
  float band = milky.a * uGalaxyLight;
  // 三层星点：亮星、繁星，以及只在银河中密集的星尘
  for (int layer = 0; layer < 3; layer++) {
    float cells = layer == 0 ? 90.0 : layer == 1 ? 190.0 : 460.0;
    vec3 q = d * cells;
    vec3 id = floor(q);
    vec3 h = hash33(id);
    float present = step(layer == 0 ? 0.985 - band * 0.008 : layer == 1 ? 0.972 - band * 0.1 : 1.0 - band * 0.5, h.x);
    vec3 center = id + 0.25 + 0.5 * hash33(id + 7.0);
    float r = length(q - center);
    float twinkle = 0.75 + 0.25 * sin(uTime * (1.5 + 4.0 * h.y) + h.z * TAU);
    vec3 tint = mix(vec3(1.0, 0.82, 0.64), vec3(0.66, 0.8, 1.0), h.y);
    color += tint * present * sq(smoothstep(0.42, 0.0, r)) * (layer == 0 ? 5.0 : layer == 1 ? 1.8 : 1.5) * twinkle * (0.2 + h.z * h.z * h.z);
  }
  return color * smoothstep(-0.02, 0.22, d.y);
}

/** 日轮，或带月海与临边昏暗的月轮，外绕一圈辉光。 */
vec3 luminary(vec3 d) {
  float r = length(d - uDiskDir) / uDisk.x;
  float face = smoothstep(1.03, 0.97, r);
  if (uDisk.y > 0.5 && face > 0.0) {
    vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), uDiskDir));
    vec2 q = vec2(dot(d, east), dot(d, cross(uDiskDir, east))) / uDisk.x;
    float maria = valueFbm(q * 1.7 + 4.3) * 0.75 + valueFbm(q * 6.0 + 1.7) * 0.25;
    face *= mix(0.4, 1.0, smoothstep(0.36, 0.62, maria)) * mix(0.72, 1.0, sqrt(max(1.0 - r * r, 0.0)));
  }
  float c = 1.0 - dot(d, uDiskDir);
  float halo = uDisk.y > 0.5 ? exp(-max(r - 1.0, 0.0) * 1.6) * 0.06 + exp(-c * 90.0) * 0.03 : exp(-c * 900.0) * 0.012 + exp(-c * 60.0) * 0.0012;
  return uDiskColor * (face + halo);
}

/** 背景天空：大气散射、星空、日（月）轮与远景云。 */
vec3 skyColor(vec3 d) {
  // 全景图以海平面为视点，高处俯瞰时海平线低于 0°，其间以地平天色补足
  vec3 above = normalize(vec3(d.x, max(d.y, 0.0012), d.z));
  vec3 color = textureLod(uSkyPano, panoUv(above), 0.0).rgb;
  if (uStarlight > 0.0) color += starField(d) * uStarlight * smoothstep(1.0, 1.1, length(d - uDiskDir) / uDisk.x);
  color += luminary(d);
  vec4 cloud = textureLod(uCloudPano, cloudPanoUv(d), 0.0);
  return color * cloud.a + cloud.rgb;
}

/** 指数高度雾的等效路径长度（米）。 */
float fogPath(float y, float dy, float dist) {
  float k = dy / uFogHeight;
  float start = exp(-max(y, 0.0) / uFogHeight);
  float x = k * dist;
  return start * (abs(x) < 1e-3 ? dist : (1.0 - exp(-clamp(x, -40.0, 40.0))) / k);
}

/** 大气透视：远处物体融入所在方向的天空色。 */
vec3 aerialPerspective(vec3 color, vec3 eye, vec3 d, float dist) {
  float path = fogPath(eye.y, d.y, dist);
  vec3 through = exp(-uFogExtinction * max(path, 0.0));
  vec3 level = normalize(vec3(d.x, max(d.y, 0.015), d.z));
  vec3 air = textureLod(uEnvPano, panoUv(level), 3.0).rgb;
  float glow = pow(sat(dot(d, uSunDir)), 10.0) * uFogGlow;
  air += uSunColor * glow;
  return color * through + air * (1.0 - through);
}
