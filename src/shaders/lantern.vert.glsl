// 天灯：沿预先算好的航迹升起、远去；始终竖直朝向镜头。过小时放大为最小像素并按面积降低亮度。
#include <xs_common>
#include <xs_view>
uniform float uTime;
uniform sampler2D uPaths;
uniform float uStrength;

in vec3 traits;  // x 序号 y 随机数 z 全程秒数

out vec3 vWorld;
out vec2 vQuad;      // 灯身坐标：x 横向 −1..1，y 自底至顶 0..1
out float vEnergy;   // 因放大到最小像素而折减的亮度
out float vFlicker;
out float vSharp;    // 灯形清晰的程度：远处只余一点光

void main() {
  float duration = traits.z;
  float age = mod(uTime + traits.y * duration * 1.37, duration * 1.08);
  float s = age / duration;
  float glow = smoothstep(0.0, 0.012, s) * smoothstep(1.0, 0.82, s) * uStrength;
  if (glow < 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec2 row = vec2(0.5 + s * (float(SAMPLES) - 1.0), traits.x + 0.5) / vec2(float(SAMPLES), textureSize(uPaths, 0).y);
  vec3 center = textureLod(uPaths, row, 0.0).xyz;
  float seed = traits.y * 6.2831853;
  center += vec3(sin(uTime * 0.31 + seed * 5.0), sin(uTime * 0.23 + seed * 3.0) * 0.5, cos(uTime * 0.27 + seed * 7.0)) * 1.4;

  vec3 toEye = uEye - center;
  float dist = length(toEye);
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), toEye));
  float height = float(textureSize(uDepth, 0).y);
  float pixels = SIZE * height * 0.5 / (dist * uViewTan.y);
  float grow = max(1.0, 3.0 / pixels);
  // 四周留出光晕的余地
  vec2 quad = vec2(position.x * 2.6, position.y * 1.6 - 0.3);
  vec3 world = center + (side * quad.x * 0.36 + vec3(0.0, quad.y, 0.0)) * SIZE * grow;
  vWorld = world;
  vQuad = vec2(quad.x / 0.5, quad.y);
  vEnergy = glow / (grow * grow);
  vSharp = smoothstep(4.0, 14.0, pixels);
  vFlicker = 0.82 + 0.18 * sin(uTime * (7.0 + 5.0 * traits.y) + seed * 11.0) * sin(uTime * 3.1 + seed);
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}