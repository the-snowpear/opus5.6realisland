// 星屑：鲲身掠过某处之后 age 秒，光点亮起、飘散、沉落。
#include <xs_common>
#include <xs_view>
uniform float uTime;
uniform float uNight;
uniform float uHead;

in vec3 traits;  // x 沿程位置 y 随机数 z 大小

out vec3 vWorld;
flat out vec3 vColor;

void main() {
  float age = mod(uHead - traits.x, CIRCUIT) / SPEED;
  float seed = traits.y * 6.2831853;
  float glow = smoothstep(0.0, 1.6, age) * exp(-age / (LIFE * 0.3)) * smoothstep(LIFE, LIFE * 0.7, age);
  if (glow < 0.004) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 1.0;
    return;
  }
  vec3 swirl = vec3(sin(seed * 7.0 + age * 0.35), cos(seed * 3.0 + age * 0.28), sin(seed * 5.0 - age * 0.31));
  vWorld = position + swirl * (1.5 + age * 0.75) - vec3(0.0, 0.02 * age * age, 0.0);
  vec4 view = viewMatrix * vec4(vWorld, 1.0);
  gl_Position = projectionMatrix * view;

  // 光点小于最小像素时改以亮度递减，避免远处闪烁
  float height = float(textureSize(uDepth, 0).y);
  float pixels = 1.5 * traits.z * projectionMatrix[1][1] * height * 0.5 / max(-view.z, 0.1);
  gl_PointSize = clamp(pixels, 2.2, 40.0);
  float energy = min(1.0, sq(pixels / gl_PointSize));
  float twinkle = 0.35 + 0.65 * sq(0.5 + 0.5 * sin(uTime * (1.2 + 2.4 * traits.y) + seed * 9.0));
  vec3 tint = mix(vec3(0.3, 1.0, 0.86), vec3(1.0, 0.82, 0.5), step(0.78, fract(traits.y * 17.0)));
  vColor = tint * glow * twinkle * max(energy, 0.1) * mix(0.35, 1.0, uNight);
}