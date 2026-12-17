// 海面着色：菲涅尔反射（天空全景 + 群峰平面倒影）、太阳波光、浅海透射与浪沫。
#include <xs_common>
#include <xs_world>
#include <xs_lighting>

uniform sampler2D uSlope0;
uniform sampler2D uSlope1;
uniform vec2 uPatch;
uniform sampler2D uCoastMap;
uniform vec4 uCoastInfo;
uniform sampler2D uMirror;
uniform mat4 uMirrorMatrix;
uniform float uMirrorEnabled;
uniform vec4 uSprays[8];
uniform float uNight;

in vec3 vWorld;
in vec2 vFlat;
in float vCrest;
out vec4 fragColor;

/** 多层位移采样得到的破碎浪沫图案。 */
float foamPattern(vec2 p) {
  vec2 drift = vec2(uTime * 0.12, uTime * 0.07);
  float a = valueFbm(p * 0.55 + drift);
  float b = valueFbm(p * 1.7 - drift * 1.6 + a * 2.0);
  return smoothstep(0.3, 0.75, a * 0.45 + b * 0.65);
}

float unresolved(vec4 s) { return max(s.z - dot(s.xy, s.xy), 0.0); }

/** 粗糙海面的平均菲涅尔（Bruneton 2010），sigma 为未解析坡度的标准差。 */
float seaFresnel(float nv, float sigma) {
  return 0.02 + 0.98 * pow(1.0 - nv, 5.0 * exp(-2.69 * sigma)) / (1.0 + 22.7 * pow(sigma, 1.5));
}

void main() {
  vec3 p = vWorld;
  vec3 toEye = cameraPosition - p;
  float dist = length(toEye);
  vec3 v = toEye / dist;
  float phase = dither(gl_FragCoord.xy, uFrame);

  bool inside = all(lessThan(abs(vFlat), vec2(uCoastInfo.x * 0.5 - 2.0)));
  vec2 coast = inside ? textureLod(uCoastMap, vFlat / uCoastInfo.x + 0.5, 0.0).rg : vec2(1.0);
  float shore = coast.r * uCoastInfo.y;
  float depth = coast.g * uCoastInfo.z;
  float calm = mix(0.5, 1.0, smoothstep(1.0, 38.0, shore));

  // 坡度谱近似尺度不变，把细浪图案再缩小一次即得涟漪
  vec4 s0 = texture(uSlope0, vFlat / uPatch.x);
  vec4 s1 = texture(uSlope1, vFlat / uPatch.y);
  vec4 s2 = texture(uSlope1, mat2(0.8, -0.6, 0.6, 0.8) * vFlat / (uPatch.y * 0.19) + uTime * vec2(0.031, 0.017));
  vec2 slope = (s0.xy + s1.xy * 1.25 + s2.xy * 0.8) * calm;
  // mip 平滑掉的坡度起伏转为粗糙度，远处波光自然展宽
  float variance = (unresolved(s0) + unresolved(s1) * 1.5 + unresolved(s2) * 0.7) * calm;
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
  n = normalize(n + v * max(0.03 - dot(n, v), 0.0));
  float alpha2 = clamp(0.0008 + variance * 0.5, 0.0008, 0.12);
  float nv = sat(dot(n, v));
  float fresnel = seaFresnel(nv, sqrt(alpha2));

  // 天空与岛屿倒影
  vec3 r = reflect(-v, n);
  r.y = abs(r.y) + 0.01;
  vec3 reflection = envRadiance(normalize(r), sqrt(sqrt(alpha2)) * 0.55);
  if (uMirrorEnabled > 0.5) {
    vec4 m = uMirrorMatrix * vec4(p.x, 0.0, p.z, 1.0);
    vec2 side = normalize(vec2(v.z, -v.x) + 1e-5);
    vec2 wobble = vec2(dot(n.xz, side) * 0.12, abs(dot(n.xz, v.xz)) * 0.5) * mix(1.0, 0.3, smoothstep(40.0, 900.0, dist));
    vec2 uv = m.xy / m.w + wobble;
    vec2 edge = smoothstep(vec2(0.0), vec2(0.08), uv) * smoothstep(vec2(1.0), vec2(0.92), uv);
    reflection = mix(reflection, textureLod(uMirror, uv, 1.0 + 12.0 * sqrt(alpha2)).rgb, edge.x * edge.y * 0.92);
  }

  float lit = sunVisibility(p + vec3(0.0, 0.6, 0.0), vec3(0.0, 1.0, 0.0), phase);
  vec3 h = normalize(v + uSunDir);
  float nh = max(dot(n, h), 1e-3);
  float tan2 = (1.0 - nh * nh) / (nh * nh);
  float d = exp(-tan2 / (2.0 * alpha2)) / (TAU * alpha2 * sq(sq(nh)));
  float glitter = d * (0.02 + 0.98 * pow(1.0 - sat(dot(v, h)), 5.0)) / (4.0 * max(nv, 0.12));
  vec3 sparkle = uSunColor * lit * min(glitter, 60.0) * mix(1.0, 0.45, uNight);   // 月下波光收敛，不夺月轮

  // 水体：散射色随水深由青碧过渡到深蓝
  VolumeInfo info = worldInfo(p + vec3(0.0, 4.0, 0.0));
  vec3 down = uSunColor * max(uSunDir.y, 0.05) * mix(0.35, 1.0, lit) + skyIrradiance(vec3(0.0, 1.0, 0.0)) * mix(0.4, 1.0, info.sky);
  const vec3 ABSORB = vec3(0.36, 0.072, 0.058);
  const vec3 SCATTER = vec3(0.0032, 0.0105, 0.0112);
  vec3 through = exp(-ABSORB * depth * 1.1);
  vec3 bottom = vec3(0.34, 0.3, 0.21) * (0.6 + 0.4 * valueFbm(p.xz * 0.09));
  vec3 body = down / PI * (SCATTER / ABSORB * 0.42 * (1.0 - through) + bottom * through * 0.5);
  // 逆光浪尖透出的碧色
  float crest = sat(vCrest * 0.55 + 0.1) * pow(sat(dot(v, -vec3(uSunDir.x, 0.0, uSunDir.z))), 3.0);
  body += uSunColor * lit * crest * vec3(0.01, 0.045, 0.036) * (0.4 + length(slope));
  body += uJadeColor * info.jade * 0.02 + uLanternColor * info.warm * 0.015;

  vec3 color = mix(body, reflection, fresnel) + sparkle;

  // 浪沫：浪尖碎沫 + 拍岸回流
  float pattern = foamPattern(p.xz);
  float surge = 0.5 + 0.5 * sin(shore * 0.62 - uTime * 0.85 + valueNoise(p.xz * 0.05) * 7.0);
  float wash = smoothstep(7.5, 0.0, shore) * 0.85 + smoothstep(17.0, 3.0, shore) * smoothstep(0.62, 1.0, surge) * 0.55;
  float caps = (s0.w * 0.8 + s1.w * 0.25) * smoothstep(1400.0, 200.0, dist);
  float plunge = 0.0;
  for (int i = 0; i < 8; i++) {
    if (uSprays[i].y < 30.0) plunge += smoothstep(1.5, 0.2, distance(p.xz, uSprays[i].xz) / uSprays[i].w);
  }
  float foam = sat((wash + caps + plunge) * mix(0.25, 1.35, pattern));
  vec3 foamColor = (uSunColor * lit * max(uSunDir.y, 0.1) + skyIrradiance(n) * mix(0.5, 1.0, info.sky)) / PI * 0.72;
  color = mix(color, foamColor, foam * 0.85);

  fragColor = vec4(color, 0.0);
}
