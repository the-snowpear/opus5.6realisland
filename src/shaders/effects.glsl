// 特效：绘于合成之后，自行处理景物遮挡与云雾。需先包含 xs_common、xs_world 与 xs_view。
uniform sampler2D uVolume;
uniform sampler2D uVolumeDepth;

/** p 处特效的可见度：被景物挡住则隐去，贴近表面时在 softness 米内淡出，云雾按远近遮掩。 */
float effectVisibility(vec3 p, float softness) {
  vec2 uv = gl_FragCoord.xy / vec2(textureSize(uDepth, 0));
  float dist = distance(p, uEye);
  float visible = sat((sceneDistance(uv, viewRay(uv)) - dist) / softness);
  float cloud = textureLod(uVolumeDepth, uv, 0.0).r;
  float through = textureLod(uVolume, uv, 0.0).a;
  return visible * mix(1.0, through, smoothstep(cloud * 0.7, cloud * 1.15, dist));
}
