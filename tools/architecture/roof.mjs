/**
 * 屋顶：举折曲面、翼角起翘、逐垄瓦作与脊饰。
 * detail 0 为实体瓦垄与椽子，1 为平面瓦纹，2 为远景轮廓。
 */
import { PAINT_BANDS } from '../../src/config/architecture-layers.js';
import { TINT, cornerOf, expand, inradius } from './plan.mjs';

/** 一垄瓦的截面：[相位, 相对高度]，筒瓦居中。 */
const CORRUGATION = [[0, -0.12], [0.26, 0], [0.35, 0.68], [0.5, 1], [0.65, 0.68], [0.74, 0]];
const SAG = 0.48;
const SKIN = 0.2;

/** 举折曲线：檐部平缓、近脊陡峻。 */
const bow = (t) => t * (1 - SAG) + t * t * SAG;

/** 由承托点反推檐口标高。seat 为 { y, reach }：斗拱顶面的高度与外挑距离。 */
const eaveOver = ({ y, reach }, overhang, run, rise) => y + SKIN + 0.06 - rise * bow(Math.max(0, overhang - reach) / run);

/**
 * 一面坡。edge 为檐口边线，run 为檐口到脊的水平深度，rise 为举高；
 * 靠近翼角处整体起翘 lift 并向外冲出 flare，影响范围 reach。
 */
function createSlope(edge, { run, rise, eave, lift, flare, reach }) {
  const { origin, along, outward, half, cut } = edge;
  const norm = Math.hypot(1, cut);
  const corners = [-1, 1].map((side) => ({
    p: cornerOf(edge, side),
    out: [(along[0] * cut * side + outward[0]) / norm, (along[1] * cut * side + outward[1]) / norm],
  }));
  return {
    half,
    cut,
    run,
    stretch: Math.hypot(1, rise / run),
    at(x, d) {
      const t = d / run;
      let px = origin[0] + along[0] * x - outward[0] * d;
      let pz = origin[1] + along[1] * x - outward[1] * d;
      let y = eave + rise * bow(t);
      const qx = px;
      const qz = pz;
      for (const { p, out } of corners) {
        const w = Math.max(0, 1 - Math.hypot(qx - p[0], qz - p[1]) / reach);
        if (w === 0) continue;
        const k = w ** 2.3;
        px += out[0] * flare * k;
        pz += out[1] * flare * k;
        y += lift * k;
      }
      return [px, y, pz];
    },
  };
}

/** 某段檐口上的取样列：[沿檐坐标, 瓦垄相对高度]。 */
function sampleColumns(x0, x1, pitch, detail) {
  if (detail > 0) {
    const n = Math.max(2, Math.ceil((x1 - x0) / (detail === 1 ? 1.6 : 3.6)));
    return Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, 0]);
  }
  const columns = [[x0, 0]];
  for (let row = Math.floor(x0 / pitch) - 1; row * pitch < x1 + pitch; row++) {
    for (const [phase, h] of CORRUGATION) {
      const x = (row + phase - 0.5) * pitch;
      if (x > x0 + 0.01 && x < x1 - 0.01) columns.push([x, h]);
    }
  }
  return [...columns, [x1, 0]];
}

/** 瓦面。limit(x) 给出该列能铺到的最大深度。 */
function layTiles(b, slope, limit, [x0, x1], style, detail) {
  const { pitch } = style;
  const columns = sampleColumns(x0, x1, pitch, detail);
  const rows = detail === 0 ? Math.max(5, Math.min(11, Math.ceil(slope.run / 0.9))) : detail === 1 ? 5 : 3;
  const thickness = pitch * 0.3;
  b.use(detail === 0 ? 'glaze' : 'tile', style.glaze);
  b.surface(
    columns.length - 1, rows,
    (i, j) => {
      const [x, h] = columns[i];
      const p = slope.at(x, (limit(x) * j) / rows);
      p[1] += h * thickness;
      return p;
    },
    (i, j) => [(columns[i][0] / pitch + 0.5) / 4, (((limit(columns[i][0]) * j) / rows) * slope.stretch) / 1.4],
  );
}

