// 测光：对最粗一级泛光取中央加权的对数平均，得出曝光补偿，并随时间缓缓适应。
#include <xs_common>

uniform sampler2D uSource;
uniform sampler2D uPrevious;
uniform float uExposure;
uniform float uKey;      // 基准亮度，等于此值时不作补偿
uniform vec2 uRange;     // 补偿倍数的上下限
uniform float uRate;     // 本帧的适应比例，1 为立即到位

out vec4 fragColor;

const ivec2 GRID = ivec2(10, 6);
const float STRENGTH = 0.6;

void main() {
  float sum = 0.0;
  float total = 0.0;
  for (int y = 0; y < GRID.y; y++) {
    for (int x = 0; x < GRID.x; x++) {
      vec2 uv = (vec2(x, y) + 0.5) / vec2(GRID);
      float weight = exp(-3.0 * dot(uv - 0.5, uv - 0.5));
      sum += log2(luma(textureLod(uSource, uv, 0.0).rgb) + 1e-5) * weight;
      total += weight;
    }
  }
  float level = exp2(sum / total) * uExposure;
  float gain = clamp(pow(uKey / level, STRENGTH), uRange.x, uRange.y);
  fragColor = vec4(mix(texelFetch(uPrevious, ivec2(0), 0).r, gain, uRate), level, 0.0, 1.0);
}
