// 河灯：随潮漂流、上下轻晃。灯身竖立朝向镜头；倒影平铺水面，朝镜头拉长，越是平视越长。
#include <xs_common>
#include <xs_view>
uniform float uTime;
uniform float uStrength;

in vec4 seat;   // xyz 起点 w 随机数
in float part;  // 0 灯身 1 倒影

out vec3 vWorld;
out vec2 vQuad;
out float vEnergy;
out float vPart;
out float vFlicker;

void main() {
  float phase = fract(uTime / LOOP + seat.w);
  float glow = smoothstep(0.0, 0.06, phase) * smoothstep(1.0, 0.9, phase) * uStrength;
  if (glow < 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float seed = seat.w * 6.2831853;
  vec3 center = seat.xyz + vec3(DRIFT.x, 0.0, DRIFT.y) * phase * LOOP;
  center.xz += vec2(sin(uTime * 0.11 + seed * 3.0), cos(uTime * 0.09 + seed * 5.0)) * 1.2;
  center.y += sin(uTime * 1.3 + seed * 7.0) * 0.06;

  vec3 toEye = uEye - center;
  float dist = length(toEye);
  float pixels = SIZE * float(textureSize(uDepth, 0).y) * 0.5 / (dist * uViewTan.y);
  float grow = max(1.0, 2.5 / pixels);
  vec3 world;
  if (part < 0.5) {
    vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), toEye));
    vQuad = vec2(position.x * 3.0, position.y * 2.2 - 0.4);
    world = center + (side * vQuad.x * 0.5 + vec3(0.0, vQuad.y, 0.0)) * SIZE * grow;
  } else {
    vec2 toward = normalize(toEye.xz);
    float graze = 1.0 - abs(toEye.y) / dist;
    float reach = SIZE * (2.0 + 16.0 * graze * graze) * grow;
    vec2 offset = vec2(-toward.y, toward.x) * position.x * SIZE * 1.8 * grow + toward * (position.y - 0.06) * reach;
    vQuad = vec2(position.x * 2.0, position.y);
    world = vec3(center.x + offset.x, 0.3, center.z + offset.y);
  }
  vWorld = world;
  vPart = part;
  vEnergy = glow / (grow * grow);
  vFlicker = 0.85 + 0.15 * sin(uTime * (6.0 + 4.0 * seat.w) + seed * 13.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}