/**
 * 形体库：石柱、石桥、石脊、海蚀门、悬山、碎片与天玦石环。
 * 每个形体提供 { blend 融合半径, bounds 水平包围盒, distance(x, y, z, col) }，
 * 其中 col 为当前竖直列的节理信息（见 sculpture.mjs）。
 */
import { clamp, createRng, lerp, saturate, smax, smoothstep } from '../lib/math.mjs';
import { noise3 } from '../lib/noise.mjs';
import { RING, ringToWorld } from '../world/layout.mjs';
import { JOINT_ANGLE } from './geology.mjs';

const FAR = 1e3;
const PLANES = 6;
const SEABED = -34;

const reachAround = (x, z, r) => [x - r, z - r, x + r, z + r];

// ───────────────────────── 石柱 ─────────────────────────

const PILLAR_STYLES = {
  tower: { taper: 0.1, waist: 0.07, cap: 0.02, foot: 0.22, drop: 0.2, aspect: 0.25 },
  needle: { taper: 0.2, waist: 0.18, cap: 0.14, foot: 0.4, drop: 0.12, aspect: 0.2 },
  cap: { taper: 0.04, waist: 0.26, cap: 0.18, foot: 0.22, drop: 0.07, aspect: 0.3 },
  wall: { taper: 0.1, waist: 0.1, cap: 0.05, foot: 0.2, drop: 0.2, aspect: 0.95 },
  massif: { taper: 0.04, waist: 0, cap: 0, foot: 0.14, drop: 0.1, aspect: 0.1 },
};

/** 不规则六棱截面，棱面大致沿节理方向。 */
function createPrism(radius, aspect, seed) {
  const rng = createRng(seed * 7919 + 13);
  const nx = new Float64Array(PLANES);
  const nz = new Float64Array(PLANES);
  const r = new Float64Array(PLANES);
  const start = JOINT_ANGLE + (rng() < 0.5 ? 0 : Math.PI / 2);
  for (let k = 0; k < PLANES; k++) {
    const angle = start + (k / PLANES) * Math.PI * 2 + rng.range(-0.24, 0.24);
    nx[k] = Math.cos(angle);
    nz[k] = Math.sin(angle);
    const along = Math.cos(angle - start);
    r[k] = radius * rng.range(0.8, 1.06) * (1 + aspect * along * along);
  }
  return { nx, nz, r, rng };
}

export function createPillar(spec) {
  const style = PILLAR_STYLES[spec.style];
  const prism = createPrism(spec.r, style.aspect, spec.seed);
  const { rng } = prism;
  const base = spec.base ?? SEABED;
  const height = spec.top - base;
  const floating = spec.base !== undefined;
  const steady = spec.style === 'massif';
  const ledgeY = new Float64Array(PLANES);
  const ledgeDepth = new Float64Array(PLANES);
  for (let k = 0; k < PLANES; k++) {
    ledgeY[k] = base + height * rng.range(0.45, 0.9);
    ledgeDepth[k] = steady ? 0 : spec.r * rng.range(-0.1, 0.28);
  }
  const leanAngle = rng() * Math.PI * 2;
  const lean = steady ? 0 : rng() * Math.min(12, height * 0.045);
  const leanX = Math.cos(leanAngle) * lean;
  const leanZ = Math.sin(leanAngle) * lean;
  const phase = rng() * 6;
  const sway = steady ? 0 : Math.min(3, spec.r * 0.1);
  const drop = style.drop * height;
  const slim = spec.r < 17;

  return {
    blend: 3.5,
    bounds: reachAround(spec.x, spec.z, spec.r * (1.5 + style.aspect) + lean + sway),
    distance(x, y, z, col) {
      const t = clamp((y - base) / height, 0, 1.05);
      // 顶面回到设计位置，保证建筑场地居中；中段自然倾斜摇摆
      const bend = (1 - t) * t * 4;
      const dx = x - spec.x - leanX * bend - Math.sin(t * 5 + phase) * sway * bend;
      const dz = z - spec.z - leanZ * bend - Math.cos(t * 4 + phase) * sway * bend;
      const belly = 4 * t * (1 - t);
      const scale =
        1 - style.taper * t - style.waist * belly * belly +
        style.cap * smoothstep(0.7, 0.96, t) + style.foot * (1 - smoothstep(0, 0.2, t));
      let d = -FAR;
      for (let k = 0; k < PLANES; k++) {
        const r = prism.r[k] * scale - ledgeDepth[k] * smoothstep(ledgeY[k] - 1.5, ledgeY[k] + 1.5, y);
        d = smax(d, prism.nx[k] * dx + prism.nz[k] * dz - r, 1.6);
      }
      const block = slim ? col.small : col.large;
      const rim = smoothstep(0.3, 0.95, Math.hypot(dx, dz) / spec.r);
      const shoulder = rim * block.hash * block.hash * drop;
      d = smax(d, y - (spec.top - shoulder + col.topNoise * Math.min(3, spec.r * 0.12)), 2.2);
      return floating ? smax(d, base - y, 3) : d;
    },
  };
}

