// 鲲身坐标 → 世界：脊柱为一串控制点，各截面沿三次 B 样条逐站跟随；背上的草木亭台同此变换。
uniform vec4 uSpine[SPINE_NODES];  // xyz 位置 w 侧倾

/** 把鲲身上的一点带到世界之中，返回该处局部轴在世界中的朝向。 */
mat3 board(inout vec3 p) {
  float s = clamp((SPINE_FRONT - p.z) / SPINE_STEP, 1.0, float(SPINE_NODES) - 2.001);
  int i = int(s);
  float t = s - float(i);
  float r = 1.0 - t;
  vec4 a = uSpine[i - 1];
  vec4 b = uSpine[i];
  vec4 c = uSpine[i + 1];
  vec4 d = uSpine[i + 2];
  vec4 center = (a * r * r * r + b * (3.0 * t * t * t - 6.0 * t * t + 4.0) + c * (3.0 * r * r * r - 6.0 * r * r + 4.0) + d * t * t * t) / 6.0;
  vec3 forward = normalize(a.xyz * r * r + b.xyz * (4.0 * t - 3.0 * t * t) - c.xyz * (4.0 * r - 3.0 * r * r) - d.xyz * t * t);
  vec3 level = normalize(cross(vec3(0.0, 1.0, 0.0), forward));
  vec3 side = level * cos(center.w) + cross(forward, level) * sin(center.w);
  mat3 axes = mat3(side, cross(forward, side), forward);
  p = center.xyz + axes * vec3(p.xy, p.z - (SPINE_FRONT - s * SPINE_STEP)) * SPINE_SCALE;
  return axes;
}