// 远景云全景：一次性光线步进天边的积云与高空卷云，结果存入全景图。长度单位千米。
#include <xs_common>
#include <xs_world>
#include <xs_sky>

uniform sampler3D uCloudNoise;
uniform vec3 uSH0;
uniform float uCumulus;
uniform float uCirrus;
uniform vec3 uBlush;   // 高空云受光的染色：日落时阳光穿过更长的大气，云底烧得更红

in vec2 vUv;
out vec4 fragColor;

const float PLANET = 6360.0;
const float BASE = 1.15;
const float TOP = 5.6;

float shellHit(float altitude, float dy, float eye) {
  float r = PLANET + eye;
  float b = r * dy;
  float c = r * r - sq(PLANET + altitude);
  return -b + sqrt(max(b * b - c, 0.0));
}

float altitudeOf(vec3 p) { return length(vec3(p.x, PLANET + p.y, p.z)) - PLANET; }

/** erosion 为边缘侵蚀强度，随距离减弱以免细节小于像素。 */
float cumulus(vec3 p, float erosion) {
  float altitude = altitudeOf(p);
  vec4 broad = textureLod(uCloudNoise, vec3(p.x / 58.0, 0.37, p.z / 58.0), 0.0);
  float coverage = smoothstep(0.74 - 0.42 * uCumulus, 1.02 - 0.3 * uCumulus, broad.a * 0.8 + broad.r * 0.3);
  // 月轮所在处云开见月
  coverage -= uDisk.y * 0.8 * smoothstep(0.95, 0.993, dot(normalize(p), uDiskDir));
  if (coverage <= 0.0) return 0.0;
  float top = mix(BASE + 0.7, TOP, coverage * coverage);
  float h = (altitude - BASE) / (top - BASE);
  float profile = smoothstep(0.0, 0.06, h) * smoothstep(1.0, 0.25, h);
  float shape = textureLod(uCloudNoise, p / vec3(7.6, 5.2, 7.6), 0.0).r;
  float d = sat(remap(shape * profile, 1.0 - coverage * 0.82, 1.0, 0.0, 1.0));
  if (erosion > 0.0 && d > 0.0) {
    vec3 w = textureLod(uCloudNoise, p / 2.1 + 0.31, 0.0).rgb;
    d = sat(remap(d, (1.0 - (w.g * 0.6 + w.b * 0.4)) * 0.55 * erosion, 1.0, 0.0, 1.0));
  }
  return d;
}

void main() {
  vec3 dir = cloudPanoDirection(vUv);
  const float EYE = 0.2;
  float c = dot(dir, uSunDir);
  float phase = mix(henyeyGreenstein(c, 0.72), henyeyGreenstein(c, -0.18), 0.38);
  float soft = mix(henyeyGreenstein(c, 0.4), 1.0 / (4.0 * PI), 0.5);
  vec3 skyLight = uSH0 * 0.886227 / PI;

  float start = max(shellHit(BASE, dir.y, EYE), 2.0);
  float end = min(shellHit(TOP, dir.y, EYE), 95.0);
  vec3 radiance = vec3(0.0);
  float through = 1.0;
  float depthSum = 0.0;
  float weight = 0.0;
  // 步长随距离等比放大；空域大步跳过，触及云体后退回一步改用细步
  float t = start + hash12(gl_FragCoord.xy) * 0.06;
  bool inside = false;
  for (int i = 0; i < 360 && t < end && through > 0.01; i++) {
    float dt = 0.03 + 0.009 * t;
    vec3 p = vec3(0.0, EYE, 0.0) + dir * t;
    float erosion = smoothstep(70.0, 12.0, t);
    float d = cumulus(p, erosion);
    if (d <= 0.0) {
      inside = false;
      t += dt * 3.0;
      continue;
    }
    if (!inside) {
      inside = true;
      t -= dt * 2.0;
      continue;
    }
    float light = 0.0;
    float reach = 0.12;
    vec3 q = p;
    for (int k = 0; k < 6; k++) {
      q += uSunDir * reach;
      light += cumulus(q, k < 2 ? erosion : 0.0) * reach;
      reach *= 1.6;
    }
    float od = light * 9.0;
    vec3 sun = uSunColor * uBlush * (exp(-od) * phase + 0.42 * exp(-od * 0.3) * soft + 0.2 * exp(-od * 0.08) * soft);
    float h = sat((altitudeOf(p) - BASE) / (TOP - BASE));
    vec3 source = sun * 3.2 + skyLight * mix(0.45, 1.0, sqrt(h));
    float stepThrough = exp(-d * 9.0 * dt);
    float gain = through * (1.0 - stepThrough);
    radiance += gain * source;
    depthSum += t * gain;
    weight += gain;
    through *= stepThrough;
    t += dt;
  }
  // 远云被空气吞没，融进地平线
  vec3 air = textureLod(uSkyPano, panoUv(dir), 0.0).rgb;
  float haze = weight > 0.0 ? exp(-depthSum / weight / 42.0) : 1.0;
  radiance = mix(air * (1.0 - through), radiance, haze);

  // 卷云：高空薄冰晶层
  if (dir.y > 0.02 && uCirrus > 0.0) {
    vec2 q = dir.xz * shellHit(9.0, dir.y, EYE);
    vec2 flow = vec2(q.x * 0.82 + q.y * 0.57, -q.x * 0.57 + q.y * 0.82);
    float warp = textureLod(uCloudNoise, vec3(flow / 90.0, 0.7), 0.0).a;
    float streak = textureLod(uCloudNoise, vec3(flow.x / 130.0 + warp * 0.25, flow.y / 26.0 + warp * 0.5, 0.2), 0.0).a;
    float fine = textureLod(uCloudNoise, vec3(flow.x / 34.0 + warp * 0.6, flow.y / 8.0 + warp, 0.55), 0.0).a;
    float veil = smoothstep(0.5, 0.86, streak * 0.7 + fine * 0.34) * uCirrus * smoothstep(0.02, 0.2, dir.y);
    vec3 ice = uSunColor * uBlush * (henyeyGreenstein(c, 0.6) * 1.4 + 0.07) + skyLight * 0.8;
    radiance += through * veil * ice;
    through *= 1.0 - veil;
  }
  fragColor = vec4(radiance, through);
}
