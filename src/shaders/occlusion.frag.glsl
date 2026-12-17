// 屏幕空间环境光遮蔽：补足烘焙 AO 无法覆盖的接触阴影（树根、檐下、石阶）。
#include <xs_common>
#include <xs_view>

uniform vec2 uTexel;
uniform float uFrame;
in vec2 vUv;
out vec4 fragColor;

const int TAPS = 12;

/** 对齐到深度图的纹素中心，使视线与深度严格对应；落在边界上的坐标一律归入后一个纹素。 */
vec2 snap(vec2 uv) {
  return (floor(uv / uTexel + 0.25) + 0.5) * uTexel;
}
vec3 viewPosition(vec2 uv) {
  return viewRay(uv) * viewDepth(textureLod(uDepth, uv, 0.0).r);
}

/** 取深度差较小的一侧求导，避免轮廓处法线被拉歪。 */
vec3 viewNormal(vec2 uv, vec3 p) {
  vec3 l = p - viewPosition(uv - vec2(uTexel.x, 0.0));
  vec3 r = viewPosition(uv + vec2(uTexel.x, 0.0)) - p;
  vec3 b = p - viewPosition(uv - vec2(0.0, uTexel.y));
  vec3 t = viewPosition(uv + vec2(0.0, uTexel.y)) - p;
  return normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
}

void main() {
  vec2 uv = snap(vUv);
  if (textureLod(uDepth, uv, 0.0).r >= 1.0) {
    fragColor = vec4(1.0);
    return;
  }
  vec3 p = viewPosition(uv);
  vec3 n = viewNormal(uv, p);
  float dist = -p.z;
  float radius = clamp(dist * 0.016, 0.7, 9.0);
  vec2 reach = radius / dist / uViewTan * 0.5;
  float phase = dither(gl_FragCoord.xy, uFrame) * TAU;
  float sum = 0.0;
  for (int i = 0; i < TAPS; i++) {
    float s = (float(i) + 0.5) / float(TAPS);
    float a = phase + float(i) * 2.39996323;
    vec3 v = viewPosition(snap(uv + vec2(cos(a), sin(a)) * s * reach)) - p;
    float d2 = dot(v, v);
    float falloff = sq(sat(1.0 - d2 / (radius * radius)));
    sum += falloff * max(dot(v, n) - dist * 0.0012, 0.0) / (sqrt(d2) + 1e-3);
  }
  float ao = sat(1.0 - sum * 2.1 / float(TAPS));
  fragColor = vec4(mix(ao, 1.0, smoothstep(700.0, 1500.0, dist)));
}
