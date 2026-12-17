/** 可无缝平铺的二维噪声：u、v ∈ [0, 1)，freq 为整数周期。 */
import { hash3 } from './noise.mjs';

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const wrap = (i, n) => ((i % n) + n) % n;

export function tileNoise(u, v, freqU, freqV = freqU, seed = 0) {
  const x = u * freqU;
  const y = v * freqV;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const corner = (i, j) => {
    const angle = hash3(wrap(x0 + i, freqU), wrap(y0 + j, freqV), seed) * Math.PI * 2;
    return Math.cos(angle) * (fx - i) + Math.sin(angle) * (fy - j);
  };
  const s = fade(fx);
  const a = corner(0, 0);
  const b = corner(1, 0);
  const c = corner(0, 1);
  const d = corner(1, 1);
  const top = a + (b - a) * s;
  const bottom = c + (d - c) * s;
  return (top + (bottom - top) * fade(fy)) * 1.5;
}

export function tileFbm(u, v, freqU, freqV = freqU, octaves = 4, seed = 0, gain = 0.5) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * tileNoise(u, v, freqU << o, freqV << o, seed + o * 17);
    norm += amp;
    amp *= gain;
  }
  return sum / norm;
}

export function tileRidged(u, v, freqU, freqV = freqU, octaves = 4, seed = 0, gain = 0.5) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const n = 1 - Math.abs(tileNoise(u, v, freqU << o, freqV << o, seed + o * 31)) * 1.4;
    sum += amp * n * n;
    norm += amp;
    amp *= gain;
  }
  return sum / norm;
}

/** 平铺 Worley：写出最近、次近距离，所在单元的随机值 id、tilt 与单元内偏移 ox、oy。 */
export function tileWorley(u, v, freqU, freqV, seed, out) {
  const x = u * freqU;
  const y = v * freqV;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  let f1 = 9;
  let f2 = 9;
  let id = 0;
  let ox = 0;
  let oy = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = wrap(x0 + i, freqU);
      const cy = wrap(y0 + j, freqV);
      const px = x0 + i + hash3(cx, cy, seed) - x;
      const py = y0 + j + hash3(cx, cy, seed + 1) - y;
      const d = Math.hypot(px, py);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        id = hash3(cx, cy, seed + 2);
        ox = px;
        oy = py;
      } else if (d < f2) f2 = d;
    }
  }
  out.f1 = f1;
  out.f2 = f2;
  out.id = id;
  out.ox = ox;
  out.oy = oy;
  return out;
}

const facetCell = {};

/**
 * 断裂岩片：每个单元是一块有独立高度与倾角的平面，单元之间自然形成错台。
 * freqU、freqV 不等时岩片被压扁，用来表现层状砂岩。
 */
export function tileFacets(u, v, freqU, freqV, seed, tilt = 0.9) {
  const { id, ox, oy } = tileWorley(u, v, freqU, freqV, seed, facetCell);
  const a = ((id * 91.7) % 1) - 0.5;
  const b = ((id * 37.3) % 1) - 0.5;
  return id + (ox * a + oy * b) * tilt;
}

/** 平铺的一维随机台阶剖面，用于层理。 */
export function createTileBeds(rng, count, smoothing = 0.12) {
  const edges = Array.from({ length: count }, () => rng()).sort((a, b) => a - b);
  const values = edges.map(() => rng.range(-1, 1));
  return (t) => {
    const x = t - Math.floor(t);
    let i = edges.findIndex((e) => e > x);
    if (i < 0) i = edges.length;
    const current = values[(i - 1 + count) % count];
    const start = i === 0 ? edges[count - 1] - 1 : edges[i - 1];
    const end = i === count ? edges[0] + 1 : edges[i];
    const local = (x - start) / (end - start);
    const previous = values[(i - 2 + count) % count];
    const blend = Math.min(1, local / smoothing);
    return { value: previous + (current - previous) * blend, seam: Math.min(x - start, end - x), id: (i - 1 + count) % count };
  };
}