/** 檐口：瓦当、连檐与望板，椽子逐根排布。 */
function finishEave(b, slope, limit, depth, style, detail) {
  const { half, cut } = slope;
  const { pitch } = style;
  const under = (x, d) => {
    const p = slope.at(x, d);
    p[1] -= SKIN;
    return p;
  };
  const inner = (x) => Math.min(depth, limit(x));
  const n = Math.max(6, Math.ceil((half * 2) / (detail === 0 ? 0.8 : detail === 1 ? 1.6 : 4)));
  const column = (i) => -half + (half * 2 * i) / n;

  b.use('lacquer', TINT.oxblood);
  b.surface(n, 2, (i, j) => under(column(i), (inner(column(i)) * j) / 2), (i, j) => [column(i) / 1.2, j], { flip: true });
  b.use('lacquer', style.trim);
  b.surface(n, 1, (i, j) => (j ? slope.at(column(i), 0) : under(column(i), 0)), (i, j) => [column(i), j * 0.1]);
  if (detail > 0) return;

  const { along, outward } = slope.frame;
  const rows = Math.floor((half - pitch * 0.6) / pitch);
  for (let row = -rows; row <= rows; row++) {
    const x = row * pitch;
    const p = slope.at(x, 0);
    const r = pitch * 0.25;
    const face = Array.from({ length: 7 }, (_, k) => {
      const a = (k / 7) * Math.PI * 2;
      const s = Math.cos(a) * r;
      return [p[0] + along[0] * s + outward[0] * 0.05, p[1] + 0.03 + Math.sin(a) * r, p[2] + along[1] * s + outward[1] * 0.05];
    });
    b.use('gold', [0.72, 0.62, 0.5]).polygon(face);
  }
  b.use('lacquer', TINT.jade);
  const w = pitch * 0.17;
  const h = pitch * 0.38;
  for (let row = -rows; row <= rows; row++) {
    const x = (row + 0.5) * pitch;
    const end = Math.min(inner(x), (half - Math.abs(x)) / cut);
    if (end < 0.5) continue;
    const stations = [0.1, end * 0.5, end].map((d) => under(x, d));
    const corner = (p, side, drop) => [p[0] + along[0] * w * side, p[1] - drop, p[2] + along[1] * w * side];
    for (let k = 0; k < 2; k++) {
      const [p, q] = [stations[k], stations[k + 1]];
      b.quad(corner(q, -1, h), corner(q, 1, h), corner(p, 1, h), corner(p, -1, h));
      b.quad(corner(p, -1, h), corner(p, -1, 0), corner(q, -1, 0), corner(q, -1, h));
      b.quad(corner(q, 1, h), corner(q, 1, 0), corner(p, 1, 0), corner(p, 1, h));
    }
    const [p] = stations;
    b.quad(corner(p, -1, h), corner(p, 1, h), corner(p, 1, 0), corner(p, -1, 0));
  }
}

const ridgeProfile = (w, h) => [[-w, -0.15], [w, -0.15], [w * 0.8, h * 0.72], [w * 0.5, h], [-w * 0.5, h], [-w * 0.8, h * 0.72]];

/** 翼角：戗脊、走兽与檐铃。path 自上而下。 */
function hipRidge(b, path, style, detail, size = 1) {
  const last = path.at(-1);
  const before = path.at(-2);
  const run = [last[0] - before[0], last[1] - before[1], last[2] - before[2]];
  const len = Math.hypot(...run);
  const step = (k, up) => [last[0] + (run[0] / len) * k, last[1] + (run[1] / len) * k + up, last[2] + (run[2] / len) * k];
  const points = [...path, step(0.45 * size, 0.16 * size), step(0.85 * size, 0.55 * size)];
  const w = 0.17 * size;
  const h = 0.42 * size;
  b.use('carved', style.ridge).sweep(points, detail < 2 ? ridgeProfile(w, h) : [[-w, 0], [w, 0], [0, h]], { scale: (t) => 1 - 0.55 * Math.max(0, t - 0.75) * 4 * 0.9 });
  if (detail > 0) return;
  b.use('glaze', style.trim);
  for (let i = 0; i < 5; i++) {
    const k = path.length - 1 - ((0.5 + i * 0.55) * size) / len;
    if (k < 0) break;
    const lo = path[Math.floor(k)];
    const hi = path[Math.min(path.length - 1, Math.floor(k) + 1)];
    const f = k - Math.floor(k);
    b.at(lo[0] + (hi[0] - lo[0]) * f, lo[1] + (hi[1] - lo[1]) * f + h * 0.96, lo[2] + (hi[2] - lo[2]) * f, () => {
      b.lathe([[0.1, 0], [0.12, 0.12], [0.05, 0.2], [0.09, 0.3], [0, 0.4]], 6);
    }, 0, size);
  }
  const tip = step(0.2 * size, -0.35 * size);
  b.use('bronze').at(tip[0], tip[1] - 0.5 * size, tip[2], () => b.lathe([[0.16, 0], [0.1, 0.16], [0.08, 0.3], [0.02, 0.36], [0.015, 0.6]], 8), 0, size);
}

