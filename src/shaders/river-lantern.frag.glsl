// 河灯：莲形纸灯托着一点烛火，外绕暖晕；水面上一道随波碎开的倒影。
#include <xs_common>
#include <xs_world>
#include <xs_view>
#include <xs_effects>

uniform float uGlow;

in vec3 vWorld;
in vec2 vQuad;
in float vEnergy;
in float vPart;
in float vFlicker;
out vec4 fragColor;

const vec3 PAPER = vec3(1.0, 0.46, 0.16);
const vec3 FLAME = vec3(1.0, 0.8, 0.45);

void main() {
  vec2 q = vQuad;
  vec3 color;
  if (vPart < 0.5) {
    float cup = exp(-(sq(q.x * 1.5) + sq((q.y - 0.3) * 3.4)));
    float flame = exp(-(sq(q.x * 6.0) + sq((q.y - 0.72) * 8.0)));
    float halo = exp(-(sq(q.x * 0.7) + sq((q.y - 0.4) * 0.9)) * 2.0);
    color = PAPER * cup * 1.5 + FLAME * flame * 2.6 + PAPER * halo * 0.22;
  } else {
    float ripple = 0.15 + 0.85 * sq(sq(sin(q.y * 34.0 - uTime * 2.6 + q.x * 3.0)));
    color = PAPER * exp(-sq(q.x * 2.4)) * sq(1.0 - q.y) * ripple * 0.42;
  }
  fragColor = vec4(color * vFlicker * vEnergy * uGlow * 1.8 * effectVisibility(vWorld, 1.0), 0.0);
}