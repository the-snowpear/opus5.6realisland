// 建筑投影：仅栏杆需要镂空。
uniform sampler2DArray uAlbedoMaps;

in vec2 vUv;
flat in vec4 vPart;
out vec4 fragColor;

void main() {
  if (int(vPart.x) == LAYER_RAILING && texture(uAlbedoMaps, vec3(vUv, vPart.x)).a < 0.2) discard;
  fragColor = vec4(1.0);
}
