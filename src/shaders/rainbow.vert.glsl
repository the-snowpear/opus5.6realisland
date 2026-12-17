// 飞虹：世界坐标下的弧带。
in vec3 bow;   // x 沿弧 0..1  y 横向 0 内缘 … 1 外缘  z 0 主虹 1 副虹
out vec3 vWorld;
out vec3 vBow;

void main() {
  vWorld = position;
  vBow = bow;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}