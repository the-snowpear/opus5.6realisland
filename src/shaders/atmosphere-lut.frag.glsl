// 大气 LUT 的三个烘焙阶段：TRANSMITTANCE / MULTISCATTER / SKY
#include <xs_common>
#include <xs_atmosphere>

in vec2 vUv;
out vec4 fragColor;

#ifdef TRANSMITTANCE

void main() {
  float H = sqrt(TOP_R * TOP_R - GROUND_R * GROUND_R);
  float rho = H * vUv.y;
  float r = sqrt(rho * rho + GROUND_R * GROUND_R);
  float dMin = TOP_R - r;
  float d = dMin + vUv.x * (rho + H - dMin);
  float mu = d == 0.0 ? 1.0 : clamp((H * H - rho * rho - d * d) / (2.0 * r * d), -1.0, 1.0);

  const int STEPS = 48;
  float dt = exitDistance(r, mu) / float(STEPS);
  vec3 depth = vec3(0.0);
  for (int i = 0; i < STEPS; i++) {
    float t = (float(i) + 0.5) * dt;
    vec3 rayleigh, extinction;
    float mie;
    medium(sqrt(r * r + t * t + 2.0 * r * mu * t) - GROUND_R, rayleigh, mie, extinction);
    depth += extinction * dt;
  }
  fragColor = vec4(exp(-depth), 1.0);
}

#else

uniform sampler2D uTransmittance;


#ifdef MULTISCATTER

/** 各向同性近似下的二次散射源与能量传递系数。 */
void main() {
  float muSun = vUv.x * 2.0 - 1.0;
  float r = GROUND_R + 0.01 + vUv.y * (TOP_R - GROUND_R - 0.02);
  vec3 sun = vec3(sqrt(1.0 - muSun * muSun), muSun, 0.0);
  vec3 radiance = vec3(0.0);
  vec3 transfer = vec3(0.0);
  const int DIRS = 8;
  const int STEPS = 20;
  for (int a = 0; a < DIRS; a++) {
    for (int b = 0; b < DIRS; b++) {
      float y = 1.0 - 2.0 * (float(a) + 0.5) / float(DIRS);
      float phi = TAU * (float(b) + 0.5) / float(DIRS);
      vec3 dir = vec3(cos(phi) * sqrt(1.0 - y * y), y, sin(phi) * sqrt(1.0 - y * y));
      float hit = groundDistance(r, y);
      float dt = (hit > 0.0 ? hit : exitDistance(r, y)) / float(STEPS);
      vec3 through = vec3(1.0);
      for (int i = 0; i < STEPS; i++) {
        vec3 p = vec3(0.0, r, 0.0) + dir * (float(i) + 0.5) * dt;
        float pr = length(p);
        vec3 rayleigh, extinction;
        float mie;
        medium(pr - GROUND_R, rayleigh, mie, extinction);
        vec3 stepThrough = exp(-extinction * dt);
        vec3 scatter = rayleigh + mie;
        vec3 integral = (1.0 - stepThrough) / max(extinction, 1e-7);
        vec3 lit = sunTransmittance(uTransmittance, pr, dot(p, sun) / pr);
        radiance += through * scatter * lit * integral / (4.0 * PI);
        transfer += through * scatter * integral;
        through *= stepThrough;
      }
      if (hit > 0.0) {
        vec3 p = vec3(0.0, r, 0.0) + dir * hit;
        float cosSun = max(dot(normalize(p), sun), 0.0);
        radiance += through * sunTransmittance(uTransmittance, GROUND_R + 0.001, cosSun) * cosSun * 0.12 / PI;
      }
    }
  }
  float n = float(DIRS * DIRS);
  fragColor = vec4(radiance / n / (1.0 - transfer / n), 1.0);
}

#endif

#ifdef SKY

uniform sampler2D uMultiscatter;
uniform vec3 uSunDir;
uniform vec3 uSunIlluminance;

void main() {
  vec3 dir = panoDirection(vUv);
  float r = GROUND_R + 0.22;
  float hit = groundDistance(r, dir.y);
  float range = hit > 0.0 ? hit : exitDistance(r, dir.y);
  float c = dot(dir, uSunDir);
  float pr = rayleighPhase(c);
  float pm = miePhase(c);

  const int STEPS = 40;
  vec3 through = vec3(1.0);
  vec3 radiance = vec3(0.0);
  float previous = 0.0;
  for (int i = 0; i < STEPS; i++) {
    float s = (float(i) + 1.0) / float(STEPS);
    float next = range * s * s;
    float dt = next - previous;
    vec3 p = vec3(0.0, r, 0.0) + dir * (previous + dt * 0.5);
    previous = next;
    float radius = length(p);
    float muSun = dot(p, uSunDir) / radius;
    vec3 rayleigh, extinction;
    float mie;
    medium(radius - GROUND_R, rayleigh, mie, extinction);
    vec3 stepThrough = exp(-extinction * dt);
    vec2 msUv = vec2(muSun * 0.5 + 0.5, (radius - GROUND_R) / (TOP_R - GROUND_R));
    vec3 source = (rayleigh * pr + mie * pm) * sunTransmittance(uTransmittance, radius, muSun);
    source += (rayleigh + mie) * textureLod(uMultiscatter, msUv, 0.0).rgb;
    radiance += through * source * (1.0 - stepThrough) / max(extinction, 1e-7);
    through *= stepThrough;
  }
  fragColor = vec4(radiance * uSunIlluminance, 1.0);
}

#endif
#endif
