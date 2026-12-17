#define PI 3.14159265359
#define TAU 6.28318530718

float sat(float x) { return clamp(x, 0.0, 1.0); }
vec3 sat(vec3 x) { return clamp(x, 0.0, 1.0); }
float linstep(float a, float b, float x) { return sat((x - a) / (b - a)); }
float remap(float x, float a, float b, float c, float d) { return c + (x - a) * (d - c) / (b - a); }
float sq(float x) { return x * x; }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }

float hash12(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec2 hash22(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

/** 交错梯度噪声，逐帧以黄金分割步进：任意连续数帧都近乎均匀，经 TAA 累积后不留网纹。 */
float dither(vec2 pixel, float frame) {
  float pattern = fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
  return fract(pattern + 0.61803399 * mod(frame, 512.0));
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y);
}
float valueFbm(vec2 p) {
  return valueNoise(p) * 0.533 + valueNoise(p * 2.03 + 17.1) * 0.267 + valueNoise(p * 4.09 + 5.3) * 0.133 + valueNoise(p * 8.21 + 31.7) * 0.067;
}
float valueNoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 o = vec2(37.0, 17.0);
  vec2 a = i.xy + o * i.z;
  vec2 b = a + o;
  float lo = mix(mix(hash12(a), hash12(a + vec2(1, 0)), f.x), mix(hash12(a + vec2(0, 1)), hash12(a + vec2(1, 1)), f.x), f.y);
  float hi = mix(mix(hash12(b), hash12(b + vec2(1, 0)), f.x), mix(hash12(b + vec2(0, 1)), hash12(b + vec2(1, 1)), f.x), f.y);
  return mix(lo, hi, f.z);
}

/** 方向 → 天空全景图坐标。仰角用平方根映射，把分辨率集中到地平线附近。 */
vec2 panoUv(vec3 d) {
  float el = asin(clamp(d.y, -1.0, 1.0)) / (0.5 * PI);
  return vec2(atan(d.x, d.z) / TAU + 0.5, 0.5 + 0.5 * sign(el) * sqrt(abs(el)));
}
vec3 panoDirection(vec2 uv) {
  float s = uv.y * 2.0 - 1.0;
  float el = sign(s) * s * s * 0.5 * PI;
  float az = (uv.x - 0.5) * TAU;
  return vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el));
}

float henyeyGreenstein(float c, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * PI * pow(max(1.0 + g2 - 2.0 * g * c, 1e-4), 1.5));
}
