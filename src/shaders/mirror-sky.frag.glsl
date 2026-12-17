// 倒影背景：镜像机位所见的天空。
#include <xs_common>

uniform sampler2D uEnvPano;
uniform mat3 uViewRotation;
uniform vec2 uViewTan;

in vec2 vUv;
out vec4 fragColor;

void main() {
  vec3 d = normalize(uViewRotation * vec3((vUv * 2.0 - 1.0) * uViewTan, -1.0));
  fragColor = vec4(textureLod(uEnvPano, panoUv(d), 1.0).rgb, 1.0);
}
