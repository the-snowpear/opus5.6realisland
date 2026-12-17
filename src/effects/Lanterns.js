import { CatmullRomCurve3, DataTexture, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, MathUtils, PlaneGeometry, RGBAFormat, Vector3 } from 'three';
import { LANTERNS } from '../config/lanterns.js';
import { RING_GAP, RING_HOLE, ringToWorld } from '../config/ring.js';
import { TIMES } from '../config/times.js';
import { skyDirection } from '../render/Atmosphere.js';
import fragmentShader from '../shaders/lantern.frag.glsl?raw';
import vertexShader from '../shaders/lantern.vert.glsl?raw';
import { TimedEffect } from './material.js';

const SAMPLES = 64;           // 每盏航迹的取样数（等时间间隔）
const STEPS = 40;             // 样条每段的细分数
const CLEARANCE = 10;         // 与岩体、建筑保持的距离（米）
const ARC_POINTS = 7;         // 灯链沿缺口的控制点数
const UP = new Vector3(0, 1, 0);

/** 自 0 起按 share 加权抽取放灯处。 */
function pickSite(sites, r) {
  for (const site of sites) if ((r -= site.share) <= 0) return site;
  return sites.at(-1);
}

/** 远去的两段：自 last 飞向月亮，越飞越散。 */
function departure(last, moon, spread) {
  return [
    last.clone().addScaledVector(moon, 600).addScaledVector(UP, 120).addScaledVector(spread, 0.4),
    last.clone().addScaledVector(moon, 1500).addScaledVector(UP, 380).add(spread),
  ];
}

/**
 * 穿环：自放灯处缓缓升起，低处的灯汇向环心、穿过后飘向月亮，高处的灯径直飞向月亮。
 * 速度随航程（弧长占比）由慢渐快。
 */
function streamFlight({ sites, gateRadius, speed: [slow, fast] }, moon, obstacles) {
  const { center, normal } = RING_HOLE;
  const across = new Vector3().crossVectors(UP, normal).normalize();
  const site = pickSite(sites, Math.random());
  const launch = new Vector3(...site.at).add(new Vector3((Math.random() * 2 - 1) * site.spread[0], 0, (Math.random() * 2 - 1) * site.spread[1]));
  const radius = gateRadius * Math.sqrt(Math.random());
  const angle = Math.random() * Math.PI * 2;
  const [u, v] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
  const front = MathUtils.clamp(launch.clone().sub(center).dot(normal) * 0.45, 60, 200);
  const rise = launch.clone().addScaledVector(UP, 30 + Math.random() * 30);
  const beyond = center.clone().addScaledVector(across, u * 0.85).addScaledVector(UP, v * 0.85 + 10).addScaledVector(normal, -70);
  const controls = launch.y > center.y - 30
    ? [launch, rise, rise.clone().addScaledVector(moon, 300).addScaledVector(UP, 160)]
    : [launch, rise, center.clone().addScaledVector(across, u).addScaledVector(UP, v).addScaledVector(normal, front), beyond];
  const spread = across.multiplyScalar(u * 2.2).addScaledVector(UP, v * 1.4 + Math.random() * 160);
  controls.push(...departure(controls.at(-1), moon, spread));
  controls.slice(1).forEach((point) => obstacles.resolve(point, CLEARANCE));
  return { controls, pace: (progress) => slow + (fast - slow) * progress * progress };
}

/**
 * 补玦：断口的玉髓点亮天灯，灯随灵气沿缺口缓缓飘过，连成环上缺失的一段弧，到另一端后飞向月亮。
 * 速度按控制点给定：沿缺口时为 drift，远去时依次为 depart。
 */
