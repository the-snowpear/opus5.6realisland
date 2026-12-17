// 以相机为中心的放射网格：近密远疏，按网格间距选取位移贴图的 mip，避免远处锯齿。
uniform sampler2D uDisplacement0;
uniform sampler2D uDisplacement1;
uniform vec2 uPatch;
uniform vec2 uCenter;
uniform float uSpread;
uniform sampler2D uCoastMap;
uniform vec4 uCoastInfo;  // x 覆盖边长 y 离岸距离量程 z 水深量程

in float aSpacing;
out vec3 vWorld;
out vec2 vFlat;
out float vCrest;

void main() {
  vec2 flatPos = position.xz * uSpread + uCenter;
  float spacing = aSpacing * uSpread;
  vec2 lod = log2(max(spacing * float(textureSize(uDisplacement0, 0).x) / uPatch, 1.0));
  vec3 wave = textureLod(uDisplacement0, flatPos / uPatch.x, lod.x).xyz;
  wave += textureLod(uDisplacement1, flatPos / uPatch.y, lod.y).xyz;

  // 近岸浅水处浪高衰减
  vec2 coast = textureLod(uCoastMap, flatPos / uCoastInfo.x + 0.5, 0.0).rg;
  bool inside = all(lessThan(abs(flatPos), vec2(uCoastInfo.x * 0.5)));
  wave *= inside ? mix(0.32, 1.0, smoothstep(0.02, 0.8, coast.r)) : 1.0;

  vec3 world = vec3(flatPos.x + wave.x, wave.y, flatPos.y + wave.z);
  // 远处海面随地球曲率下沉，使海平线自然
  float far = distance(flatPos, cameraPosition.xz);
  world.y -= far * far / (2.0 * 6371000.0);
  vWorld = world;
  vFlat = flatPos;
  vCrest = wave.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
