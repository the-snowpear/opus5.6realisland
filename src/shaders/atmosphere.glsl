// 基于物理的大气散射（Hillaire 2020 的 LUT 方案），长度单位为千米。
const float GROUND_R = 6360.0;
const float TOP_R = 6460.0;
const vec3 RAYLEIGH = vec3(5.802e-3, 13.558e-3, 33.1e-3);
const float MIE_SCATTER = 3.996e-3;
const float MIE_EXTINCT = 8.396e-3;
const vec3 OZONE = vec3(0.650e-3, 1.881e-3, 0.085e-3);

uniform float uHaze;

void medium(float altitude, out vec3 rayleigh, out float mie, out vec3 extinction) {
  float h = max(altitude, 0.0);
  float dr = exp(-h / 8.0);
  float dm = exp(-h / 1.2) * uHaze;
  float dz = max(0.0, 1.0 - abs(h - 25.0) / 15.0);
  rayleigh = RAYLEIGH * dr;
  mie = MIE_SCATTER * dm;
  extinction = rayleigh + MIE_EXTINCT * dm + OZONE * dz;
}

float exitDistance(float r, float mu) {
  return max(0.0, -r * mu + sqrt(max(0.0, r * r * (mu * mu - 1.0) + TOP_R * TOP_R)));
}

/** 与地球的交点距离，未相交返回 -1。 */
float groundDistance(float r, float mu) {
  float disc = r * r * (mu * mu - 1.0) + GROUND_R * GROUND_R;
  return mu < 0.0 && disc >= 0.0 ? -r * mu - sqrt(disc) : -1.0;
}

vec2 transmittanceUv(float r, float mu) {
  float H = sqrt(TOP_R * TOP_R - GROUND_R * GROUND_R);
  float rho = sqrt(max(0.0, r * r - GROUND_R * GROUND_R));
  float d = exitDistance(r, mu);
  float dMin = TOP_R - r;
  float dMax = rho + H;
  return vec2((d - dMin) / (dMax - dMin), rho / H);
}

vec3 sunTransmittance(sampler2D lut, float r, float mu) {
  return groundDistance(r, mu) > 0.0 ? vec3(0.0) : textureLod(lut, transmittanceUv(r, mu), 0.0).rgb;
}

float rayleighPhase(float c) { return 3.0 / (16.0 * PI) * (1.0 + c * c); }
float miePhase(float c) {
  const float g = 0.8;
  float k = 3.0 / (8.0 * PI) * (1.0 - g * g) / (2.0 + g * g);
  return k * (1.0 + c * c) / pow(1.0 + g * g - 2.0 * g * c, 1.5);
}
