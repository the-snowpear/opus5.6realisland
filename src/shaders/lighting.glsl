// 统一的表面着色模型：太阳直射 + 天光球谐 + 环境反射 + 局部灯光。需先包含 xs_common 与 xs_world。
uniform vec3 uSH[9];
uniform float uLodBias;
#ifndef XS_ENV_PANO
#define XS_ENV_PANO
uniform sampler2D uEnvPano;
#endif
uniform vec3 uBounceColor;
uniform vec3 uLanternColor;
uniform vec3 uJadeColor;

vec3 skyIrradiance(vec3 n) {
  vec3 e = uSH[0] * 0.886227
    + uSH[1] * 1.023328 * n.y + uSH[2] * 1.023328 * n.z + uSH[3] * 1.023328 * n.x
    + uSH[4] * 0.858086 * n.x * n.y + uSH[5] * 0.858086 * n.y * n.z
    + uSH[6] * (0.743125 * n.z * n.z - 0.247708)
    + uSH[7] * 0.858086 * n.x * n.z + uSH[8] * 0.429043 * (n.x * n.x - n.y * n.y);
  return max(e, vec3(0.0));
}

vec3 envRadiance(vec3 r, float roughness) {
  return textureLod(uEnvPano, panoUv(r), 1.0 + roughness * 6.0).rgb;
}

/** 由屏幕导数重建切线空间。 */
mat3 tangentFrame(vec3 n, vec3 p, vec2 uv) {
  vec3 px = dFdx(p);
  vec3 py = dFdy(p);
  vec2 ux = dFdx(uv);
  vec2 uy = dFdy(uv);
  vec3 a = cross(py, n);
  vec3 b = cross(n, px);
  vec3 t = a * ux.x + b * uy.x;
  vec3 s = a * ux.y + b * uy.y;
  float k = inversesqrt(max(max(dot(t, t), dot(s, s)), 1e-12));
  return mat3(t * k, s * k, n);
}

struct Surface {
  vec3 albedo;
  vec3 normal;
  vec3 emissive;
  float roughness;
  float metalness;
  float occlusion;
  vec3 transmission;  // 薄层透光的颜色，0 为不透光
  float gloss;        // 镜面反射的折减，用于彼此遮挡的叶簇
};

Surface defaultSurface() {
  return Surface(vec3(0.5), vec3(0.0, 1.0, 0.0), vec3(0.0), 0.9, 0.0, 1.0, vec3(0.0), 1.0);
}

/** 解析拟合的环境 BRDF（Karis 2014）。 */
vec3 envBrdf(vec3 f0, float roughness, float nv) {
  vec4 r = roughness * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
  float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  vec2 ab = vec2(-1.04, 1.04) * a + r.zw;
  return f0 * ab.x + ab.y;
}

/** 返回 rgb 出射辐射，a 为其中环境光占比（供屏幕空间遮蔽只作用于环境光）。 */
vec4 shadeSurface(Surface s, vec3 p, vec3 geoNormal, float phase) {
  vec3 v = normalize(cameraPosition - p);
  vec3 n = s.normal;
  float nv = max(dot(n, v), 1e-3);
  float nl = dot(n, uSunDir);
  vec3 diffuse = s.albedo * (1.0 - s.metalness);
  vec3 f0 = mix(vec3(0.04), s.albedo, s.metalness);

  // 直射
  vec3 direct = vec3(0.0);
  float through = s.transmission.g > 0.0 ? sat(0.35 - nl * 0.9) : 0.0;
  if (nl > 0.0 || through > 0.0) {
    float lit = sunVisibility(p, geoNormal, phase);
    vec3 h = normalize(v + uSunDir);
    float nh = sat(dot(n, h));
    float a = max(sq(s.roughness), 0.002);
    float d = sq(a) / (PI * sq(sq(nh) * (sq(a) - 1.0) + 1.0));
    float l = sat(nl);
    float g = 0.5 / max(mix(2.0 * l * nv, l + nv, a), 1e-4);
    vec3 f = f0 + (1.0 - f0) * pow(1.0 - sat(dot(v, h)), 5.0);
    direct = uSunColor * lit * (l * (diffuse / PI * (1.0 - f * s.gloss) + min(d, 60.0) * g * f * s.gloss));
    // 叶片、帆绢等薄层的透射光
    direct += uSunColor * lit * through * diffuse * s.transmission / PI * (0.6 + 1.6 * pow(sat(dot(-v, uSunDir)), 4.0));
  }

  // 环境
  VolumeInfo info = worldInfo(p + geoNormal * 5.0);
  float open = info.sky * s.occlusion;
  vec3 multi = max(vec3(open), ((2.0404 * s.albedo - 0.3324) * open + (-4.7951 * s.albedo + 0.6417)) * open * open + (2.7552 * s.albedo + 0.6903) * open);
  vec3 ambient = skyIrradiance(n) * multi;
  ambient += uBounceColor * (1.0 - 0.55 * info.sky) * s.occlusion * (0.75 - 0.35 * n.y);
  ambient += (uLanternColor * info.warm + uJadeColor * info.jade) * s.occlusion;
  vec3 indirect = ambient * diffuse / PI;
  vec3 r = reflect(-v, n);
  float specOpen = sat(pow(nv + open, exp2(-16.0 * s.roughness - 1.0)) - 1.0 + open);
  indirect += envRadiance(r, s.roughness) * envBrdf(f0, s.roughness, nv) * specOpen * s.gloss;

  vec3 total = direct + indirect + s.emissive;
  return vec4(total, sat(luma(indirect) / max(luma(total), 1e-5)));
}
