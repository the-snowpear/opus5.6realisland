// 可平铺的云噪声体：R Perlin-Worley、G 中频 Worley、B 高频 Worley、A 低频 Perlin。逐层绘制。
#include <xs_common>

uniform float uSlice;
in vec2 vUv;
out vec4 fragColor;

vec3 latticeHash(vec3 id, float period, float seed) {
  return hash33(mod(id, period) + seed);
}

float perlin(vec3 uvw, float freq, float seed) {
  vec3 p = uvw * freq;
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float n[8];
  for (int k = 0; k < 8; k++) {
    vec3 o = vec3(k & 1, (k >> 1) & 1, k >> 2);
    vec3 g = latticeHash(i + o, freq, seed) * 2.0 - 1.0;
    n[k] = dot(g, f - o);
  }
  float a = mix(mix(n[0], n[1], u.x), mix(n[2], n[3], u.x), u.y);
  float b = mix(mix(n[4], n[5], u.x), mix(n[6], n[7], u.x), u.y);
  return mix(a, b, u.z);
}

float worley(vec3 uvw, float freq, float seed) {
  vec3 p = uvw * freq;
  vec3 i = floor(p);
  vec3 f = fract(p);
  float nearest = 1.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      for (int z = -1; z <= 1; z++) {
        vec3 o = vec3(x, y, z);
        vec3 d = o + latticeHash(i + o, freq, seed) - f;
        nearest = min(nearest, dot(d, d));
      }
    }
  }
  return 1.0 - sqrt(nearest);
}

float perlinFbm(vec3 p, float freq, float seed) {
  float sum = 0.0;
  float amp = 1.0;
  float norm = 0.0;
  for (int i = 0; i < 5; i++) {
    sum += amp * perlin(p, freq, seed + float(i) * 13.0);
    norm += amp;
    amp *= 0.55;
    freq *= 2.0;
  }
  return sum / norm;
}

void main() {
  vec3 p = vec3(vUv, uSlice);
  float base = perlinFbm(p, 4.0, 3.0) * 0.95 + 0.5;
  float cells = worley(p, 4.0, 41.0) * 0.625 + worley(p, 8.0, 47.0) * 0.25 + worley(p, 16.0, 53.0) * 0.125;
  float billow = sat(remap(base, cells - 1.0, 1.0, 0.0, 1.0));
  float mid = worley(p, 8.0, 61.0) * 0.625 + worley(p, 16.0, 67.0) * 0.25 + worley(p, 32.0, 71.0) * 0.125;
  float high = worley(p, 16.0, 83.0) * 0.625 + worley(p, 32.0, 89.0) * 0.375;
  fragColor = vec4(billow, mid, high, sat(perlinFbm(p, 2.0, 97.0) * 1.1 + 0.5));
}
