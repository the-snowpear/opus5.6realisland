// 鲲：躯体沿脊柱摆动；翼鳍如鹏翼扇动，尾幅与长绦随波飘拂。
#include <xs_kun>
uniform float uTime;
uniform float uSpread;  // 翼鳍的舒展，穿行窄处时收拢

#ifdef FIN
  in vec3 _fin;    // x 鳍条序号 y 自根到梢 z 沿程（米）
  in vec3 _sway;   // 飘拂幅度（米）
  in vec4 _hinge;  // xyz 铰点 w 扇动权重
  out vec3 vFin;
#else
  in vec4 color;    // r 天光遮蔽 g 凸度 b 苔草
  in vec4 _traits;  // r 岩石 g 玉髓 b 眼
  out vec4 vSurface;
  out vec4 vTraits;
  out mat3 vAxes;   // 局部轴 → 世界
#endif

out vec3 vWorld;
out vec3 vNormal;
out vec3 vLocal;

#ifdef FIN
  /** 鳍自根至梢弯成圆弧，梢部迟于根部；根部可整体向后收拢。 */
  vec3 flap(vec3 p) {
    float weight = _hinge.w;
    if (weight > 0.0) {
      float side = sign(_hinge.x);
      vec3 q = p - _hinge.xyz;
      q.x *= side;
      float fold = (1.0 - uSpread) * 0.95 * weight;
      q.xz = vec2(q.x * cos(fold) + q.z * sin(fold), q.z * cos(fold) - q.x * sin(fold));
      float beat = uTime * BEAT;
      float root = weight * (0.1 + 0.24 * sin(beat));
      float bend = weight * (0.42 * sin(beat - 1.1) - 0.12) / 70.0;
      bend = abs(bend) < 1e-5 ? 1e-5 : bend;
      float angle = root + bend * max(q.x, 0.0);
      vec2 arc = vec2(sin(angle) - sin(root), cos(root) - cos(angle)) / bend + vec2(cos(root), sin(root)) * min(q.x, 0.0);
      p = _hinge.xyz + vec3((arc.x - sin(angle) * q.y) * side, arc.y + cos(angle) * q.y, q.z);
    }
    float wave = uTime * 1.15 + p.z * 0.052 - abs(p.x) * 0.02;
    return p + _sway * (sin(wave) + 0.4 * sin(wave * 2.3 + 1.7));
  }
#endif

void main() {
  vec3 p = position;
  vec3 n = normal;
  vLocal = position;
  #ifdef FIN
    // 变形后的法线由邻近两点的位移求得
    vec3 a = normalize(cross(n, abs(n.x) < 0.8 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0)));
    vec3 b = cross(n, a);
    p = flap(position);
    n = normalize(cross(flap(position + a * 0.5) - p, flap(position + b * 0.5) - p));
    vFin = _fin;
  #else
    vSurface = color;
    vTraits = _traits;
  #endif
  mat3 axes = board(p);
  #ifndef FIN
    vAxes = axes;
  #endif
  vWorld = p;
  vNormal = axes * n;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}