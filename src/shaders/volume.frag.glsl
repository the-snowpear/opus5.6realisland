// 体积云海与光束：单次步进同时积分薄雾与云，逐步采样太阳阴影，自然形成峰影与丁达尔光。
#include <xs_common>
#include <xs_world>
#include <xs_view>
#include <xs_kun>

uniform sampler3D uCloudNoise;
uniform vec3 uAmbientHigh;
uniform vec3 uAmbientLow;
uniform vec3 uLanternColor;
uniform vec3 uJadeColor;
uniform float uCoverage;
uniform float uCloudBase;
uniform float uCloudTop;
uniform float uScarf;
uniform float uCloudSigma;
uniform float uMist;
uniform float uMistHeight;
uniform vec4 uSprays[8];
uniform vec4 uFallLip[CLOUD_FALLS];   // 崖口位置与宽度
uniform vec4 uFallFlow[CLOUD_FALLS];  // 向外方向（x、z）、落差与抛出系数
uniform vec4 uMendFrame;              // 天玦环心与朝向
uniform vec4 uMendArc;                // 缺口中线所在圆的圆心（环面坐标）、半径与半宽
uniform vec2 uMendSpan;               // 缺口两端的角度
uniform vec2 uCloudFalls;             // 云瀑与补玦之云的浓淡

in vec2 vUv;
layout(location = 0) out vec4 outLight;
layout(location = 1) out vec4 outDepth;

const float REGION = 1180.0;
const float CEILING = 560.0;
const float WAKE_REACH = SPINE_STEP * SPINE_SCALE * float(SPINE_NODES) * 0.62;

/** 视线与岛屿周围圆柱形体积区域的交段。 */
vec2 regionSpan(vec3 o, vec3 d) {
  float a = max(dot(d.xz, d.xz), 1e-6);
  float b = dot(o.xz, d.xz);
  float disc = b * b - a * (dot(o.xz, o.xz) - REGION * REGION);
  if (disc < 0.0) return vec2(1.0, 0.0);
  float s = sqrt(disc);
  vec2 span = vec2(-b - s, -b + s) / a;
  float y0 = (0.5 - o.y) / (abs(d.y) < 1e-5 ? 1e-5 : d.y);
  float y1 = (CEILING - o.y) / (abs(d.y) < 1e-5 ? 1e-5 : d.y);
  return vec2(max(max(span.x, min(y0, y1)), 0.0), min(span.y, max(y0, y1)));
}

vec3 wind() { return vec3(uTime * 1.9, 0.0, uTime * 1.1); }

/** 云海覆盖率：环岛缭绕，中轴海湾稀薄；高处是贴着峰壁的横云。 */
float coverageAt(vec3 p, float rock, vec4 broad) {
  float r = length(p.xz - vec2(0.0, 10.0));
  float shore = smoothstep(1060.0, 520.0, r + (broad.a - 0.5) * 620.0);
  float bay = 1.0 - 0.86 * smoothstep(190.0, 100.0, abs(p.x + (broad.g - 0.5) * 90.0)) * smoothstep(70.0, 130.0, p.z);
  // 云底与云顶随大尺度噪声起伏，近边缘处渐薄，平视时不致成为一块平板
  float base = uCloudBase + (broad.b - 0.5) * 44.0 * (1.0 - 0.6 * shore) + (1.0 - shore) * 22.0;
  float top = mix(base + 16.0, uCloudTop + (broad.r - 0.5) * 96.0, shore);
  float h = (p.y - base) / max(top - base, 8.0);
  float sea = smoothstep(0.0, 0.25, h) * smoothstep(1.0, 0.3, h) * smoothstep(0.0, 0.55, shore) * bay * uCoverage;

  float lift = (broad.g - 0.5) * 110.0;
  float bandA = abs(p.y - 212.0 - lift) / 17.0;
  float bandB = abs(p.y - 338.0 + lift * 0.7) / 14.0;
  float near = smoothstep(95.0, 12.0, rock);
  float scarf = max(smoothstep(1.0, 0.2, bandA), smoothstep(1.0, 0.2, bandB)) * near * uScarf * smoothstep(0.4, 0.62, broad.a);
  return max(sea, scarf);
}

const float MEND_DENSITY = 3.5;   // 补玦之云只被横穿而过，须比云帘浓些才显得出

