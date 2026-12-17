// 瀑布水帘：沿烘焙好的水束轨迹，附加轻微的风摆；ABOARD 时随鲲身而动。
in vec4 color;
in vec2 _flow;

uniform float uTime;
#ifdef ABOARD
  #include <xs_kun>
#endif

out vec3 vWorld;
out vec3 vNormal;
out vec4 vTraits;  // r 致密度 g 边缘 b 湍流 a 归一化下落时间
out vec2 vFlow;    // x 横向（米） y 下落时间（秒）

void main() {
  vec3 p = position;
  vNormal = normal;
  #ifdef ABOARD
    vNormal = board(p) * normal;
  #endif
  vec4 world = modelMatrix * vec4(p, 1.0);
  float loose = smoothstep(0.08, 0.6, color.a);
  world.x += sin(uTime * 0.7 + _flow.y * 1.3 + _flow.x) * loose * 1.1;
  world.z += cos(uTime * 0.53 + _flow.y * 1.1) * loose * 0.8;
  vWorld = world.xyz;
  vTraits = color;
  vFlow = _flow;
  gl_Position = projectionMatrix * viewMatrix * world;
}
