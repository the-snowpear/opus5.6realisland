// 天灯：上宽下窄的纸罩，底口一点火苗，纸面透出暖光，竹骨隐约；远处只余一点光晕。
#include <xs_common>
#include <xs_world>
#include <xs_view>
#include <xs_effects>

uniform float uGlow;

in vec3 vWorld;
in vec2 vQuad;
in float vEnergy;
in float vFlicker;
in float vSharp;
out vec4 fragColor;

const vec3 PAPER = vec3(1.0, 0.48, 0.14);
const vec3 FLAME = vec3(1.0, 0.78, 0.42);

void main() {
  vec2 q = vQuad;
  // 灯身：底口半宽 0.62，向上鼓至 1，顶部收圆
  float rim = mix(0.62, 1.0, sat(q.y * 1.6)) * (1.0 - sq(sat((q.y - 0.72) / 0.28)) * 0.35);
  float inside = smoothstep(0.06, 0.0, abs(q.x) - rim) * smoothstep(-0.02, 0.03, q.y) * smoothstep(1.03, 0.97, q.y);
  float ribs = 0.88 + 0.12 * cos(q.x / max(rim, 0.1) * 7.0);
  float lit = mix(1.2, 0.55, q.y) * ribs * (1.0 - 0.35 * sq(q.x / max(rim, 0.1)));
  float flame = exp(-(sq(q.x * 2.4) + sq((q.y - 0.05) * 6.0)));
  float halo = exp(-(sq(q.x * 0.55) + sq((q.y - 0.4) * 1.3)) * 2.2);

  vec3 body = PAPER * lit * inside + FLAME * flame * 2.0;
  vec3 point = PAPER * exp(-(sq(q.x * 0.9) + sq((q.y - 0.45) * 1.8)) * 3.0) * 1.6;
  vec3 color = mix(point, body, vSharp) + PAPER * halo * 0.22;
  float cover = inside * 0.55 * vSharp;
  float visible = effectVisibility(vWorld, 1.5);
  fragColor = vec4(color * vFlicker * vEnergy * uGlow * 2.4 * visible, cover * visible * min(vEnergy, 1.0));
}