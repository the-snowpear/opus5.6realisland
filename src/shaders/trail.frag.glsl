#include <xs_common>
#include <xs_world>
#include <xs_view>
#include <xs_effects>

uniform float uGlow;

in vec3 vWorld;
in vec2 vAlong;
in vec3 vTint;
out vec4 fragColor;

void main() {
  float across = abs(vAlong.y);
  float wisp = valueNoise(vec2(vAlong.x * 34.0 - uTime * 2.0, vAlong.y * 1.6 + vTint.x * 9.0));
  float core = exp(-across * across * 26.0);
  float halo = sq(1.0 - across) * 0.34 * (0.55 + 0.9 * wisp);
  float fade = pow(1.0 - vAlong.x, 1.7) * smoothstep(0.0, 0.012, vAlong.x);
  fade *= smoothstep(5.0, 22.0, distance(vWorld, cameraPosition));   // 随行时不让流光糊住镜头
  vec3 color = mix(vTint, vec3(1.0), core * 0.45) * (core * (1.0 - 0.6 * vAlong.x) + halo) * fade;
  fragColor = vec4(color * uGlow * effectVisibility(vWorld, 2.0), 0.0);
}
