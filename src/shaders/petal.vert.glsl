// 落花：自树冠脱落，盘旋而下，近地时隐去后循环。
uniform float uTime;
uniform vec4 uTrees[TREE_COUNT];  // xyz 树根 w 体型
uniform vec3 uTints[TREE_COUNT];

in vec4 seed;  // x 所属树序号 yzw 随机数

out vec3 vWorld;
out vec3 vNormal;
out vec2 vUv;
flat out vec3 vTint;

void main() {
  int index = int(seed.x + 0.5);
  vec4 tree = uTrees[index];
  float period = 9.0 + seed.y * 8.0;
  float t = fract(uTime / period + seed.z);
  float angle = seed.w * 6.2831853;
  float crown = 5.6 * tree.w;

  vec3 center = tree.xyz;
  center.xz += vec2(cos(angle), sin(angle)) * crown * (0.3 + 0.75 * seed.y);
  center.y += crown * (1.35 - 1.5 * t) + seed.z * 2.0;
  center.xz += vec2(0.82, 0.57) * t * 5.0 + vec2(sin(t * 19.0 + angle), cos(t * 15.0 + angle)) * 0.5;

  // 翻滚：绕两轴以不同速率旋转
  float a = uTime * (1.6 + seed.y * 1.8) + angle;
  float b = uTime * (1.1 + seed.z * 1.5) + angle * 2.0;
  vec3 u = vec3(cos(a), sin(a) * sin(b), sin(a) * cos(b));
  vec3 w = vec3(0.0, cos(b), -sin(b));
  float size = (0.1 + 0.07 * seed.w) * smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.94, t);
  vWorld = center + (u * position.x + w * position.y) * size;
  vNormal = cross(u, w);
  vUv = uv;
  vTint = uTints[index] * (0.75 + 0.5 * seed.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
