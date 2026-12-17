// 显影：锐化、泛光、曝光、色调映射、调色、暗角与颗粒。
#include <xs_common>

uniform sampler2D uImage;
uniform sampler2D uBloom;
uniform sampler2D uMeter;     // 测光所得的曝光补偿
uniform vec2 uTexel;
uniform float uExposure;
uniform float uBloomStrength;
uniform float uSharpen;
uniform float uContrast;
uniform float uSaturation;
uniform vec3 uShadowTint;
uniform vec3 uHighlightTint;
uniform float uVignette;
uniform float uGrain;
uniform float uFrame;

uniform sampler2D uFrozen;   // 切换时辰前的画面
uniform float uDissolve;     // 1 为旧画面，0 为新画面
uniform float uAspect;

in vec2 vUv;
out vec4 fragColor;

/** AgX 色调映射（Troy Sobotka），多项式近似由 Benjamin Wrensch 给出。 */
vec3 agx(vec3 c) {
  const mat3 INSET = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104);
  const mat3 OUTSET = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
  c = INSET * max(c, vec3(1e-6));
  c = sat((log2(c) + 12.47393) / (4.026069 + 12.47393));
  vec3 x2 = c * c;
  vec3 x4 = x2 * x2;
  c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
  return OUTSET * c;
}

vec3 grade(vec3 c) {
  c = sat(c);
  c = mix(c, c * c * (3.0 - 2.0 * c), uContrast);
  float y = luma(c);
  c = mix(vec3(y), c, uSaturation);
  c *= mix(uShadowTint, uHighlightTint, smoothstep(0.05, 0.75, y));
  return sat(c);
}

void main() {
  vec3 e = textureLod(uImage, vUv, 0.0).rgb;
  vec3 a = textureLod(uImage, vUv + vec2(0, uTexel.y), 0.0).rgb;
  vec3 b = textureLod(uImage, vUv - vec2(0, uTexel.y), 0.0).rgb;
  vec3 c = textureLod(uImage, vUv + vec2(uTexel.x, 0), 0.0).rgb;
  vec3 d = textureLod(uImage, vUv - vec2(uTexel.x, 0), 0.0).rgb;
  // 对比度自适应锐化，限制在邻域极值内以免产生光晕
  vec3 lo = min(e, min(min(a, b), min(c, d)));
  vec3 hi = max(e, max(max(a, b), max(c, d)));
  vec3 color = clamp(e + (e * 4.0 - a - b - c - d) * uSharpen, lo, hi);

  color = mix(color, textureLod(uBloom, vUv, 0.0).rgb, uBloomStrength) * uExposure * texelFetch(uMeter, ivec2(0), 0).r;
  color = grade(agx(color));

  vec2 q = (vUv - 0.5) * vec2(mix(1.0, uAspect, 0.35), 1.0);
  color *= 1.0 - uVignette * smoothstep(0.25, 1.0, length(q) * 1.25);
  color += (dither(gl_FragCoord.xy, uFrame) - 0.5) * (uGrain * (1.0 - 0.6 * luma(color)) + 1.0 / 255.0);

  if (uDissolve > 0.0) {
    // 水墨洇染式过渡
    float ink = valueFbm(vUv * vec2(uAspect, 1.0) * 3.2) * 0.75 + length(vUv - 0.5) * 0.45;
    float edge = smoothstep(uDissolve * 1.35 - 0.22, uDissolve * 1.35, ink);
    color = mix(textureLod(uFrozen, vUv, 0.0).rgb, color, edge);
  }
  fragColor = vec4(color, 1.0);
}