/** 正脊两端的鸱吻：鱼尾内卷。dir 为朝外方向的 x 符号。 */
function chiwen(b, position, axis, dir, size, style) {
  const point = (x, y) => [position[0] + axis[0] * x * dir * size, position[1] + y * size, position[2] + axis[1] * x * dir * size];
  const spine = [[-0.55, 0.1], [-0.1, 0.16], [0.26, 0.4], [0.4, 0.82], [0.3, 1.24], [0.02, 1.46], [-0.28, 1.4], [-0.38, 1.16], [-0.24, 1.02]];
  b.use('glaze', style.ridge).sweep(spine.map(([x, y]) => point(x, y)), [[-0.24, -0.3], [0.24, -0.3], [0.2, 0.26], [0, 0.36], [-0.2, 0.26]].map(([x, y]) => [x * size, y * size]), {
    scale: (t) => 1.08 - 0.8 * t, up: [axis[1], 0, -axis[0]],
  });
  b.use('gold', TINT.white);
  for (const [x, y, r] of [[0.02, 0.5, 0.1], [0.5, 1.0, 0.08], [0.34, 1.5, 0.07]]) {
    b.at(...point(x, y), () => b.lathe([[0, -r], [r, 0], [0, r * 1.6]], 6), 0, size);
  }
}

/** 檐口之上的共同处理：四坡（或 n 坡）瓦面、檐下与戗脊。 */
function layHips(b, eavePlan, shape, overhang, style, detail, limitFor) {
  const ridges = [];
  for (const edge of eavePlan) {
    const slope = Object.assign(createSlope(edge, shape), { frame: edge });
    const { limit, spans } = limitFor(edge, slope);
    for (const span of spans) layTiles(b, slope, limit, span, style, detail);
    finishEave(b, slope, (x) => Math.min(limit(x), (edge.half - Math.abs(x)) / edge.cut), overhang, style, detail);
    ridges.push(slope);
  }
  return ridges;
}

const hipPath = (slope, depth, segments) =>
  Array.from({ length: segments + 1 }, (_, i) => {
    const d = depth * (1 - i / segments);
    return slope.at(slope.half - slope.cut * d, d);
  });

const curl = (plan, size, strength) => {
  const reach = Math.min(...plan.map((e) => e.half)) * 1.05;
  return { lift: size * 0.42 * strength, flare: size * 0.2 * strength, reach };
};

/**
 * 攒尖顶（方、六角、八角亭阁）：plan 为屋身轮廓，overhang 出檐。
 * 返回宝顶处高度。
 */
export function pyramidRoof(b, plan, { seat, rise, overhang, style, detail, curve = 1, finial = 1 }) {
  const outline = expand(plan, overhang);
  const run = inradius(outline);
  const eave = eaveOver(seat, overhang, run, rise);
  const shape = { run, rise, eave, ...curl(outline, overhang, curve) };
  const slopes = layHips(b, outline, shape, overhang + 0.4, style, detail, (edge) => ({
    limit: (x) => Math.min(run, (edge.half - Math.abs(x)) / edge.cut),
    spans: [[-edge.half, edge.half]],
  }));
  for (const slope of slopes) hipRidge(b, hipPath(slope, run * 0.97, detail === 0 ? 10 : 5), style, detail, Math.min(1.3, 0.5 + run * 0.07));
  if (finial) b.at(0, eave + rise - 0.25, 0, () => lotusFinial(b, finial, detail));
  return eave + rise;
}

/** 重檐下层的腰檐：只铺 run 深，内侧抵住上层墙身。 */
export function skirtRoof(b, plan, { seat, rise, overhang, inset, style, detail, curve = 1 }) {
  const outline = expand(plan, overhang);
  const run = overhang + inset;
  const eave = eaveOver(seat, overhang, run, rise);
  const shape = { run, rise, eave, ...curl(outline, overhang, curve) };
  const slopes = layHips(b, outline, shape, overhang + 0.3, style, detail, (edge) => ({
    limit: (x) => Math.min(run, (edge.half - Math.abs(x)) / edge.cut),
    spans: [[-edge.half, edge.half]],
  }));
  for (const slope of slopes) hipRidge(b, hipPath(slope, run, detail === 0 ? 8 : 4), style, detail, Math.min(1.2, 0.55 + overhang * 0.12));
  // 围脊
  b.use('carved', style.ridge);
  for (const { origin, along, half, outward } of expand(plan, -inset)) {
    const y = eave + rise;
    const end = (s) => [origin[0] + along[0] * half * s + outward[0] * 0.1, y, origin[1] + along[1] * half * s + outward[1] * 0.1];
    b.sweep([end(-1), end(1)], ridgeProfile(0.2, 0.5), { caps: false });
  }
  return eave + rise;
}

