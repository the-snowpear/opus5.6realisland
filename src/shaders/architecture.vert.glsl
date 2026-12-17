uniform float uTime;
#ifdef ABOARD
  #include <xs_kun>
#endif

in vec4 color;
in vec2 _uv;
in vec4 _part;
#ifdef WINGED
  in vec2 wing;  // x 随机数 y 体型
#endif

out vec3 vWorld;
out vec3 vNormal;
out vec2 vUv;
out vec4 vTint;        // rgb 线性着色 a 环境遮蔽
out vec3 vGrain;       // 风化纹理坐标：静物取世界坐标，活动构件随身而动
flat out vec4 vPart;   // x 图层 y 发光
flat out float vSeed;  // 逐实例随机数

#ifdef WINGED
  const float WING_REACH = 1.6;

  /** 振翅：内翼领先、翼尖滞后，扇动与滑翔交替。 */
  void flap(inout vec3 world, inout vec3 n, mat3 turn, vec3 root, float seed, float size) {
    float span = _part.w;
    if (span <= 0.0) return;
    float beat = uTime * (6.6 + seed * 1.6) + seed * 40.0;
    float effort = mix(0.1, 1.0, smoothstep(-0.35, 0.35, sin(uTime * (0.23 + seed * 0.12) + seed * 23.0)));
    float inner = 0.1 + effort * (0.5 * sin(beat) + 0.08);
    float outer = effort * 0.75 * sin(beat - 1.15);
    float tip = max(span - 0.42, 0.0);
    float angle = inner + outer * smoothstep(0.35, 0.6, span);
    vec3 side = turn[0] * sign(dot(world - root, turn[0]));
    world += turn[1] * (span * sin(inner) + tip * sin(outer)) * WING_REACH * size;
    world -= side * (span * (1.0 - cos(inner)) + tip * (1.0 - cos(outer))) * WING_REACH * size;
    n = normalize(n * cos(angle) - side * sin(angle) * sign(dot(n, turn[1])));
  }
#endif

void main() {
  mat4 placement = modelMatrix * instanceMatrix;
  mat3 turn = mat3(normalize(placement[0].xyz), normalize(placement[1].xyz), normalize(placement[2].xyz));
  vec4 world = placement * vec4(position, 1.0);
  vNormal = normalize(mat3(placement) * normal);

  #if defined(MOVING) || defined(WINGED)
    vSeed = 0.37;
    vGrain = (world.xyz - placement[3].xyz) * turn;
  #else
    vSeed = fract(sin(dot(placement[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    vGrain = world.xyz;
  #endif

  // 灯笼、流苏随风轻摆；行进中的衣袂与长幡猎猎翻飞
  #ifdef MOVING
    float ripple = sin(uTime * 9.0 + dot(vGrain, vec3(3.0, 2.0, 5.0))) + 0.6 * sin(uTime * 14.0 + dot(vGrain, vec3(7.0, 5.0, 3.0)));
    world.xyz += (turn[0] * 0.6 + turn[1]) * ripple * 0.045 * _part.z;
  #else
    float gust = sin(uTime * 1.1 + world.x * 0.21 + world.z * 0.17) + 0.5 * sin(uTime * 2.3 + world.x * 0.5);
    world.xz += vec2(0.8, 0.5) * gust * 0.06 * _part.z;
  #endif
  #ifdef WINGED
    flap(world.xyz, vNormal, turn, placement[3].xyz, wing.x, wing.y);
  #endif

  #ifdef ABOARD
    vNormal = board(world.xyz) * vNormal;
  #endif

  vWorld = world.xyz;
  vUv = _uv;
  vTint = vec4(pow(color.rgb, vec3(2.2)), color.a);
  vPart = vec4(floor(_part.x * 255.0 + 0.5), _part.yzw);
  gl_Position = projectionMatrix * viewMatrix * world;
}
