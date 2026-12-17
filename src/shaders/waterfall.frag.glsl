// 瀑布：图案以“下落时间”为坐标匀速滚动，速度越快拉伸越长，自然呈现重力加速。
// 作为半透明水帘绘于合成之后，大气透视自行计算，遮挡与云雾见 effectVisibility。
#include <xs_common>
#include <xs_world>
#include <xs_lighting>
#include <xs_view>
#include <xs_sky>
#include <xs_effects>

in vec3 vWorld;
in vec3 vNormal;
in vec4 vTraits;
in vec2 vFlow;
out vec4 fragColor;

uniform float uNight;
uniform float uGlow;

/** 按像素足迹滤波的噪声：细过像素的纹理退为均值，远望柔和而不闪烁。 */
float strand(vec2 q) {
  vec2 footprint = fwidth(q);
  return mix(valueNoise(q), 0.5, smoothstep(0.25, 0.9, max(footprint.x, footprint.y)));
}

float strands(vec2 q) {
  return strand(q * vec2(0.32, 0.7) + 57.0) * 0.28 + strand(q * vec2(0.9, 1.5)) * 0.32
    + strand(q * vec2(2.6, 2.6) + 13.0) * 0.24 + strand(q * vec2(7.0, 4.5) + 31.0) * 0.16;
}

void main() {
  float density = vTraits.r;
  float turbulence = vTraits.b;
  float t = vFlow.y - uTime;
  float warp = valueNoise(vec2(vFlow.x * 0.35, t * 0.8)) * 1.4;
  float flow = strands(vec2(vFlow.x + warp, t * 1.6));
  // 成股坠落的水团
  float surge = valueNoise(vec2(vFlow.x * 0.12 + 5.0, t * 0.9));
  float cover = density * 1.25 + (surge - 0.5) * 0.34 + turbulence * 0.3;
  float edge = smoothstep(0.0, 1.0, vTraits.g + (flow - 0.5) * 0.7);
  float body = smoothstep(0.7 - cover * 0.62, 1.24 - cover * 0.46, flow + 0.12);
  float veil = density * (0.22 + 0.3 * surge) * vTraits.g;   // 水股之间的薄纱
  // 各股先后渗出岩面，避免泉眼处出现整齐的边缘
  float birth = 0.25 + 0.75 * valueNoise(vec2(vFlow.x * 0.7, 3.0));
  float dist = distance(vWorld, uEye);
  float alpha = max(body, veil) * edge * smoothstep(birth * 0.2, birth, vFlow.y) * effectVisibility(vWorld, 0.6 + dist * 0.002);
  if (alpha < 0.004) discard;

  vec3 n = normalize(vNormal);
  vec3 ray = (vWorld - uEye) / dist;
  if (!gl_FrontFacing) n = -n;
  float lit = mix(0.2, 1.0, sunVisibility(vWorld, n, dither(gl_FragCoord.xy, uFrame)));   // 水帘内多次散射，影界柔化
  VolumeInfo info = worldInfo(vWorld + n * 4.0);
  float froth = sat(0.45 + flow * 0.7 + turbulence * 0.4);
  float wrap = sat(dot(n, uSunDir) * 0.55 + 0.45);
  float glow = henyeyGreenstein(dot(ray, uSunDir), 0.6) * 2.2;
  vec3 sky = skyIrradiance(n);
  sky = mix(vec3(luma(sky)), sky, 0.55);   // 水沫多次散射，天光的蓝意随之减淡
  vec3 light = uSunColor * lit * (wrap / PI + glow * 0.5) + sky * mix(0.35, 1.0, info.sky) / PI;
  light += (uLanternColor * info.warm + uJadeColor * info.jade) / PI;
  // 水沫以前向散射为主，身后的天光大半透过水帘，背阴处也因此清亮
  vec2 uv = gl_FragCoord.xy / vec2(textureSize(uDepth, 0));
  light += envRadiance(ray, 0.3) * 0.7 * smoothstep(400.0, 3000.0, sceneDistance(uv, viewRay(uv)));
  vec3 tint = mix(vec3(0.42, 0.52, 0.53), vec3(0.84, 0.88, 0.88), froth);
  vec3 color = light * tint * (0.7 + 0.5 * flow);
  // 夜里水沫映着星月，点点闪烁，宛如星河倾泻
  float glint = smoothstep(0.86, 1.0, strand(vec2(vFlow.x * 3.1 + 17.0, t * 5.0))) * smoothstep(0.82, 1.0, strand(vec2(vFlow.x * 5.3, t * 2.2 + 9.0)));
  color += mix(vec3(0.7, 0.95, 1.0), vec3(1.0, 0.9, 0.7), step(0.5, fract(vFlow.x * 0.37))) * glint * uNight * uGlow * 1.6;
  color = aerialPerspective(color, uEye, ray, dist);
  fragColor = vec4(color * alpha, alpha);
}