// ───────────────────────── 石桥与石脊 ─────────────────────────

/** 两端点之间的条形坐标：along 沿程 [0,1]，lateral 横向距离。 */
export function createSegment(a, b) {
  const dx = b[0] - a[0];
  const dz = b[2] - a[2];
  const length = Math.hypot(dx, dz);
  const tx = dx / length;
  const tz = dz / length;
  return {
    length,
    along: (x, z) => ((x - a[0]) * tx + (z - a[2]) * tz) / length,
    lateral: (x, z) => Math.abs((x - a[0]) * tz - (z - a[2]) * tx),
    bounds: (pad) => [
      Math.min(a[0], b[0]) - pad, Math.min(a[2], b[2]) - pad,
      Math.max(a[0], b[0]) + pad, Math.max(a[2], b[2]) + pad,
    ],
  };
}

export function createArch({ a, b, rise, width, thick }) {
  const segment = createSegment(a, b);
  return {
    blend: 9,
    bounds: segment.bounds(width[1] + 8),
    distance(x, y, z, col) {
      const raw = segment.along(x, z);
      const s = clamp(raw, 0, 1);
      const end = (2 * s - 1) ** 2;
      const top = lerp(a[1], b[1], s) + rise * (1 - end);
      // 桥底按岩块错落崩落，桥面保持平顺
      const under = top - lerp(thick[0], thick[1], end * end) - (col.small.hash - 0.3) * 4;
      const d = smax(y - top, under - y, 3);
      const side = segment.lateral(x, z) - lerp(width[0], width[1], end);
      const cap = (Math.abs(raw - 0.5) - 0.5) * segment.length - 6;
      return smax(smax(d, side, 3), cap, 4);
    },
  };
}

export function createRidge({ a, b, width }) {
  const segment = createSegment(a, b);
  return {
    blend: 5,
    bounds: segment.bounds(width + 34),
    distance(x, y, z) {
      const raw = segment.along(x, z);
      const top = lerp(a[1], b[1], clamp(raw, 0, 1));
      const flare = width + Math.max(0, top - y) * 0.2;
      const cap = (Math.abs(raw - 0.5) - 0.5) * segment.length - 4;
      return smax(smax(segment.lateral(x, z) - flare, (y - top) * 0.85, 3), cap, 4);
    },
  };
}

// ───────────────────────── 海蚀门 ─────────────────────────

export function createSeaGate({ center, yaw, halfWidth, height, depth, openHalfWidth, openHeight }) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const spring = openHeight - openHalfWidth;
  return {
    blend: 6,
    bounds: reachAround(center[0], center[2], halfWidth * 1.35),
    distance(x, y, z, col) {
      const rx = x - center[0];
      const rz = z - center[2];
      const u = rx * c - rz * s;
      const w = rx * s + rz * c;
      const shoulder = (u / halfWidth) ** 2 * 26 + (u > 0 ? u * 0.3 : 0);
      const top = height - shoulder - col.large.hash * 14;
      const body = smax(Math.abs(u) - halfWidth * (1.06 - (0.16 * y) / height), (y - top) * 0.8, 5);
      const stepped = y + (col.small.hash - 0.5) * 8;
      const opening = Math.hypot(u * (1 + 0.0016 * y), Math.max(stepped - spring, 0)) - openHalfWidth;
      const slab = Math.abs(w) - depth * (1.1 - (0.35 * y) / height) - (col.large.hash - 0.5) * 7;
      return smax(smax(body, -opening, 4), slab, 5);
    },
  };
}

// ───────────────────────── 悬山与碎片 ─────────────────────────

export function createFloater(spec) {
  const prism = createPrism(spec.r, 0.15, spec.seed);
  return {
    spec,
    blend: 3,
    bounds: reachAround(spec.x, spec.z, spec.r * 1.4),
    distance(x, y, z, col) {
      const dx = x - spec.x;
      const dz = z - spec.z;
      const radial = Math.hypot(dx, dz) / spec.r;
      const below = saturate((spec.y - y) / spec.depth);
      const scale = 1.02 - 0.42 * below * below - 0.1 * smoothstep(0, 0.08, below);
      let d = -FAR;
      for (let k = 0; k < PLANES; k++) {
        d = smax(d, prism.nx[k] * dx + prism.nz[k] * dz - prism.r[k] * scale, 2);
      }
      const block = spec.r < 24 ? col.small : col.large;
      const rim = smoothstep(0.55, 1, radial);
      const top = spec.y - rim * block.hash * 14 + col.topNoise * 1.5;
      // 山根是一片倒悬的石林：中央垂得最深，逐块长短不一
      const envelope = Math.pow(saturate(1 - Math.pow(radial, 2.2)), 1.15);
      const hang = 0.3 + 0.5 * block.hash + 0.4 * col.small.hash * col.small.hash;
      const bottom = spec.y - spec.r * 0.14 - spec.depth * envelope * hang;
      return smax(smax(d, y - top, 2.2), (bottom - y) * 0.5, 3);
    },
  };
}

