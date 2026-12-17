// 草木材质：叶簇镂空、透光，株间深浅各异。
#include <xs_common>
#include <xs_world>
#include <xs_lighting>

uniform sampler2DArray uAlbedoMaps;  // rgb 固有色(sRGB) a 不透明度
uniform sampler2DArray uNormalMaps;  // rg 法线 b 遮蔽

in vec3 vWorld;
in vec3 vNormal;
in vec2 vUv;
in vec4 vTint;
flat in float vLayer;
flat in float vSeed;
flat in float vFade;
out vec4 fragColor;

/** 叶簇覆盖率：随多级纹理级别补偿不透明度，远处树冠不致稀疏。 */
float leafCoverage(float alpha) {
  vec2 texel = vUv * vec2(textureSize(uAlbedoMaps, 0).xy);
  float level = 0.5 * log2(max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel))) + 1e-8) + uLodBias;
  alpha *= 1.0 + 0.2 * max(level, 0.0);
  return sat((alpha - 0.42) / max(fwidth(alpha), 0.02) + 0.5);
}

void main() {
  float phase = dither(gl_FragCoord.xy, uFrame);
  if (vFade > 0.0 ? phase >= vFade : phase < -vFade) discard;
  bool bark = int(vLayer) == LAYER_BARK;
  vec4 a = texture(uAlbedoMaps, vec3(vUv, vLayer), uLodBias);
  vec3 p = vWorld;
  if (!bark) {
    // 侧对视线的叶片渐隐，免得看出是薄片；取相位低位作抖动，与换级渐变互不相关
    float facing = abs(dot(normalize(cross(dFdx(p), dFdy(p))), normalize(cameraPosition - p)));
    if (leafCoverage(a.a) * smoothstep(0.04, 0.28, facing) <= fract(phase * 8.0)) discard;
  }
  vec4 b = texture(uNormalMaps, vec3(vUv, vLayer), uLodBias);
  vec3 n = normalize(vNormal);
  Surface s = defaultSurface();
  s.albedo = toLinear(a.rgb) * vTint.rgb;
  s.occlusion = b.b * vTint.a;
  vec2 bump = (b.rg * 2.0 - 1.0) * (bark ? 1.0 : 0.75);
  s.normal = normalize(tangentFrame(n, p, vUv) * vec3(bump, sqrt(max(1.0 - dot(bump, bump), 0.05))));

  if (bark) {
    s.roughness = 0.92;
    s.albedo = mix(s.albedo, vec3(0.05, 0.07, 0.03), 0.4 * smoothstep(0.45, 0.75, valueNoise3(p * 1.4)));
  } else {
    s.roughness = 0.84;
    s.gloss = 0.22;
    s.transmission = vec3(0.75, 0.81, 0.42);
    float season = valueFbm(p.xz * 0.018 + 40.0) * 0.6 + vSeed * 0.4;
    s.albedo *= mix(vec3(0.74, 0.9, 1.0), vec3(1.3, 1.1, 0.72), season);
  }
  fragColor = shadeSurface(s, p, n, phase);
}