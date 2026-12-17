// 灵光：各自循着缓慢的利萨如轨迹漂移、明灭。
#include <xs_common>
uniform float uTime;
uniform float uNight;
uniform vec2 uResolution;

in vec3 traits;  // x 随机数 y 仅夜间 z 大小
in vec3 tint;

out vec3 vWorld;
flat out vec3 vColor;

void main() {
  float seed = traits.x * 6.2831853;
  vec3 drift = vec3(sin(uTime * 0.21 + seed * 7.0), sin(uTime * 0.17 + seed * 11.0), cos(uTime * 0.19 + seed * 5.0));
  vec3 jitter = vec3(sin(uTime * 0.9 + seed * 3.0), cos(uTime * 0.7 + seed * 13.0), sin(uTime * 0.8 + seed * 17.0));
  vWorld = position + drift * 3.2 + jitter * 0.6;
  float pulse = sq(0.5 + 0.5 * sin(uTime * (0.6 + traits.x) + seed * 9.0));
  vec4 view = viewMatrix * vec4(vWorld, 1.0);
  gl_Position = projectionMatrix * view;

  // 光点小于最小像素时改以亮度递减，避免远处闪烁
  float pixels = 0.34 * traits.z * projectionMatrix[1][1] * uResolution.y * 0.5 / max(-view.z, 0.1);
  gl_PointSize = clamp(pixels, 2.5, 48.0);
  float energy = min(1.0, sq(pixels / gl_PointSize));
  vColor = tint * max(energy, 0.012) * (0.15 + 0.85 * pulse) * mix(1.0, uNight, traits.y);
}