function garlandFlight({ band, drift, depart }, moon, obstacles) {
  const [ax, ay, radius] = RING_GAP.arc;
  const [from, to] = RING_GAP.span;
  const offset = (Math.random() + Math.random() - 1) * band[0];
  const depth = (Math.random() * 2 - 1) * band[1];
  const phase = Math.random() * Math.PI * 2;
  const controls = Array.from({ length: ARC_POINTS }, (_, k) => {
    const angle = MathUtils.lerp(from + 0.06, to - 0.06, k / (ARC_POINTS - 1));
    const r = radius + offset + Math.sin(phase + k * 1.3) * 1.5;
    return ringToWorld(ax + Math.cos(angle) * r, ay + Math.sin(angle) * r, depth + Math.cos(phase + k * 0.9) * 2, new Vector3());
  });
  const spread = new Vector3((Math.random() * 2 - 1) * 260, Math.random() * 200, (Math.random() * 2 - 1) * 260);
  controls.push(...departure(controls.at(-1), moon, spread));
  controls.forEach((point) => obstacles.resolve(point, CLEARANCE));
  const paces = [...controls.slice(0, ARC_POINTS).map(() => drift), ...depart];
  return { controls, pace: (_, index) => MathUtils.lerp(paces[Math.floor(index)], paces[Math.ceil(index)], index % 1) };
}

/**
 * 沿样条按 pace(弧长占比, 控制点序号) 积分时间，再以等时间间隔取样写入 out；返回全程秒数。
 * 细分点在每段样条上均匀分布，序号的小数部分即段内位置。
 */
function chart(curve, pace, out, offset) {
  const fine = curve.getPoints((curve.points.length - 1) * STEPS);
  const lengths = [0];
  for (let k = 1; k < fine.length; k++) lengths.push(lengths[k - 1] + fine[k].distanceTo(fine[k - 1]));
  const total = lengths.at(-1);
  const times = [0];
  for (let k = 1; k < fine.length; k++) times.push(times[k - 1] + (lengths[k] - lengths[k - 1]) / pace(lengths[k] / total, k / STEPS));
  const duration = times.at(-1);
  let k = 0;
  for (let j = 0; j < SAMPLES; j++) {
    const t = (j / (SAMPLES - 1)) * duration;
    while (k < times.length - 2 && times[k + 1] < t) k++;
    const f = (t - times[k]) / Math.max(times[k + 1] - times[k], 1e-6);
    const point = fine[k].clone().lerp(fine[k + 1], Math.min(1, f));
    out.set([point.x, point.y, point.z, total], offset + j * 4);
  }
  return duration;
}

/**
 * 天灯：每盏的航迹在载入时以样条算好，绕开山体与建筑，按时间等距取样存入浮点纹理，着色器依时钟查表。
 * 大多数自港湾与台地升起、穿环飞向月亮；另有一串在缺口的断面上点亮，沿缺口飘过，补全玉环。
 */
export class Lanterns extends TimedEffect {
  constructor(obstacles) {
    const { count, garland, size } = LANTERNS;
    const total = count + garland.count;
    const moon = skyDirection(TIMES.night.disk, new Vector3());
    const data = new Float32Array(SAMPLES * total * 4);
    const traits = new Float32Array(total * 3);
    for (let i = 0; i < total; i++) {
      const { controls, pace } = i < count ? streamFlight(LANTERNS, moon, obstacles) : garlandFlight(garland, moon, obstacles);
      const curve = new CatmullRomCurve3(controls, false, 'centripetal');
      traits.set([i, Math.random(), chart(curve, pace, data, i * SAMPLES * 4)], i * 3);
    }

    const paths = new DataTexture(data, SAMPLES, total, RGBAFormat, FloatType);
    paths.minFilter = paths.magFilter = LinearFilter;
    paths.needsUpdate = true;
    const geometry = new InstancedBufferGeometry().copy(new PlaneGeometry(1, 1).translate(0, 0.5, 0));
    geometry.instanceCount = total;
    geometry.setAttribute('traits', new InstancedBufferAttribute(traits, 3));
    super(geometry, { vertexShader, fragmentShader, uniforms: { uPaths: { value: paths } }, defines: { SAMPLES, SIZE: size.toFixed(2) } });
  }
}
