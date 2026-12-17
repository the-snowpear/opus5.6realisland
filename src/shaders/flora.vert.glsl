// 草木：株位自数据纹理按序号取出，枝叶随风起伏。
uniform highp sampler2D uPlacements;
uniform float uTime;
#ifdef ABOARD
  #include <xs_kun>
#endif

in vec4 color;
in vec2 _uv;
in vec4 _part;
in vec2 entry;  // x 株序号 y 渐变

out vec3 vWorld;
out vec3 vNormal;
out vec2 vUv;
out vec4 vTint;         // rgb 线性着色 a 开阔度
flat out float vLayer;
flat out float vSeed;   // 逐株随机数
flat out float vFade;

vec3 rotate(vec3 v, vec4 q) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}

/** 阵风扫过山林的长波 + 枝梢的细颤。 */
vec3 wind(vec3 p, float sway) {
  float gust = 0.55 + 0.45 * sin(uTime * 0.43 - dot(p.xz, vec2(0.021, 0.013)));
  float swing = sin(uTime * 1.25 + vSeed * 6.283 + p.x * 0.07) + 0.45 * sin(uTime * 2.6 + vSeed * 17.0 + p.z * 0.21);
  float flutter = sin(uTime * 5.3 + dot(p, vec3(1.3, 1.9, 1.6)));
  return (vec3(0.82, 0.0, 0.57) * swing * 0.11 + vec3(0.0, 0.035, 0.0) * flutter) * gust * sway;
}

void main() {
  int texel = int(entry.x + 0.5) * 2;
  ivec2 cell = ivec2(texel % PLACEMENT_WIDTH, texel / PLACEMENT_WIDTH);
  vec4 a = texelFetch(uPlacements, cell, 0);
  vec4 b = texelFetch(uPlacements, cell + ivec2(1, 0), 0);
  vec4 turn = vec4(a.w, b.xyz);
  vSeed = fract(sin(dot(a.xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  vFade = entry.y;

  vec3 world = a.xyz + rotate(position, turn) * b.w;
  #ifndef DEPTH_PASS
    world += wind(world, _part.z * b.w);
  #endif

  vNormal = rotate(normal, turn);
  #ifdef ABOARD
    vNormal = board(world) * vNormal;
  #endif
  vWorld = world;
  vUv = _uv;
  vTint = vec4(pow(color.rgb, vec3(2.2)), color.a);
  vLayer = floor(_part.x * 255.0 + 0.5);
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}