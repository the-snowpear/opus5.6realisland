// 烟柱：竖直广告牌，随高度展宽并顺风倾斜。
uniform float uTime;

in vec3 root;
in vec2 extent;  // x 半宽 y 高度
in vec4 style;   // x 浓度 y 自发光 z 上升速率 w 随机数

out vec3 vWorld;
out vec3 vShape;        // xy 烟柱内坐标 z 高宽比
flat out vec4 vStyle;

void main() {
  float h = position.y;
  vec3 view = normalize(cameraPosition - root);
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), view));
  float lean = (1.0 - style.y) * extent.y * (0.3 * h * h + 0.03 * sin(uTime * 0.6 + style.w + h * 4.0) * h);
  vWorld = root + vec3(0.82, 0.0, 0.57) * lean + vec3(0.0, h * extent.y, 0.0);
  vWorld += side * position.x * extent.x * mix(0.35, 1.0, sqrt(h));
  vShape = vec3(position.xy, extent.y / extent.x);
  vStyle = style;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