/** 云瀑：云堆漫过崖口，先向外抛出，再贴着岩壁垂落，分成几股，愈往下愈宽愈淡。返回轮廓浓度与噪声坐标。 */
float fallShape(vec3 p, out vec3 flowAt) {
  float sum = 0.0;
  flowAt = p;
  for (int i = 0; i < CLOUD_FALLS; i++) {
    vec4 lip = uFallLip[i];
    vec4 flow = uFallFlow[i];
    vec3 rel = p - lip.xyz;
    float drop = -rel.y;
    if (drop < -18.0 || drop > flow.z) continue;
    float out_ = dot(rel.xz, flow.xy);
    float across = dot(rel.xz, vec2(-flow.y, flow.x));
    float fall = max(drop, 0.0);
    float progress = fall / flow.z;
    float spread = lip.w * (0.5 + 0.4 * progress);
    float lateral = 1.0 - sq(sat(abs(across) / spread));
    float sheet = exp(-sq((out_ - flow.w * sqrt(fall)) / (7.0 + fall * 0.11))) * smoothstep(-6.0, 4.0, drop);
    float strands = textureLod(uCloudNoise, vec3(across / 90.0 + float(i) * 0.31, drop / 900.0, 0.5), 0.0).a;
    sheet *= smoothstep(0.36, 0.6, strands + 0.2 * (1.0 - progress)) * mix(1.25, 0.5, progress);
    // 崖口上的云堆：圆拱形，自岛面向外漫溢
    float crown = smoothstep(lateral * (8.0 + 12.0 * strands), lateral * 2.0, -drop) * step(drop, 0.0) * smoothstep(-46.0, -12.0, out_) * smoothstep(10.0, -2.0, out_);
    float shape = max(sheet, crown * 0.8) * smoothstep(0.0, 0.5, lateral) * smoothstep(1.0, 0.35, progress);
    if (shape > sum) {
      sum = shape;
      flowAt = vec3(across, drop - uTime * 7.0, out_);
    }
  }
  return sum;
}

/** 补玦之云：沿缺口中线流过的一道云，粗细起伏，两端没入断岩。 */
float mendShape(vec3 p, out vec3 flowAt) {
  vec3 d = p - uMendFrame.xyz;
  float c = cos(uMendFrame.w);
  float s = sin(uMendFrame.w);
  vec2 q = vec2(d.x * c - d.z * s, d.y) - uMendArc.xy;
  float w = d.x * s + d.z * c;
  float rho = length(q);
  float theta = atan(q.y, q.x);
  float arc = theta * uMendArc.z;
  flowAt = vec3(arc + uTime * 5.0, rho - uMendArc.z, w);
  if (abs(rho - uMendArc.z) > uMendArc.w * 2.4 || abs(w) > 80.0) return 0.0;
  float along = smoothstep(uMendSpan.x - 0.2, uMendSpan.x + 0.04, theta) * smoothstep(uMendSpan.y + 0.2, uMendSpan.y - 0.04, theta);
  float swell = 0.75 + 0.6 * textureLod(uCloudNoise, vec3(arc / 260.0, 0.3, 0.7), 0.0).a;
  vec2 tube = vec2((rho - uMendArc.z) / (uMendArc.w * 1.4), w / 40.0) / swell;
  return exp(-dot(tube, tube) * 1.6) * along;
}

/** 依流向移动的噪声塑形，fine 时再以细碎噪声侵蚀边缘。 */
float erodeFlow(float shape, vec3 at, bool fine) {
  float d = sat(remap(textureLod(uCloudNoise, at, 0.0).r, 1.0 - shape, 1.0, 0.0, 1.0)) * shape;
  if (fine && d > 0.0) {
    vec3 w = textureLod(uCloudNoise, at * 2.7, 0.0).rgb;
    d = sat(remap(d, (1.0 - (w.g * 0.6 + w.b * 0.4)) * 0.42, 1.0, 0.0, 1.0));
  }
  return d;
}

