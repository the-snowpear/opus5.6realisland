// 将不透明场景的深度转为线性视距，供水面判断岸线与水深。
#include <xs_common>
#include <xs_view>

in vec2 vUv;
out vec4 fragColor;

void main() {
  fragColor = vec4(sceneDistance(vUv, viewRay(vUv)));
}
