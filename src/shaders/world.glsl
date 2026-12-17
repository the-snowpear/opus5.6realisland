// 全场景共享的世界信息：时间、太阳、三维体数据与阴影。
uniform float uTime;
uniform float uFrame;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uCloudShade;

uniform sampler3D uWorldVolume;
uniform vec3 uVolumeMin;
uniform vec3 uVolumeSize;
uniform vec2 uDistanceRange;

uniform sampler2D uShadowMap0;
uniform sampler2D uShadowMap1;
uniform sampler2D uShadowMap2;
uniform mat4 uShadowMatrix0;
uniform mat4 uShadowMatrix1;
uniform mat4 uShadowMatrix2;
// xy: 每米对应的 uv，z: 深度范围（米），w: 纹素边长（米）
uniform vec4 uShadowScale0;
uniform vec4 uShadowScale1;
uniform vec4 uShadowScale2;

struct VolumeInfo {
  float rock;  // 到岩体的距离（米）
  float sky;   // 天空可见度
  float warm;  // 灯火辐照
  float jade;  // 玉髓辐照
};

VolumeInfo worldInfo(vec3 p) {
  vec4 t = textureLod(uWorldVolume, (p - uVolumeMin) / uVolumeSize, 0.0);
  return VolumeInfo(mix(uDistanceRange.x, uDistanceRange.y, t.r), t.g, t.b * t.b, t.a * t.a);
}

vec2 vogelDisk(int i, int n, float phase) {
  float r = sqrt((float(i) + 0.5) / float(n));
  float a = float(i) * 2.39996323 + phase * TAU;
  return r * vec2(cos(a), sin(a));
}

vec3 toShadow(mat4 m, vec3 p) { return (m * vec4(p, 1.0)).xyz; }
bool insideShadow(vec3 c, float margin) {
  return all(greaterThan(c.xy, vec2(margin))) && all(lessThan(c.xy, vec2(1.0 - margin))) && c.z < 1.0;
}

/** 单次采样的硬阴影，供体积光步进使用。 */
float hardShadow(vec3 p) {
  vec3 c = toShadow(uShadowMatrix0, p);
  float lit = insideShadow(c, 0.0) ? step(c.z - 0.0004, textureLod(uShadowMap0, c.xy, 0.0).r) : 1.0;
  c = toShadow(uShadowMatrix2, p);
  return insideShadow(c, 0.0) ? lit * step(c.z - 0.0004, textureLod(uShadowMap2, c.xy, 0.0).r) : lit;
}

#ifndef BLOCKER_TAPS
#define BLOCKER_TAPS 8
#define SHADOW_TAPS 14
#endif

/** 接触硬化软阴影：遮挡物越远，半影越宽。 */
float softShadow(sampler2D map, vec3 c, vec4 scale, float phase) {
  float z = c.z - scale.w * 1.6 / scale.z;
  float blockers = 0.0;
  float depth = 0.0;
  for (int i = 0; i < BLOCKER_TAPS; i++) {
    float d = textureLod(map, c.xy + vogelDisk(i, BLOCKER_TAPS, phase) * 2.4 * scale.xy, 0.0).r;
    if (d < z) {
      blockers += 1.0;
      depth += d;
    }
  }
  if (blockers < 0.5) return 1.0;
  float gap = (z - depth / blockers) * scale.z;
  float radius = clamp(gap * 0.011, scale.w * 1.1, 2.6);
  float lit = 0.0;
  for (int i = 0; i < SHADOW_TAPS; i++) {
    lit += step(z, textureLod(map, c.xy + vogelDisk(i, SHADOW_TAPS, phase) * radius * scale.xy, 0.0).r);
  }
  return lit / float(SHADOW_TAPS);
}

/** 高空云影：随风移动的大片明暗，让光线在群峰间游走。 */
float cloudShade(vec3 p) {
  vec2 q = p.xz - uSunDir.xz / max(uSunDir.y, 0.08) * p.y * 0.35;
  float n = valueFbm(q * 0.0021 + uTime * vec2(0.0032, 0.0018));
  return 1.0 - uCloudShade * smoothstep(0.44, 0.68, n);
}

#ifdef MIRROR_PASS
float sunVisibility(vec3 p, vec3 n, float phase) {
  return hardShadow(p + n * uShadowScale0.w * 2.0) * cloudShade(p);
}
#else
float sunVisibility(vec3 p, vec3 n, float phase) {
  float slant = 1.0 - sat(dot(n, uSunDir));
  vec3 c = toShadow(uShadowMatrix1, p + n * uShadowScale1.w * (1.0 + 2.5 * slant));
  float lit;
  if (insideShadow(c, 0.012 + 0.02 * phase)) {
    lit = softShadow(uShadowMap1, c, uShadowScale1, phase);
  } else {
    c = toShadow(uShadowMatrix0, p + n * uShadowScale0.w * (1.0 + 2.5 * slant));
    lit = insideShadow(c, 0.0) ? softShadow(uShadowMap0, c, uShadowScale0, phase) : 1.0;
  }
  c = toShadow(uShadowMatrix2, p + n * uShadowScale2.w * (1.0 + 2.5 * slant));
  if (lit > 0.0 && insideShadow(c, 0.0)) lit *= softShadow(uShadowMap2, c, uShadowScale2, phase);
  return lit * cloudShade(p);
}
#endif
