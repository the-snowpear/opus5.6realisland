#include <xs_common>
#include <xs_world>
#include <xs_view>
#include <xs_effects>

uniform float uGlow;

in vec3 vWorld;
flat in vec3 vColor;
out vec4 fragColor;

void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  float core = exp(-r * r * 14.0);
  float halo = sq(sat(1.0 - r)) * 0.22;
  vec3 color = mix(vColor, vec3(luma(vColor)), core * 0.4) * (core * 3.0 + halo);
  fragColor = vec4(color * uGlow * effectVisibility(vWorld, 0.8), 0.0);
}