/** 悬山台面上生长的石柱，延续「石柱峰林被整块拔起」的意象。 */
export function createSpires(floater) {
  return (floater.spires ?? []).map(([deg, reach, r, height], i) => {
    const angle = (deg * Math.PI) / 180;
    return createPillar({
      x: floater.x + Math.cos(angle) * floater.r * reach,
      z: floater.z + Math.sin(angle) * floater.r * reach,
      r,
      base: floater.y - 14,
      top: floater.y + height,
      style: i % 2 ? 'needle' : 'tower',
      seed: floater.seed * 100 + i,
    });
  });
}

const SHARD_PLANES = 11;

export function createShard({ deg, dr, dw, size, seed, lift }) {
  const rng = createRng(seed * 31 + 5);
  const angle = (deg * Math.PI) / 180;
  const radius = (RING.outer + RING.inner) / 2 + 12 + dr;
  const [x0, y0, z0] = ringToWorld(Math.cos(angle) * radius, Math.sin(angle) * radius + lift, dw);
  const planes = Array.from({ length: SHARD_PLANES }, (_, k) => {
    // 黄金螺旋取向的切割面，得到不规则多面体碎岩
    const y = 1 - (2 * (k + 0.5)) / SHARD_PLANES;
    const ring = Math.sqrt(1 - y * y);
    const phi = k * 2.39996 + rng() * 0.6;
    const n = [
      Math.cos(phi) * ring + rng.range(-0.2, 0.2),
      y + rng.range(-0.2, 0.2),
      Math.sin(phi) * ring + rng.range(-0.2, 0.2),
    ];
    const inv = 1 / Math.hypot(...n);
    return [n[0] * inv, n[1] * inv, n[2] * inv, size * rng.range(0.68, 1.05) * (y < 0 ? 1.1 : 0.88)];
  });
  return {
    blend: 1,
    bounds: reachAround(x0, z0, size * 1.6),
    center: [x0, y0, z0],
    size,
    distance(x, y, z, col) {
      const dx = x - x0;
      const dy = y - y0 + (col.small.hash - 0.5) * size * 0.2;
      const dz = z - z0;
      let d = -FAR;
      for (const p of planes) d = smax(d, p[0] * dx + p[1] * dy + p[2] * dz - p[3], 1.4);
      return d;
    },
  };
}

// ───────────────────────── 天玦 ─────────────────────────

export function createRing() {
  const [cx, cy, cz] = RING.center;
  const c = Math.cos(RING.yaw);
  const s = Math.sin(RING.yaw);
  const [ox, oy] = RING.innerOffset;
  const [g0, g1] = RING.gap;
  const n0 = [-Math.sin(g0), Math.cos(g0)];
  const n1 = [-Math.sin(g1), Math.cos(g1)];
  const state = { solid: FAR, gap: -FAR };

  /** solid：未断裂前的环体距离；gap：到断口平面的距离，断口内为正。 */
  function shape(x, y, z, col) {
    const rx = x - cx;
    const rz = z - cz;
    const u = rx * c - rz * s;
    const w = rx * s + rz * c;
    const v = y - cy + (col.large.hash - 0.5) * 13 + (col.small.hash - 0.5) * 6;
    const rough = noise3(x * 0.013 + 3, y * 0.013, z * 0.013) * 12;
    const outer = Math.hypot(u, v) - RING.outer - rough;
    const inner = RING.inner - Math.hypot(u - ox, v - oy) + rough * 0.6;
    const half = lerp(RING.depth[0], RING.depth[1], smoothstep(-150, 190, v));
    const uneven = 1 + noise3(x * 0.02, y * 0.016, z * 0.02) * 0.4;
    const jag = noise3(x * 0.07, y * 0.07, z * 0.07) * 7 + noise3(x * 0.21, y * 0.21, z * 0.21) * 2;
    state.solid = smax(smax(outer, inner, 7), Math.abs(w) - half * uneven, 9);
    state.gap = Math.min(n0[0] * u + n0[1] * v, -(n1[0] * u + n1[1] * v)) + jag;
    return state;
  }

  return {
    blend: 9,
    bounds: reachAround(cx, cz, RING.outer + 24),
    shape,
    distance(x, y, z, col) {
      const { solid, gap } = shape(x, y, z, col);
      const worn = solid + 6 * smoothstep(-46, 0, gap);
      return smax(worn, gap, 1.2);
    },
  };
}
