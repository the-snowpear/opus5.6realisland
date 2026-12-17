/**
 * 人工修凿：建筑场地（台面）与可行走路面。
 * rough 阶段在地质细节之前塑形，使切口长出天然岩壁；finish 阶段只修平台面本身。
 */
import { clamp, lerp, smax, smin } from '../lib/math.mjs';
import { createSegment } from './solids.mjs';

const boxDistance = (u, w, hx, hz, y, lo, hi) => Math.max(Math.abs(u) - hx, Math.abs(w) - hz, lo - y, y - hi);

export function createPad(pad) {
  const c = Math.cos(pad.yaw);
  const s = Math.sin(pad.yaw);
  const reach = Math.hypot(pad.hx, pad.hz) + 20;
  const local = (x, z) => {
    const dx = x - pad.x;
    const dz = z - pad.z;
    return [dx * c - dz * s, dx * s + dz * c];
  };
  return {
    bounds: [pad.x - reach, pad.z - reach, pad.x + reach, pad.z + reach],
    rough(d, x, y, z, col) {
      const [u, w] = local(x, z);
      const depth = pad.y - y;
      const taper = clamp(depth * 0.22, 0, pad.hx * 0.5) - 1.5;
      const foundation = boxDistance(u, w, pad.hx - taper, pad.hz - taper, y, pad.y - pad.depth, pad.y);
      // 切口向外倾斜，并随岩块错落，避免方形凿痕
      const flare = 4 + Math.max(0, -depth) * 0.26 + col.large.hash * 5;
      const clearing = boxDistance(u, w, pad.hx + flare, pad.hz + flare, y, pad.y + 1, pad.y + pad.clear) * 0.95;
      return smax(smin(d, foundation, 4), -clearing, 4);
    },
    finish(d, x, y, z) {
      const [u, w] = local(x, z);
      const slab = boxDistance(u, w, pad.hx, pad.hz, y, pad.y - 4, pad.y);
      const clearing = boxDistance(u, w, pad.hx + 1, pad.hz + 1, y, pad.y, pad.y + pad.clear);
      return smax(smin(d, slab, 1), -clearing, 0.5);
    },
  };
}

/** 路面沿 a→b 起伏的高度，供雕刻与石阶建模共用。 */
export const deckHeight = ({ a, b, rise = 0 }, s) => lerp(a[1], b[1], s) + rise * (1 - (2 * s - 1) ** 2);

export function createDeck(spec) {
  const segment = createSegment(spec.a, spec.b);
  return {
    bounds: segment.bounds(spec.deck + 14),
    rough: (d) => d,
    finish(d, x, y, z) {
      const raw = segment.along(x, z);
      const cap = (Math.abs(raw - 0.5) - 0.5) * segment.length;
      if (cap > 8) return d;
      const top = deckHeight(spec, clamp(raw, 0, 1));
      const side = segment.lateral(x, z) - spec.deck;
      const slab = Math.max(side, cap - 1, (y - top) * 0.85, top - 5 - y);
      const clearing = Math.max(side - 1.5, cap, (top - y) * 0.85, y - top - 18);
      return smax(smin(d, slab, 1.5), -clearing, 0.6);
    },
  };
}
