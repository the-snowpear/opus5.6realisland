// 多级泛光：DOWN 为 13 抽头下采样，UP 为帐篷滤波上采样。
#include <xs_common>

uniform sampler2D uSource;
uniform vec2 uTexel;
in vec2 vUv;
out vec4 fragColor;

vec3 tap(vec2 o) { return textureLod(uSource, vUv + o * uTexel, 0.0).rgb; }

#ifdef DOWN
uniform float uFirst;
void main() {
  vec3 a = tap(vec2(-2, 2)), b = tap(vec2(0, 2)), c = tap(vec2(2, 2));
  vec3 d = tap(vec2(-2, 0)), e = tap(vec2(0)), f = tap(vec2(2, 0));
  vec3 g = tap(vec2(-2, -2)), h = tap(vec2(0, -2)), i = tap(vec2(2, -2));
  vec3 j = tap(vec2(-1, 1)), k = tap(vec2(1, 1)), l = tap(vec2(-1, -1)), m = tap(vec2(1, -1));
  vec3 color = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  if (uFirst > 0.5) color /= 1.0 + luma(color) * 0.06;  // 抑制孤立高亮像素
  fragColor = vec4(color, 1.0);
}
#else
void main() {
  vec3 color = tap(vec2(0)) * 4.0;
  color += (tap(vec2(-1, 0)) + tap(vec2(1, 0)) + tap(vec2(0, -1)) + tap(vec2(0, 1))) * 2.0;
  color += tap(vec2(-1, -1)) + tap(vec2(1, -1)) + tap(vec2(-1, 1)) + tap(vec2(1, 1));
  fragColor = vec4(color / 16.0, 0.64);  // 与下级按固定比例混合，能量守恒
}
#endif