/** 歇山顶：下为四坡，上为两坡，山面露出山花。长轴沿 x。 */
export function gableHipRoof(b, plan, { seat, rise, overhang, style, detail, curve = 1, gableInset = 0.42, ridgeSize = 1 }) {
  const outline = expand(plan, overhang);
  const width = outline[0].half;
  const depth = outline[1].half;
  const skirt = depth * gableInset;
  const gable = width - skirt;
  const eave = eaveOver(seat, overhang, depth, rise);
  const shape = { run: depth, rise, eave, ...curl(outline, overhang, curve) };
  const slopes = layHips(b, outline, shape, overhang + 0.4, style, detail, (edge, slope) => {
    const corner = (x) => edge.half - Math.abs(x);
    if (slope.half === width && Math.abs(edge.outward[1]) > 0.5) {
      return { limit: (x) => (Math.abs(x) <= gable + 1e-6 ? depth : corner(x)), spans: [[-width, -gable], [-gable, gable], [gable, width]] };
    }
    return { limit: (x) => Math.min(skirt, corner(x)), spans: [[-edge.half, edge.half]] };
  });
  const n = detail === 0 ? 8 : 4;
  const [front, , back] = slopes;
  for (const slope of slopes) hipRidge(b, hipPath(slope, skirt, n), style, detail, ridgeSize);

  const along = (slope, x, from, to) => Array.from({ length: n + 1 }, (_, i) => slope.at(x, from + ((to - from) * i) / n));
  for (const side of [-1, 1]) {
    // 垂脊、博风板与山花
    const edges = [along(front, side * gable, depth, skirt), along(back, -side * gable, depth, skirt)];
    for (const path of edges) b.use('carved', style.ridge).sweep(path, ridgeProfile(0.18 * ridgeSize, 0.45 * ridgeSize));
    b.use('lacquer', TINT.vermilion);
    for (const path of edges) {
      for (let i = 0; i < n; i++) {
        const [p, q] = [path[i], path[i + 1]];
        const x = side * 0.06;
        const board = [[p[0] + x, p[1] - 0.7, p[2]], [q[0] + x, q[1] - 0.7, q[2]], [q[0] + x, q[1], q[2]], [p[0] + x, p[1], p[2]]];
        const outwardFirst = (q[2] - p[2]) * side < 0;
        b.quad(...(outwardFirst ? board : [board[1], board[0], board[3], board[2]]));
      }
    }
    b.use('carved', TINT.oxblood);
    const x = side * (gable - 0.55);
    const [f, r] = [along(front, x, depth, skirt), along(back, -x, depth, skirt)];
    for (let i = 0; i < n; i++) {
      const face = [f[i + 1], r[i + 1], r[i], f[i]].map((p) => [x, p[1], p[2]]);
      b.quad(...(side > 0 ? face : [face[1], face[0], face[3], face[2]]));
    }
  }

  const top = eave + rise;
  const h = 0.75 * ridgeSize;
  const spine = Array.from({ length: n + 1 }, (_, i) => {
    const s = (i / n) * 2 - 1;
    return [s * gable, top + h * 0.35 * s * s, 0];
  });
  b.use('carved', style.ridge).sweep(spine, ridgeProfile(0.26 * ridgeSize, h));
  if (detail < 2) for (const side of [-1, 1]) chiwen(b, [side * (gable - 0.5 * ridgeSize), top + h * 0.5, 0], [1, 0], side, 1.5 * ridgeSize, style);
  return top + h;
}

