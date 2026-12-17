// 合成：场景 + 屏幕空间遮蔽 → 大气透视 → 体积云雾。alpha 输出重投影用的视距。
#include <xs_common>
#include <xs_world>
#include <xs_view>
#include <xs_sky>

uniform sampler2D uScene;
uniform sampler2D uOcclusion;
uniform sampler2D uVolume;
uniform sampler2D uVolumeDepth;
uniform vec2 uVolumeTexel;
uniform float uVolumeEnabled;
uniform float uOcclusionStrength;

in vec2 vUv;
out vec4 fragColor;

/** 深度感知上采样：取低分辨率邻域中与当前像素深度最接近的样本加权。 */
vec4 upsampleVolume(vec2 uv, float dist, out float cloudDistance) {
  vec2 p = uv / uVolumeTexel - 0.5;
  vec2 base = floor(p);
  vec2 f = p - base;
  vec4 sum = vec4(0.0);
  float depthSum = 0.0;
  float total = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i & 1, i >> 1);
    vec2 q = (base + o + 0.5) * uVolumeTexel;
    vec2 info = textureLod(uVolumeDepth, q, 0.0).rg;  // r: 云的平均距离 g: 步进终点距离
    vec2 w2 = mix(1.0 - f, f, o);
    float w = w2.x * w2.y / (0.02 + abs(info.g - min(dist, 4000.0)) / (4.0 + min(dist, 4000.0) * 0.03)) + 1e-5;
    sum += textureLod(uVolume, q, 0.0) * w;
    depthSum += info.r * w;
    total += w;
  }
  cloudDistance = depthSum / total;
  return sum / total;
}

void main() {
  vec3 ray = viewRay(vUv);
  vec3 dir = normalize(uViewRotation * ray);
  float dist = sceneDistance(vUv, ray);
  vec3 color;
  if (dist >= SKY_DISTANCE) {
    color = skyColor(dir);
  } else {
    vec4 scene = textureLod(uScene, vUv, 0.0);
    float occlusion = textureLod(uOcclusion, vUv, 0.0).r;
    color = scene.rgb * mix(1.0, occlusion, scene.a * uOcclusionStrength);
    color = aerialPerspective(color, uEye, dir, dist);
  }
  if (uVolumeEnabled > 0.5) {
    float cloudDistance;
    vec4 volume = upsampleVolume(vUv, dist, cloudDistance);
    color = color * volume.a + volume.rgb;
    dist = mix(cloudDistance, dist, smoothstep(0.25, 0.75, volume.a));
  }
  fragColor = vec4(max(color, vec3(0.0)), dist);
}
