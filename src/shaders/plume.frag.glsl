#include <xs_common>
#include <xs_world>
#include <xs_lighting>
#include <xs_view>
#include <xs_effects>

uniform float uGlow;

in vec3 vWorld;
in vec3 vShape;
flat in vec4 vStyle;
out vec4 fragColor;

void main() {
  float h = vShape.y;
  float scroll = uTime * vStyle.z * vShape.z;
  vec2 q = vec2(vShape.x, h * vShape.z) * 0.9 + vec2(vStyle.w, -scroll);
  float curl = valueNoise(q * 0.7 + 3.1) - 0.5;
  float n = valueFbm(q * vec2(1.5, 1.0) + vec2(curl * 1.6, 0.0));
  float across = abs(vShape.x + curl * (0.5 + h));
  float body = sq(sat(1.0 - across * across));

  // 烟：受天光与日光照亮；火：由下而上自明黄转暗红
  float wisp = valueFbm(q * vec2(3.4, 1.3) + vec2(curl * 3.0, 9.0));
  float smoke = smoothstep(0.4, 0.85, n * 0.5 + wisp * 0.45 + body * 0.26) * body * pow(1.0 - h, 1.3) * smoothstep(0.0, 0.06, h) * vStyle.x;
  vec3 view = normalize(vWorld - cameraPosition);
  vec3 light = (uSunColor * (0.09 + 0.5 * henyeyGreenstein(dot(view, uSunDir), 0.55)) + skyIrradiance(vec3(0.0, 1.0, 0.0)) / PI) * 0.8;
  float fire = smoothstep(0.25 + h * 0.5, 0.75 + h * 0.4, n * 0.8 + body * 0.5) * body * (1.0 - h);
  vec3 flame = mix(vec3(1.0, 0.16, 0.03), vec3(1.0, 0.72, 0.28), sat(fire * 1.6 - 0.3)) * fire * uGlow * 2.4;

  float heat = vStyle.y;
  float seen = effectVisibility(vWorld, 1.5);
  vec3 tinted = mix(light, light * vec3(1.15, 0.86, 0.74) + vec3(1.0, 0.36, 0.12) * uGlow * 0.12 * (1.0 - h), step(0.01, heat));
  fragColor = vec4(tinted * smoke + flame * step(0.99, heat), smoke) * seen;
}
