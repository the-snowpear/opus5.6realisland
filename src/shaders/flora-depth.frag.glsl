// 草木投影：按叶簇镂空。
uniform sampler2DArray uAlbedoMaps;

in vec2 vUv;
flat in float vLayer;
out vec4 fragColor;

void main() {
  if (int(vLayer) != LAYER_BARK && texture(uAlbedoMaps, vec3(vUv, vLayer)).a < 0.4) discard;
  fragColor = vec4(1.0);
}