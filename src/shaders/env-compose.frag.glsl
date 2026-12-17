// 环境全景：天空 + 远景云 + 下半球海面反照；PROBE 变体输出等距柱状的低分辨率探针供球谐投影。
#include <xs_common>
#include <xs_world>
#include <xs_sky>

in vec2 vUv;
out vec4 fragColor;

void main() {
#ifdef PROBE
  float el = (vUv.y - 0.5) * PI;
  float az = (vUv.x - 0.5) * TAU;
  vec3 d = vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el));
  fragColor = vec4(min(textureLod(uEnvPano, panoUv(d), 3.0).rgb, vec3(60.0)), 1.0);
#else
  vec3 d = panoDirection(vUv);
  vec3 color = textureLod(uSkyPano, panoUv(d), 0.0).rgb;
  if (d.y > 0.0) {
    vec4 cloud = textureLod(uCloudPano, cloudPanoUv(d), 0.0);
    color = color * cloud.a + cloud.rgb;
  } else {
    vec3 mirrored = textureLod(uSkyPano, panoUv(vec3(d.x, -d.y, d.z)), 0.0).rgb;
    float fresnel = 0.02 + 0.98 * pow(1.0 + d.y, 5.0);
    color = mirrored * fresnel + uSunColor * max(uSunDir.y, 0.0) * vec3(0.006, 0.016, 0.018);
  }
  fragColor = vec4(min(color, vec3(200.0)), 1.0);
#endif
}
