// FFT 海浪模拟的三个阶段：
// SPECTRUM 时间演化频谱 → FFT 逐级蝶形（先横后纵）→ ASSEMBLE 位移、坡度与浪沫
#define PI 3.14159265359
#define TAU 6.28318530718

uniform float uSize;

vec2 cmul(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
vec2 timesI(vec2 a) { return vec2(-a.y, a.x); }

#ifdef SPECTRUM

uniform sampler2D uInitial;  // xy: h0(k) zw: conj(h0(-k))
uniform float uPatch;
uniform float uTime;
layout(location = 0) out vec4 outA;  // (Dx + iDz, h + iDxz)
layout(location = 1) out vec4 outB;  // (hx + ihz, Dxx + iDzz)

void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  vec2 n = vec2(cell);
  n -= step(uSize * 0.5, n) * uSize;
  vec2 k = TAU * n / uPatch;
  float len = length(k);
  vec4 h0 = texelFetch(uInitial, cell, 0);
  if (len < 1e-5) {
    outA = outB = vec4(0.0);
    return;
  }
  float phase = sqrt(9.81 * len) * uTime;
  vec2 e = vec2(cos(phase), sin(phase));
  vec2 h = cmul(h0.xy, e) + cmul(h0.zw, vec2(e.x, -e.y));
  vec2 ih = timesI(h);
  vec2 dx = -ih * k.x / len;
  vec2 dz = -ih * k.y / len;
  outA = vec4(dx + timesI(dz), h + timesI(h * k.x * k.y / len));
  outB = vec4(ih * k.x + timesI(ih * k.y), h * k.x * k.x / len + timesI(h * k.y * k.y / len));
}

#endif
#ifdef FFT

uniform sampler2D uInputA;
uniform sampler2D uInputB;
uniform float uSpan;
uniform bool uVertical;
layout(location = 0) out vec4 outA;
layout(location = 1) out vec4 outB;

void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  float index = float(uVertical ? cell.y : cell.x);
  float even = floor(index / uSpan) * uSpan * 0.5 + mod(index, uSpan * 0.5);
  ivec2 p = uVertical ? ivec2(cell.x, int(even)) : ivec2(int(even), cell.y);
  ivec2 q = p + (uVertical ? ivec2(0, int(uSize * 0.5)) : ivec2(int(uSize * 0.5), 0));
  float angle = TAU * index / uSpan;
  vec2 w = vec2(cos(angle), sin(angle));
  vec4 a0 = texelFetch(uInputA, p, 0);
  vec4 a1 = texelFetch(uInputA, q, 0);
  vec4 b0 = texelFetch(uInputB, p, 0);
  vec4 b1 = texelFetch(uInputB, q, 0);
  outA = a0 + vec4(cmul(w, a1.xy), cmul(w, a1.zw));
  outB = b0 + vec4(cmul(w, b1.xy), cmul(w, b1.zw));
}

#endif
#ifdef ASSEMBLE

uniform sampler2D uInputA;
uniform sampler2D uInputB;
uniform sampler2D uPrevious;
uniform float uChop;
uniform float uFade;
in vec2 vUv;
layout(location = 0) out vec4 outDisplacement;  // xyz 位移
layout(location = 1) out vec4 outSlope;         // xy 坡度 z 坡度平方均值 w 浪沫

void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  vec4 a = texelFetch(uInputA, cell, 0);
  vec4 b = texelFetch(uInputB, cell, 0);
  float sxx = 1.0 + uChop * b.z;
  float szz = 1.0 + uChop * b.w;
  float sxz = uChop * a.w;
  float jacobian = sxx * szz - sxz * sxz;
  vec2 slope = b.xy / max(vec2(sxx, szz), 0.35);
  float foam = max(textureLod(uPrevious, vUv, 0.0).w * uFade, smoothstep(0.52, 0.12, jacobian));
  outDisplacement = vec4(a.x * uChop, a.z, a.y * uChop, 1.0);
  outSlope = vec4(slope, dot(slope, slope), foam);
}

#endif