/** 圆攒尖：瓦垄呈放射状汇向宝顶。 */
export function coneRoof(b, { radius, seat, rise, overhang, style, detail, finial = 1 }) {
  const R = radius + overhang;
  const eave = eaveOver(seat, overhang, R, rise);
  const rows = Math.round((R * Math.PI * 2) / style.pitch);
  const samples = detail === 0 ? CORRUGATION : [[0, 0]];
  const columns = detail === 0 ? rows * samples.length : detail === 1 ? 48 : 20;
  const steps = detail === 0 ? 12 : detail === 1 ? 7 : 4;
  const height = (t) => eave + rise * bow(t) + 0.3 * Math.max(0, 1 - t * 5) ** 2;
  const at = (i, t, dy = 0) => {
    const k = i % columns;
    const [phase, h] = detail === 0 ? samples[k % samples.length] : [0, 0];
    const turn = detail === 0 ? (Math.floor(i / samples.length) + phase) / rows : i / columns;
    const r = R * (1 - t) + 0.05;
    const a = turn * Math.PI * 2;
    return { p: [Math.sin(a) * r, height(t) + dy + h * style.pitch * 0.3 * Math.min(1, (1 - t) * 1.6), Math.cos(a) * r], turn };
  };
  b.use(detail === 0 ? 'glaze' : 'tile', style.glaze);
  b.surface(columns, steps, (i, j) => at(i, j / steps).p, (i, j) => [(at(i, 0).turn * rows) / 4, ((j / steps) * Math.hypot(R, rise)) / 1.4], { closed: true });
  b.use('lacquer', TINT.oxblood).surface(
    detail === 2 ? 20 : 48, 1,
    (i, j) => {
      const a = (i / (detail === 2 ? 20 : 48)) * Math.PI * 2;
      const t = j * ((overhang + 0.4) / R);
      return [Math.sin(a) * R * (1 - t), height(t) - SKIN, Math.cos(a) * R * (1 - t)];
    },
    (i, j) => [i / 4, j], { flip: true, closed: true },
  );
  b.use('lacquer', style.trim).lathe([[R, height(0) - SKIN], [R + 0.05, height(0) + 0.02]], detail === 2 ? 20 : 48);
  if (detail === 0) {
    for (let k = 0; k < rows; k++) {
      const a = ((k + 0.5) / rows) * Math.PI * 2;
      b.at(Math.sin(a) * (R + 0.05), height(0) + 0.04, Math.cos(a) * (R + 0.05), () => {
        b.use('gold', [0.72, 0.62, 0.5]).polygon(Array.from({ length: 7 }, (_, i) => [Math.cos((i / 7) * 6.2832) * style.pitch * 0.25, Math.sin((i / 7) * 6.2832) * style.pitch * 0.25, 0]));
        b.use('lacquer', TINT.jade).boxAt(0, -SKIN - 0.2, -overhang * 0.5, style.pitch * 0.34, style.pitch * 0.4, overhang, { faces: 'flrd' });
      }, a);
    }
  }
  if (finial) b.at(0, eave + rise - 0.4, 0, () => lotusFinial(b, finial, detail));
  return eave + rise;
}

/** 鎏金宝顶：仰莲、相轮与宝珠。 */
export function lotusFinial(b, size, detail = 0) {
  const segments = detail === 0 ? 20 : detail === 1 ? 10 : 6;
  b.use('carved', [0.5, 0.36, 0.14]).at(0, 0, 0, () => b.lathe([[0.95, 0], [0.8, 0.35], [0.8, 0.35], [0.62, 0.5], [0.74, 0.72]], segments), 0, size);
  b.use('gold', TINT.white).at(0, 0, 0, () => {
    b.lathe([[0.74, 0.72], [0.42, 0.95], [0.3, 1.1], [0.58, 1.3], [0.72, 1.66], [0.58, 2.02], [0.26, 2.24], [0.18, 2.42], [0.3, 2.56], [0.26, 2.78], [0.08, 3.05], [0, 3.6]], segments);
  }, 0, size);
}

/** 塔刹：九重相轮。 */
export function pagodaSpire(b, size, detail = 0) {
  const segments = detail === 0 ? 18 : 8;
  b.use('gold', TINT.white).at(0, 0, 0, () => {
    const rings = Array.from({ length: 9 }, (_, i) => {
      const y = 1.9 + i * 0.42;
      const r = 0.72 * (1 - i * 0.075);
      return [[0.14, y], [r, y + 0.1], [r, y + 0.2], [0.14, y + 0.3]];
    }).flat();
    b.lathe([[1.1, 0], [0.9, 0.4], [0.5, 0.6], [0.8, 1.0], [0.75, 1.4], [0.2, 1.75], ...rings, [0.12, 5.9], [0.34, 6.2], [0.38, 6.5], [0.1, 6.9], [0, 7.8]], segments);
  }, 0, size);
}

/** 檐下彩绘条带的贴图范围。 */
export const paintStrip = (band, repeat = 1) => [0, PAINT_BANDS[band][0], repeat, PAINT_BANDS[band][1]];
