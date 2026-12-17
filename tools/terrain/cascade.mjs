/**
 * 瀑布水帘：每道由一排水束组成，水束以粒子方式下落，与实体的 SDF 碰撞后贴壁滑落、弹跳，
 * 相邻水束连成水帘；未及落地者散作雾气。
 */
import { saturate, smoothstep } from '../lib/math.mjs';

const GRAVITY = 9.81;
const STEP = 0.04;
const ROW_INTERVAL = 0.12;
const LIFETIME = 14;
const TERMINAL = 26;
const CLEARANCE = 0.45;
const STRAND_SPACING = 0.9;
/** 同一泉眼喷出的多层水帘：外层更疏、更快。 */
const SHEETS = [
  { boost: 1, density: 1 },
  { boost: 1.45, density: 0.62 },
];

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const length = (a) => Math.hypot(...a);
const normalize = (a) => {
  const l = length(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** solid.sample(x, y, z) 为到实体的有符号距离；wind 为风速（米每秒），水流渐随风势；floor 为水面高度。 */
export function createCascade(solid, { wind = [0, 0, 0], floor = 0 } = {}) {
  function gradient(p) {
    const e = 0.35;
    const d = (a) => solid.sample(...add(p, a, e)) - solid.sample(...add(p, a, -e));
    return normalize([d([1, 0, 0]), d([0, 1, 0]), d([0, 0, 1])]);
  }

  /** 沿方向行进直到触及岩面。 */
  function findSource(from, toward) {
    let p = from;
    for (let i = 0; i < 400; i++) {
      const d = solid.sample(...p);
      if (d < CLEARANCE) return p;
      p = add(p, toward, Math.max(0.2, d * 0.5));
    }
    throw new Error(`泉眼未触及岩体：${from}`);
  }

  /** 单束水流的轨迹，按固定时间间隔记录。 */
  function traceStrand(source, velocity, outward, lifetime) {
    let p = source;
    let v = velocity;
    let age = 0;
    let nextRow = 0;
    let turbulence = 0;
    let stalled = 0;
    const rows = [];
    let landed = false;
    while (age < lifetime) {
      if (age >= nextRow) {
        rows.push({ p, turbulence });
        nextRow += ROW_INTERVAL;
      }
      const speed = length(add(v, wind, -1));
      v = add(v, [0, -GRAVITY, 0], STEP);
      v = add(v, add(v, wind, -1), -STEP * GRAVITY * speed / (TERMINAL * TERMINAL));
      p = add(p, v, STEP);
      const d = solid.sample(...p);
      turbulence *= 0.965;
      if (d < CLEARANCE) {
        const n = gradient(p);
        p = add(p, n, CLEARANCE - d);
        const into = dot(v, n);
        if (into < 0) {
          turbulence = Math.min(1, turbulence - into * 0.06);
          v = add(v, n, -into * 1.12);
        }
        // 贴壁时受摩擦减速，同时沿坡势继续外流，不在岩阶上停住
        v = add(add(v, v, -0.02), outward, 3 * STEP);
      }
      stalled = length(v) < 2.2 && age > 1 ? stalled + STEP : 0;
      age += STEP;
      if (p[1] < floor + 0.2 || stalled > 0.5) {
        landed = true;
        rows.push({ p, turbulence: 1 });
        break;
      }
    }
    return { rows, landed };
  }

  function buildSheet(fall, sheet, rng, out) {
    const toward = normalize(fall.toward);
    const vertical = Math.abs(toward[1]) > 0.5;
    const outward = vertical ? [0.2, 0, 1] : [-toward[0], 0, -toward[2]];
    const across = normalize(cross([0, 1, 0], outward));
    const lifetime = fall.lifetime ?? LIFETIME;
    const count = Math.max(4, Math.round(fall.width / STRAND_SPACING) + 1);

    const strands = Array.from({ length: count }, (_, i) => {
      const offset = (i / (count - 1) - 0.5) * fall.width;
      const source = findSource(add(fall.from, across, offset), toward);
      const speed = fall.speed * sheet.boost * rng.range(0.9, 1.1);
      const velocity = vertical ? [outward[0] * speed, -0.5, outward[2] * speed] : add([outward[0] * speed, 0.4, outward[2] * speed], across, rng.range(-0.3, 0.3));
      return traceStrand(source, velocity, outward, lifetime);
    });

    const rowCount = Math.max(...strands.map((s) => s.rows.length));
    const base = out.positions.length / 3;
    const at = (i, r) => strands[i].rows[Math.min(r, strands[i].rows.length - 1)];
    for (let r = 0; r < rowCount; r++) {
      for (let i = 0; i < count; i++) {
        const { p, turbulence } = at(i, r);
        const left = at(Math.max(0, i - 1), r).p;
        const right = at(Math.min(count - 1, i + 1), r).p;
        const below = at(i, r + 1).p;
        const above = at(i, Math.max(0, r - 1)).p;
        let normal = normalize(cross(add(right, left, -1), add(above, below, -1)));
        if (dot(normal, outward) < 0) normal = normal.map((c) => -c);

        const u = i / (count - 1);
        const age = r * ROW_INTERVAL;
        // 水帘随下落变薄、被拉散；未落地的末端化作雾气
        const spread = length(add(right, left, -1)) / (2 * STRAND_SPACING);
        const thinning = 1 / (1 + age * 0.16);
        const vanish = strands[i].landed ? 1 : smoothstep(lifetime, lifetime * 0.5, age);
        const density = fall.volume * sheet.density * thinning * vanish * saturate(2.1 - spread * 0.6);
        out.positions.push(...p);
        out.normals.push(...normal);
        out.flow.push(u * fall.width + out.seed, age);
        out.traits.push(255 * saturate(density), 255 * smoothstep(0, 0.16, Math.min(u, 1 - u)), 255 * turbulence, 255 * saturate(age / LIFETIME));
      }
    }
    for (let r = 0; r < rowCount - 1; r++) {
      for (let i = 0; i < count - 1; i++) {
        if (r >= strands[i].rows.length - 1 && r >= strands[i + 1].rows.length - 1) continue;
        const o = base + r * count + i;
        if (length(add(at(i, r).p, at(i + 1, r).p, -1)) > 5) continue;
        out.indices.push(o, o + count, o + 1, o + 1, o + count, o + count + 1);
      }
    }
    return strands;
  }

  /** 由泉眼参数（见 world/waterfalls.mjs）生成 { strands, primitive }，primitive 供写出 GLB。 */
  return function pour(fall, seed, rng) {
    const out = { positions: [], normals: [], flow: [], traits: [], indices: [], seed };
    const [strands] = SHEETS.map((sheet) => buildSheet(fall, sheet, rng, out));
    return {
      strands,
      primitive: {
        material: 'water',
        indices: Uint32Array.from(out.indices),
        attributes: {
          POSITION: { array: Float32Array.from(out.positions), size: 3 },
          NORMAL: { array: Float32Array.from(out.normals), size: 3 },
          COLOR_0: { array: Uint8Array.from(out.traits), size: 4, normalized: true },
          _FLOW: { array: Float32Array.from(out.flow), size: 2 },
        },
      },
    };
  };
}