// 飞虹：主虹外红内紫，副虹色序相反且更淡；主虹内侧天色微亮。随日光强弱明暗，被云雾与景物遮挡。
#include <xs_common>
#include <xs_world>
#include <xs_view>
#include <xs_effects>

uniform float uStrength;

in vec3 vWorld;
in vec3 vBow;
out vec4 fragColor;

const float GAIN = 0.8;

/** t：0 红 … 1 紫。 */
vec3 spectrum(float t) {
  return vec3(
    smoothstep(0.55, 0.2, t) + 0.35 * smoothstep(0.75, 1.0, t),
    smoothstep(0.0, 0.35, t) * smoothstep(0.85, 0.5, t),
    smoothstep(0.45, 0.8, t)
  );
}

void main() {
  float along = vBow.x;
  float across = vBow.y;
  bool secondary = vBow.z > 0.5;
  float t = secondary ? across : 1.0 - across;
  float profile = pow(sin(across * PI), 1.5);
  float ends = smoothstep(0.0, 0.1, along) * smoothstep(1.0, 0.9, along);
  float shimmer = 0.88 + 0.12 * sin(along * 70.0 - uTime * 1.3);
  vec3 color = spectrum(t) * profile;
  // 主虹内缘之下透出一层白光
  if (!secondary) color += vec3(0.5) * smoothstep(0.35, 0.0, across);
  float strength = (secondary ? 0.3 : 1.0) * ends * shimmer * uStrength * GAIN;
  fragColor = vec4(color * uSunColor * strength * effectVisibility(vWorld, 6.0), 0.0);
}