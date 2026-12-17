/** 栈道选线与锁链悬垂：沿岩壁投射出贴崖的路线，再平滑为可行走的折线。 */
import { clamp, lerp } from '../lib/math.mjs';
import { RING, ringToWorld } from './layout.mjs';

const RAD = Math.PI / 180;
const CLEARANCE = 1.5;
const MAX_INNER = 5;
const OPENING = 4;

/** 环绕石柱：角度自 from 到 to（度，0 朝东、90 朝南），高度随程线性变化。 */
export const aroundPillar = ({ x, z, reach = 70, from, to, y: [y0, y1] }) => (t) => {
  const a = lerp(from, to, t) * RAD;
  const out = [Math.cos(a), 0, Math.sin(a)];
  return { origin: [x + out[0] * reach, lerp(y0, y1, t), z + out[2] * reach], outward: out, depth: reach };
};

/** 横跨石环正面（face = 1）或背面（-1）的斜径：a → b 为环面坐标 [u, v]。 */
export const acrossRing = ({ a, b, face = 1, reach = 90 }) => {
  const outward = [Math.sin(RING.yaw) * face, 0, Math.cos(RING.yaw) * face];
  return (t) => ({ origin: ringToWorld(lerp(a[0], b[0], t), lerp(a[1], b[1], t), reach * face), outward });
};

/** 沿直线崖面：a → b 为崖外的平行线，outward 为外法线。 */
export const alongCliff = ({ a, b, outward }) => {
  const l = Math.hypot(...outward);
  const n = [outward[0] / l, 0, outward[1] / l];
  return (t) => ({ origin: a.map((c, i) => lerp(c, b[i], t)), outward: n });
};

/**
 * 自 origin 向内到岩壁的距离。给出 depth（origin 到柱心的距离）时，
 * 改从柱心向外走到首个开阔处再回身投射，以免落在前方遮挡的另一根石柱上。
 */
function probe(surface, { origin, outward, depth = 0 }) {
  const inward = outward.map((c) => -c);
  const along = (t) => origin.map((c, a) => c + inward[a] * t);
  let start = depth;
  while (start > 0) {
    const d = surface.distance(...along(start));
    if (d > OPENING) break;
    start -= Math.max(0.6, d < 0 ? -d * 0.7 : OPENING - d);
  }
  start = Math.max(0, start);
  const distance = surface.cast(along(start), inward, 200);
  return distance === null ? null : start + distance;
}

const average = (values, i, span) => {
  let sum = 0;
  let count = 0;
  for (let k = Math.max(0, i - span); k <= Math.min(values.length - 1, i + span); k++) {
    sum += values[k];
    count++;
  }
  return sum / count;
};
const extreme = (values, i, span) => Math.min(...values.slice(Math.max(0, i - span), i + span + 1));

/**
 * 沿 guide 投射岩壁，得到贴崖路线。
 * 返回 { points 中线, normals 水平外法线, inner 各点到岩壁所需的板宽 }。
 */
export function traceTrail(surface, guide, spacing = 2.4) {
  const coarse = 160;
  const hits = [];
  for (let i = 0; i <= coarse; i++) {
    const station = guide(i / coarse);
    const distance = probe(surface, station);
    if (distance !== null) hits.push({ ...station, distance });
  }
  const distances = hits.map((h) => h.distance);
  const smooth = distances.map((_, i) => average(distances.map((__, k) => extreme(distances, k, 3)), i, 4));
  const path = hits.map(({ origin, outward, distance }, i) => {
    const d = smooth[i] - CLEARANCE;
    return { p: origin.map((c, a) => c - outward[a] * d), gap: distance - d };
  });

  // 按弧长重采样
  const points = [path[0].p];
  const gaps = [path[0].gap];
  let carried = 0;
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    const length = Math.hypot(...b.p.map((c, k) => c - a.p[k]));
    while (carried + length >= spacing * points.length) {
      const t = (spacing * points.length - carried) / length;
      points.push(a.p.map((c, k) => lerp(c, b.p[k], t)));
      gaps.push(lerp(a.gap, b.gap, t));
    }
    carried += length;
  }
  const normals = points.map((_, i) => {
    const a = points[Math.max(0, i - 2)];
    const b = points[Math.min(points.length - 1, i + 2)];
    const [tx, tz] = [b[0] - a[0], b[2] - a[2]];
    const l = Math.hypot(tx, tz) || 1;
    const n = [-tz / l, tx / l];
    const { outward } = hits[Math.round((i / Math.max(1, points.length - 1)) * (hits.length - 1))];
    return n[0] * outward[0] + n[1] * outward[2] < 0 ? [-n[0], -n[1]] : n;
  });
  const inner = gaps.map((_, i) => clamp(Math.max(...gaps.slice(Math.max(0, i - 1), i + 2)) + 0.7, 1.6, MAX_INNER));
  return { points, normals, inner };
}

/** 截取路线的一段。 */
export const sliceTrail = ({ points, normals, inner }, from, to) => ({
  points: points.slice(from, to + 1), normals: normals.slice(from, to + 1), inner: inner.slice(from, to + 1),
});

/** 两点间的悬垂线，sag 为垂度占跨度的比例，按固定节距取点。 */
export function hangChain(a, b, sag, pitch) {
  const span = Math.hypot(...b.map((c, i) => c - a[i]));
  const at = (t) => a.map((c, i) => lerp(c, b[i], t) - (i === 1 ? sag * span * 4 * t * (1 - t) : 0));
  const fine = 400;
  const samples = Array.from({ length: fine + 1 }, (_, i) => at(i / fine));
  const points = [samples[0]];
  let carried = 0;
  for (let i = 1; i <= fine; i++) {
    const length = Math.hypot(...samples[i].map((c, k) => c - samples[i - 1][k]));
    while (carried + length >= pitch * points.length) {
      const t = (pitch * points.length - carried) / length;
      points.push(samples[i - 1].map((c, k) => lerp(c, samples[i][k], t)));
    }
    carried += length;
  }
  return points;
}
