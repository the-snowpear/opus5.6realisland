// 山石的投影取样：四种岩土材质，竖面双向投影，顶面俯视投影。需先包含 xs_common。
uniform sampler2DArray uAlbedoMaps;  // rgb 反照率(sRGB) a 高度
uniform sampler2DArray uNormalMaps;  // rg 法线 b 粗糙度 a AO

const float CLIFF = 0.0;
const float ROCK = 1.0;
const float MOSS = 2.0;
const float SOIL = 3.0;

struct Texel {
  vec3 albedo;
  float height;
  vec3 bump;  // 世界空间的法线扰动
  float roughness;
  float occlusion;
};

Texel fetch(vec2 uv, float layer, vec4 grad) {
  vec4 a = textureGrad(uAlbedoMaps, vec3(uv, layer), grad.xy, grad.zw);
  vec4 b = textureGrad(uNormalMaps, vec3(uv, layer), grad.xy, grad.zw);
  return Texel(toLinear(a.rgb), a.a, vec3(b.rg * 2.0 - 1.0, 0.0), b.b, b.a);
}
Texel blend(Texel a, Texel b, float t) {
  return Texel(mix(a.albedo, b.albedo, t), mix(a.height, b.height, t), mix(a.bump, b.bump, t), mix(a.roughness, b.roughness, t), mix(a.occlusion, b.occlusion, t));
}

/** 竖直崖面的双向投影，uv 沿层理方向展开。 */
Texel fetchSide(vec3 p, vec3 dx, vec3 dy, float side, float scale, float layer) {
  Texel x = fetch(p.zy * scale, layer, vec4(dx.zy, dy.zy) * scale);
  Texel z = fetch((p.xy + vec2(37.0, 11.0)) * scale, layer, vec4(dx.xy, dy.xy) * scale);
  x.bump = vec3(0.0, x.bump.y, x.bump.x);
  z.bump = vec3(z.bump.x, z.bump.y, 0.0);
  return blend(x, z, side);
}
Texel fetchTop(vec3 p, vec3 dx, vec3 dy, float scale, float layer) {
  Texel t = fetch(p.xz * scale, layer, vec4(dx.xz, dy.xz) * scale);
  t.bump = vec3(t.bump.x, 0.0, t.bump.y);
  return t;
}