/** 云瀑与补玦之云：轮廓不随时辰变化，浓淡由 uCloudFalls 调节。 */
float flowingCloud(vec3 p, bool fine) {
  if (uCloudFalls.x + uCloudFalls.y < 0.01) return 0.0;
  vec3 fallAt;
  vec3 mendAt;
  float fall = uCloudFalls.x > 0.0 ? fallShape(p, fallAt) : 0.0;
  float mend = uCloudFalls.y > 0.0 ? mendShape(p, mendAt) : 0.0;
  if (max(fall, mend) < 0.02) return 0.0;
  return fall > mend
    ? erodeFlow(fall, fallAt / vec3(60.0, 150.0, 60.0), fine) * uCloudFalls.x
    : erodeFlow(mend, mendAt / vec3(110.0, 50.0, 50.0), fine) * uCloudFalls.y * MEND_DENSITY;
}
float cloudDensity(vec3 p, float rock, bool fine) {
  float flowing = flowingCloud(p, fine) * smoothstep(-4.0, 3.0, rock);
  vec3 drift = wind();
  vec4 broad = textureLod(uCloudNoise, vec3(p.x - drift.x, 480.0, p.z - drift.z).xzy / 1560.0, 0.0);
  float coverage = coverageAt(p, rock, broad);
  if (coverage < 0.02) return flowing;
  float shape = textureLod(uCloudNoise, (p - drift * 1.4) / vec3(290.0, 190.0, 290.0), 0.0).r;
  float d = sat(remap(shape, 1.0 - coverage, 1.0, 0.0, 1.0)) * coverage;
  if (fine && d > 0.0) {
    vec3 w = textureLod(uCloudNoise, (p - drift * 2.2) / 74.0, 0.0).rgb;
    d = sat(remap(d, (1.0 - (w.g * 0.6 + w.b * 0.4)) * 0.48, 1.0, 0.0, 1.0));
  }
  return max(d * smoothstep(-4.0, 3.0, rock), flowing);
}

/**
 * 鲲身破云：云被躯干与翼鳍推向四周，压成浪脊；尾后云沟渐合，翼梢卷出两道涡流。
 * 返回 p 处云团原来的位置，crest 为浪脊处云的增浓倍数，身形之内为零。
 */
vec3 cleave(vec3 p, out float crest) {
  crest = 1.0;
  if (distance(p, uSpine[SPINE_NODES / 2].xyz) > WAKE_REACH) return p;
  float best = 1e9;
  float lag = 0.0;
  vec3 axis = p;
  vec3 course = vec3(0.0, 0.0, 1.0);
  for (int i = 0; i < SPINE_NODES - 2; i += 2) {
    vec3 a = uSpine[i].xyz;
    vec3 d = uSpine[i + 2].xyz - a;
    float h = sat(dot(p - a, d) / dot(d, d));
    float r = distance(p, a + d * h);
    if (r < best) {
      best = r;
      lag = float(i) + 2.0 * h;
      axis = a + d * h;
      course = d;
    }
  }
  vec3 side = normalize(cross(course, vec3(0.0, 1.0, 0.0)));
  vec3 away = p - axis;
  vec2 q = vec2(dot(away, side), away.y);
  vec3 along = away - side * q.x - vec3(0.0, q.y, 0.0);

  // 翼梢涡流：云絮绕着两条尾迹翻卷
  float curl = smoothstep(5.0, 9.0, lag) * smoothstep(20.0, 13.0, lag);
  vec2 core = vec2(abs(q.x) - 74.0, q.y + 6.0);
  float turn = 3.4 * curl * exp(-dot(core, core) / 1100.0);
  core = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * core;
  q = vec2((core.x + 74.0) * (q.x < 0.0 ? -1.0 : 1.0), core.y - 6.0);

  // 管状推挤：r² − R² 保持云量不变，身形所占之处即空
  float radius = 30.0 * smoothstep(1.4, 4.6, lag) * smoothstep(20.5, 11.0, lag);
  float wide = 1.0 + 1.1 * smoothstep(3.4, 5.0, lag) * smoothstep(9.0, 6.0, lag);
  vec2 k = q / vec2(wide, 1.0);
  float r = length(k) + 1e-3;
  float inner = sqrt(max(r * r - radius * radius, 0.0));
  crest = smoothstep(radius * 0.98, radius * 1.12 + 0.1, r) * (1.0 + 1.0 * exp(-sq((r - radius * 1.2) / (4.0 + radius * 0.3))) * step(1.0, radius));
  q = k * (inner / r) * vec2(wide, 1.0);
  return axis + along + side * q.x + vec3(0.0, q.y, 0.0);
}