/** 把 [0, 1) 环切成 count 段，各段长度按 range 随机；返回升序切点。 */
function randomCuts(rng, count, range) {
  const widths = Array.from({ length: count }, () => rng.range(...range));
  const total = widths.reduce((a, b) => a + b, 0);
  let at = rng();
  return widths.map((w) => (at = (at + w / total) % 1)).sort((a, b) => a - b);
}

/** 环上所在区段：下标、到前后切点的距离。 */
function locate(cuts, t) {
  const x = t - Math.floor(t);
  let i = cuts.findIndex((c) => c > x);
  if (i < 0) i = cuts.length;
  const index = (i - 1 + cuts.length) % cuts.length;
  const start = i === 0 ? cuts.at(-1) - 1 : cuts[i - 1];
  const end = i === cuts.length ? cuts[0] + 1 : cuts[i];
  return { index, before: x - start, after: end - x };
}

/**
 * 平铺的层状岩体：水平岩层被竖向节理切成错落岩块。
 * 返回 (u, v) → { bed, block, lean, edge }：岩层与岩块各自的进退 -1..1、块面倾斜、到最近裂隙的距离。
 */
export function createTileStrata(rng, { beds, joints, bedRange = [0.4, 1.8], jointRange = [0.4, 2] }) {
  const layers = randomCuts(rng, beds, bedRange);
  const rows = layers.map(() => {
    const cuts = randomCuts(rng, Math.round(rng.range(...joints)), jointRange);
    return { depth: rng.range(-1, 1), cuts, blocks: cuts.map(() => ({ depth: rng.range(-1, 1), lean: [rng.range(-1, 1), rng.range(-1, 1)] })) };
  });
  return (u, v) => {
    const layer = locate(layers, v);
    const row = rows[layer.index];
    const joint = locate(row.cuts, u);
    const block = row.blocks[joint.index];
    const lean = block.lean[0] * (joint.before - joint.after) + block.lean[1] * (layer.before - layer.after);
    return { bed: row.depth, block: block.depth, lean, edge: Math.min(layer.before, layer.after), joint: Math.min(joint.before, joint.after) };
  };
}

/**
 * 平铺的草叶场：count 枚细叶依次落笔，后者覆盖前者。
 * 返回 (u, v) → { height, tone }，height 为 0 处是裸露的地面。
 */
export function createTileBlades(rng, size, { count, length, width }) {
  const heights = new Float32Array(size * size);
  const tones = new Float32Array(size * size);
  for (let k = 0; k < count; k++) {
    const [x, y, angle, tone] = [rng() * size, rng() * size, rng() * Math.PI * 2, rng()];
    const reach = rng.range(...length) * size;
    const bend = rng.range(-0.9, 0.9);
    const layer = 0.35 + (0.65 * k) / count;
    for (let i = 0; i < reach; i++) {
      const t = i / reach;
      const a = angle + bend * t;
      const half = width * size * (1 - t) ** 0.7 * 0.5 + 0.4;
      const [px, py] = [x + Math.cos(a) * i, y + Math.sin(a) * i];
      for (let w = -half; w <= half; w += 0.8) {
        const ix = (((px - Math.sin(a) * w) % size) + size) % size | 0;
        const iy = (((py + Math.cos(a) * w) % size) + size) % size | 0;
        const o = iy * size + ix;
        const h = layer * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, 0.2 + t))) - Math.abs(w / half) * 0.08;
        if (h < heights[o]) continue;
        heights[o] = h;
        tones[o] = tone * (0.6 + 0.4 * t);
      }
    }
  }
  return (u, v) => {
    const o = Math.min(size - 1, (v * size) | 0) * size + Math.min(size - 1, (u * size) | 0);
    return { height: heights[o], tone: tones[o] };
  };
}