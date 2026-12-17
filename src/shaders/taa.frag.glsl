// 时域超采样：把逐帧抖动的画面累积到输出分辨率的历史帧，兼作抗锯齿。内部分辨率再低，静止片刻也会收敛到原生清晰度。
#include <xs_common>

uniform sampler2D uCurrent;  // a: 视距
uniform sampler2D uHistory;  // a: 已累积的有效样本数
uniform vec3 uEye;
uniform mat3 uViewRotation;
uniform vec2 uViewTan;
uniform vec2 uJitter;
uniform mat4 uPreviousViewProjection;
uniform mat4 uCarrier;       // 世界 → 鲲身包围椭球的单位球坐标
uniform mat4 uCarrierDrift;  // 鲲身上的点：本帧位置 → 上一帧位置
uniform float uUpscale;      // 每个渲染像素合多少输出像素
uniform float uCapacity;     // 样本数上限：越大越稳，越小越跟手，0 为弃用历史
uniform float uClipWidth;

in vec2 vUv;
out vec4 fragColor;

vec3 toYCoCg(vec3 c) {
  return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25)));
}
vec3 toRgb(vec3 c) {
  return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z);
}
/** 压缩高亮，避免太阳高光在累积时闪烁。 */
vec3 compress(vec3 c) { return c / (1.0 + luma(c)); }
vec3 expand(vec3 c) { return c / max(1.0 - luma(c), 1e-3); }

/** 双三次采样历史颜色，样本数取自中央。 */
vec4 sampleHistory(vec2 uv) {
  vec2 size = vec2(textureSize(uHistory, 0));
  vec2 p = uv * size;
  vec2 c = floor(p - 0.5) + 0.5;
  vec2 f = p - c;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2;
  vec2 t0 = (c - 1.0) / size;
  vec2 t3 = (c + 2.0) / size;
  vec2 t12 = (c + w2 / w12) / size;
  vec4 middle = textureLod(uHistory, t12, 0.0);
  vec4 sum = vec4(middle.rgb, 1.0) * (w12.x * w12.y);
  sum += vec4(textureLod(uHistory, vec2(t12.x, t0.y), 0.0).rgb, 1.0) * (w12.x * w0.y);
  sum += vec4(textureLod(uHistory, vec2(t0.x, t12.y), 0.0).rgb, 1.0) * (w0.x * w12.y);
  sum += vec4(textureLod(uHistory, vec2(t3.x, t12.y), 0.0).rgb, 1.0) * (w3.x * w12.y);
  sum += vec4(textureLod(uHistory, vec2(t12.x, t3.y), 0.0).rgb, 1.0) * (w12.x * w3.y);
  return vec4(max(sum.rgb / sum.w, vec3(0.0)), middle.a);
}

void main() {
  ivec2 size = textureSize(uCurrent, 0);
  vec2 p = (vUv + uJitter * 0.5) * vec2(size);   // 本像素在抖动网格中的位置
  ivec2 cell = ivec2(floor(p));
  vec4 sharp = vec4(0.0);   // 核宽以输出像素计，只收落在本像素附近的样本
  vec4 soft = vec4(0.0);    // 核宽以渲染像素计，得到柔和的放大图
  vec3 mean = vec3(0.0);
  vec3 square = vec3(0.0);
  float nearest = 1e9;
  ivec2 nearestCell = cell;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      ivec2 q = clamp(cell + ivec2(x, y), ivec2(0), size - 1);
      vec4 c = texelFetch(uCurrent, q, 0);
      vec3 k = toYCoCg(compress(c.rgb));
      vec2 d = vec2(q) + 0.5 - p;
      float r2 = dot(d, d);
      sharp += vec4(k, 1.0) * exp(-4.5 * r2 * uUpscale * uUpscale);
      soft += vec4(k, 1.0) * exp(-2.3 * r2);
      mean += k;
      square += k * k;
      if (c.a < nearest) {
        nearest = c.a;
        nearestCell = q;
      }
    }
  }
  mean /= 9.0;
  vec3 deviation = sqrt(max(square / 9.0 - mean * mean, vec3(0.0)));
  soft.rgb /= soft.a;
  sharp += vec4(soft.rgb, 1.0) * 0.04;   // 附近没有样本时以柔和的颜色垫底
  sharp.rgb /= sharp.a;

  // 以邻域最近深度重投影，保住前景轮廓
  vec2 uv = (vec2(nearestCell) + 0.5) / vec2(size) - uJitter * 0.5;
  vec3 world = uEye + normalize(uViewRotation * vec3((uv * 2.0 - 1.0) * uViewTan, -1.0)) * nearest;
  vec3 aboard = (uCarrier * vec4(world, 1.0)).xyz;
  if (dot(aboard, aboard) < 1.0) world = (uCarrierDrift * vec4(world, 1.0)).xyz;
  vec4 clip = uPreviousViewProjection * vec4(world, 1.0);
  vec2 motion = clip.xy / clip.w * 0.5 + 0.5 - uv;
  vec2 previous = vUv + motion;
  float count = 0.0;
  vec3 color = soft.rgb;
  if (clip.w > 0.0 && previous == clamp(previous, 0.0, 1.0)) {
    vec4 history = sampleHistory(previous);
    vec3 delta = toYCoCg(compress(history.rgb)) - mean;
    vec3 units = abs(delta / (deviation * uClipWidth + 1e-4));
    float excess = max(1.0, max(units.x, max(units.y, units.z)));
    // 历史颜色超出邻域范围时拉回边界，并按超出的程度折减其分量
    count = min(history.a, uCapacity * mix(1.0, 0.75, sat(length(motion * vec2(size)) * 0.04))) / excess;
    // 历史单薄时先取柔和的颜色，再渐趋锐利，不露渲染像素的方块
    vec3 fresh = mix(soft.rgb, sharp.rgb, sat(count * 0.25));
    color = mix(mean + delta / excess, fresh, sharp.a / (count + sharp.a));
  }
  fragColor = vec4(max(expand(toRgb(color)), vec3(0.0)), count + sharp.a);
}
