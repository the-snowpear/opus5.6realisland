// 流光光带：在顶点处沿视线的垂直方向展宽。
in vec3 heading;
in vec2 along;  // x 自首至尾 0..1 y 侧边 ±1
in vec3 tint;

out vec3 vWorld;
out vec2 vAlong;
out vec3 vTint;

void main() {
  vec3 view = cameraPosition - position;
  vec3 side = normalize(cross(heading, view));
  float far = length(view);
  // 近处细若游丝，远处保证至少占据一两个像素
  float width = (0.55 + along.x * 0.9) * smoothstep(0.0, 0.03, along.x) + far * 0.0011;
  vWorld = position + side * along.y * width;
  vAlong = along;
  vTint = tint;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
