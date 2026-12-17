#include <xs_common>
#include <xs_world>
#include <xs_lighting>

in vec3 vWorld;
in vec3 vNormal;
in vec2 vUv;
flat in vec3 vTint;
out vec4 fragColor;

void main() {
  // 心形花瓣轮廓
  vec2 q = (vUv - 0.5) * vec2(2.3, 2.0);
  q.y += 0.28 * abs(q.x) - 0.1;
  if (dot(q, q) > 0.8) discard;
  Surface s = defaultSurface();
  s.albedo = vTint;
  s.normal = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  s.roughness = 0.6;
  s.transmission = vec3(0.9, 0.8, 0.7);
  fragColor = shadeSurface(s, vWorld, s.normal, dither(gl_FragCoord.xy, uFrame));
}