/** 瀑布落点腾起的水雾。 */
float sprayDensity(vec3 p) {
  float sum = 0.0;
  for (int i = 0; i < 8; i++) {
    vec3 d = p - uSprays[i].xyz;
    d.y = d.y > 0.0 ? d.y * 0.5 : d.y * 2.0;
    float r2 = dot(d, d) / sq(uSprays[i].w);
    if (r2 < 4.0) sum += exp(-r2 * 2.2);
  }
  if (sum < 0.01) return 0.0;
  float puff = textureLod(uCloudNoise, (p - vec3(0.0, uTime * 2.6, 0.0)) / 34.0, 0.0).r;
  return sum * smoothstep(0.25, 0.8, puff + sum * 0.2);
}

/** 朝太阳的光学厚度。 */
float sunDepth(vec3 p) {
  float depth = 0.0;
  float reach = 7.0;
  vec3 q = p;
  for (int i = 0; i < LIGHT_STEPS; i++) {
    q += uSunDir * reach;
    depth += cloudDensity(q, 40.0, false) * reach;
    reach *= 1.75;
  }
  return depth * uCloudSigma;
}

void main() {
  vec3 ray = viewRay(vUv);
  vec3 dir = normalize(uViewRotation * ray);
  float scene = sceneDistance(vUv, ray);
  vec2 span = regionSpan(uEye, dir);
  float end = min(span.y, scene);
  outLight = vec4(0.0, 0.0, 0.0, 1.0);
  outDepth = vec4(scene, scene, 0.0, 1.0);
  if (end <= span.x) return;

  float c = dot(dir, uSunDir);
  float forward = mix(henyeyGreenstein(c, 0.76), henyeyGreenstein(c, -0.15), 0.4);
  float diffuse = mix(henyeyGreenstein(c, 0.35), 1.0 / (4.0 * PI), 0.5);
  float mistPhase = mix(henyeyGreenstein(c, 0.62), 1.0 / (4.0 * PI), 0.45);

  vec3 radiance = vec3(0.0);
  float through = 1.0;
  float depthSum = 0.0;
  float depthWeight = 0.0;
  float length0 = end - span.x;
  float phase = dither(gl_FragCoord.xy, uFrame);

  for (int i = 0; i < VOLUME_STEPS; i++) {
    float s = (float(i) + phase) / float(VOLUME_STEPS);
    float t = span.x + length0 * pow(s, 1.3);
    float dt = length0 * 1.3 * pow(max(s, 0.002), 0.3) / float(VOLUME_STEPS);
    vec3 p = uEye + dir * t;
    VolumeInfo info = worldInfo(p);
    float crest;
    vec3 origin = cleave(p, crest);
    float cloud = crest > 0.0 ? sat(cloudDensity(origin, info.rock, true) * crest) * smoothstep(2.0, 60.0, t) : 0.0;
    float mist = uMist * exp(-p.y / uMistHeight) + sprayDensity(p) * 0.05;
    float sigmaCloud = cloud * uCloudSigma;
    float sigma = sigmaCloud + mist;
    if (sigma < 1e-6) continue;

    float lit = hardShadow(p) * cloudShade(p);
    vec3 local = uLanternColor * info.warm + uJadeColor * info.jade;
    vec3 ambient = mix(uAmbientLow, uAmbientHigh, sat(p.y / 160.0)) * mix(0.28, 1.0, info.sky) + local * 0.35;
    vec3 source = mist * (uSunColor * lit * mistPhase + ambient * 0.8);
    if (sigmaCloud > 0.0) {
      float od = sunDepth(p);
      float powder = 1.0 - 0.55 * exp(-cloud * 6.0);
      float beam = exp(-od) * forward + 0.5 * exp(-od * 0.32) * diffuse + 0.28 * exp(-od * 0.09) * diffuse;
      source += sigmaCloud * (uSunColor * mix(0.1, 1.0, lit) * beam * 3.0 * powder + ambient);
    }
    float stepThrough = exp(-sigma * dt);
    vec3 gain = through * source / sigma * (1.0 - stepThrough);
    radiance += gain;
    float w = through * (1.0 - exp(-sigmaCloud * dt));
    depthSum += t * w;
    depthWeight += w;
    through *= stepThrough;
    if (through < 0.012) {
      through = 0.0;
      break;
    }
  }
  outLight = vec4(radiance, through);
  outDepth = vec4(depthWeight > 0.02 ? depthSum / depthWeight : scene, min(scene, 4000.0), 0.0, 1.0);
}
