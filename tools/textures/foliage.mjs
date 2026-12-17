/**
 * 枝叶图集：每层是一簇可直接贴在面片上的枝叶，由数百至数千枚叶片矢量叠绘而成。
 * 叶片分左右两半着色并各带法线，绘制两遍：一遍固有色与镂空，一遍法线与遮蔽。
 * 画布 1024×1024，y 轴朝下；枝条自下缘中点长出（藤蔓自上缘垂下）。
 */
import { clamp, createRng, lerp, saturate, smoothstep } from '../lib/math.mjs';
import { tileFbm, tileWorley } from '../lib/tile-noise.mjs';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const f = (v) => v.toFixed(1);
const channel = (v) => Math.round(255 * saturate(v));
const rgb = (c) => `rgb(${c.map(channel).join()})`;
const shade = (c, k) => c.map((v) => v * k);
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

/** 双遍矢量画布。 */
class Cluster {
  /** hanging 为真时枝叶自上缘垂下。 */
  constructor({ hanging = false } = {}) {
    this.hanging = hanging;
    this.color = [];
    this.normal = [];
  }

  add(element, color, [nx, ny], open) {
    this.color.push(element(rgb(color)));
    this.normal.push(element(rgb([0.5 + nx * 0.5, 0.5 + ny * 0.5, open])));
  }
  fill(d, color, normal, open = 1) {
    this.add((c) => `<path d="${d}" fill="${c}"/>`, color, normal, open);
  }
  line(d, width, color, normal = [0, 0], open = 1) {
    this.add((c) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${f(width)}" stroke-linecap="round"/>`, color, normal, open);
  }

  /** 披针至卵形叶：沿 angle 方向伸展，roll 使两半明暗各异。fold 为最宽处所在比例。 */
  leaf(x, y, angle, length, width, color, { open = 1, roll = 0, fold = 0.42, bend = 0 } = {}) {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const at = (u, v) => [x + c * u - s * v, y + s * u + c * v];
    const tip = at(length, bend * length);
    const mid = at(length * 0.55, bend * length * 0.35);
    for (const side of [1, -1]) {
      const a = at(length * fold * 0.5, side * width * 0.62);
      const b = at(length * (fold + 0.36), side * width * 0.5 + bend * length * 0.5);
      const facing = 0.55 * side + roll;
      this.fill(
        `M${f(x)} ${f(y)}C${f(a[0])} ${f(a[1])} ${f(b[0])} ${f(b[1])} ${f(tip[0])} ${f(tip[1])}Q${f(mid[0])} ${f(mid[1])} ${f(x)} ${f(y)}Z`,
        shade(color, 1 + facing * 0.2),
        [-s * facing * 0.8, -c * facing * 0.8],
        open,
      );
    }
  }
}

/** 由粗到细的分叉小枝，返回沿途可着叶的节点 { x, y, angle, t }。 */
function growTwigs(canvas, rng, { x, y, angle, length, width, color, forks = 3, spread = 0.7, depth = 0, maxDepth = 2, droop = 0 }) {
  const nodes = [];
  const steps = Math.max(4, Math.round(length / 26));
  let [px, py, a] = [x, y, angle];
  const forkAt = new Set(Array.from({ length: forks }, (_, i) => Math.round(((i + 1.2) / (forks + 1)) * steps)));
  for (let i = 1; i <= steps; i++) {
    a += rng.range(-0.13, 0.13) + droop * Math.cos(a) * 0.05;
    const nx = px + (Math.cos(a) * length) / steps;
    const ny = py + (Math.sin(a) * length) / steps;
    const t = i / steps;
    canvas.line(`M${f(px)} ${f(py)}L${f(nx)} ${f(ny)}`, width * (1 - t * 0.6), color, [0, 0], 0.7);
    [px, py] = [nx, ny];
    nodes.push({ x, y, angle: a, t, tip: i === steps, px, py, depth });
    if (depth < maxDepth && forkAt.has(i)) {
      for (const side of depth === 0 ? [1, -1] : [rng() < 0.5 ? 1 : -1]) {
        nodes.push(...growTwigs(canvas, rng, {
          x: px, y: py, angle: a + side * rng.range(spread * 0.7, spread * 1.3), length: length * rng.range(0.42, 0.62), width: width * 0.6, color, forks: Math.max(1, forks - 1), spread, depth: depth + 1, maxDepth, droop,
        }));
      }
    }
  }
  return nodes;
}

const byDepth = (rng, list) => list.map((item) => ({ ...item, z: rng() })).sort((a, b) => a.z - b.z);
const BARK = [0.3, 0.24, 0.19];

/** 松：短枝顶端簇生针叶，成层平展。 */
function pine() {
  const rng = createRng(11);
  const canvas = new Cluster();
  const nodes = growTwigs(canvas, rng, { x: 512, y: 985, angle: -90 * DEG, length: 830, width: 20, color: BARK, forks: 7, spread: 0.95, maxDepth: 3 });
  const tufts = byDepth(rng, nodes.filter((n) => n.depth > 1 || n.tip));
  for (const { px, py, angle, z } of tufts) {
    const base = mix([0.1, 0.15, 0.1], [0.33, 0.4, 0.23], z * z * 0.85 + rng.range(0, 0.2));
    const reach = rng.range(38, 62);
    const count = 17;
    for (let i = 0; i < count; i++) {
      const a = angle + ((i + rng()) / count - 0.5) * 4.1;
      const l = reach * rng.range(0.72, 1.08) * (1 - 0.18 * Math.abs(a - angle));
      const k = rng.range(0.78, 1.22);
      const [ex, ey] = [px + Math.cos(a) * l, py + Math.sin(a) * l];
      const bow = rng.range(-0.12, 0.12) * l;
      canvas.line(
        `M${f(px)} ${f(py)}Q${f((px + ex) / 2 - Math.sin(a) * bow)} ${f((py + ey) / 2 + Math.cos(a) * bow)} ${f(ex)} ${f(ey)}`,
        rng.range(2.6, 4), shade(base, k), [Math.cos(a) * 0.55, -Math.sin(a) * 0.55], 0.45 + z * 0.55,
      );
    }
  }
  return canvas;
}

/** 杉柏：下垂的扁平羽状小枝。 */
function cedar() {
  const rng = createRng(23);
  const canvas = new Cluster();
  const nodes = growTwigs(canvas, rng, { x: 512, y: 985, angle: -90 * DEG, length: 860, width: 18, color: BARK, forks: 8, spread: 0.85, maxDepth: 3 });
  for (const { px, py, angle, z, t } of byDepth(rng, nodes.filter((n) => n.depth > 1 || n.tip))) {
    const base = mix([0.08, 0.12, 0.085], [0.27, 0.34, 0.2], z * 0.9 + rng.range(0, 0.1));
    for (let i = 0; i < 9; i++) {
      const side = i % 2 ? 1 : -1;
      const u = i / 9;
      const a = angle + side * lerp(1.05, 0.4, u) + rng.range(-0.1, 0.1);
      const [ox, oy] = [px + Math.cos(angle) * u * 30, py + Math.sin(angle) * u * 30];
      canvas.leaf(ox, oy, a, rng.range(22, 38) * (1 - t * 0.25), 8, shade(base, rng.range(0.82, 1.2)), { open: 0.45 + z * 0.55, roll: side * 0.2 });
    }
  }
  return canvas;
}

/** 阔叶：互生卵形叶，近中性明度，树种颜色由着色相乘得到。 */
function broad() {
  const rng = createRng(37);
  const canvas = new Cluster();
  const nodes = growTwigs(canvas, rng, { x: 512, y: 1000, angle: -90 * DEG, length: 760, width: 18, color: shade(BARK, 1.2), forks: 6, spread: 0.9, maxDepth: 3 });
  const leaves = nodes.filter((n) => n.depth > 1 || n.tip).flatMap((n) => Array.from({ length: n.tip ? 6 : 3 }, () => n));
  for (const { px, py, angle, z } of byDepth(rng, leaves)) {
    const a = angle + rng.range(-1.5, 1.5);
    const [x, y] = [px + rng.range(-12, 12), py + rng.range(-12, 12)];
    const tone = lerp(0.42, 0.95, z * z) * rng.range(0.86, 1.1);
    canvas.leaf(x, y, a, rng.range(30, 48), rng.range(19, 28), [tone * rng.range(0.92, 1.02), tone, tone * rng.range(0.78, 0.9)], { open: 0.4 + z * 0.6, roll: rng.range(-0.5, 0.5), bend: rng.range(-0.12, 0.12) });
  }
  return canvas;
}

/** 枫：五裂掌状叶，近中性明度。 */
function maple() {
  const rng = createRng(41);
  const canvas = new Cluster();
  const nodes = growTwigs(canvas, rng, { x: 512, y: 1000, angle: -90 * DEG, length: 760, width: 15, color: shade(BARK, 1.1), forks: 6, spread: 0.9, maxDepth: 3 });
  const leaves = nodes.filter((n) => n.depth > 1 || n.tip).flatMap((n) => Array.from({ length: n.tip ? 4 : 2 }, () => n));
  for (const { px, py, angle, z } of byDepth(rng, leaves)) {
    const heading = angle + rng.range(-1.3, 1.3);
    const size = rng.range(25, 38);
    const tone = lerp(0.46, 0.96, z * z) * rng.range(0.86, 1.08);
    const [x, y] = [px + rng.range(-14, 14), py + rng.range(-14, 14)];
    const roll = rng.range(-0.4, 0.4);
    for (const [turn, reach] of [[-2.0, 0.62], [2.0, 0.62], [-0.95, 0.92], [0.95, 0.92], [0, 1.15]]) {
      canvas.leaf(x, y, heading + turn, size * reach, size * 0.42, [tone, tone * rng.range(0.86, 0.98), tone * 0.82], { open: 0.4 + z * 0.6, roll, fold: 0.5 });
    }
  }
  return canvas;
}

/** 桃李：五瓣花缀满枝头，间有嫩芽。 */
function blossom() {
  const rng = createRng(53);
  const canvas = new Cluster();
  const nodes = growTwigs(canvas, rng, { x: 512, y: 1000, angle: -90 * DEG, length: 780, width: 17, color: [0.2, 0.14, 0.12], forks: 6, spread: 0.9, maxDepth: 3 });
  const flowers = nodes.filter((n) => n.depth > 1 || n.tip).flatMap((n) => Array.from({ length: n.tip ? 5 : 2 }, () => n));
  for (const { px, py, z } of byDepth(rng, flowers)) {
    const [x, y] = [px + rng.range(-16, 16), py + rng.range(-16, 16)];
    const size = rng.range(11, 19);
    const tilt = rng.range(0.6, 1);
    const turn = rng.range(0, TAU);
    const pale = rng.range(0, 1);
    const petal = shade(mix([0.93, 0.66, 0.71], [0.98, 0.89, 0.89], pale), lerp(0.62, 1, z));
    for (let k = 0; k < 5; k++) {
      const a = turn + (k / 5) * TAU;
      const [dx, dy] = [Math.cos(a) * size * 0.62, Math.sin(a) * size * 0.62 * tilt];
      canvas.add((c) => `<ellipse cx="${f(x + dx)}" cy="${f(y + dy)}" rx="${f(size * 0.56)}" ry="${f(size * 0.46 * tilt)}" transform="rotate(${f((a * 360) / TAU)} ${f(x + dx)} ${f(y + dy)})" fill="${c}"/>`, shade(petal, rng.range(0.92, 1.05)), [Math.cos(a) * 0.5, -Math.sin(a) * 0.5], 0.5 + z * 0.5);
    }
    canvas.add((c) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(size * 0.2)}" fill="${c}"/>`, [0.8, 0.3, 0.36], [0, 0], 0.8);
  }
  return canvas;
}

/** 竹：细枝节上三五成丛的下垂长叶，近中性明度。 */
function bamboo() {
  const rng = createRng(67);
  const canvas = new Cluster();
  const nodes = growTwigs(canvas, rng, { x: 512, y: 1000, angle: -90 * DEG, length: 800, width: 10, color: [0.5, 0.55, 0.32], forks: 7, spread: 1.05, maxDepth: 1 });
  const sprays = nodes.filter((n) => n.depth > 0 || n.t > 0.25);
  for (const { px, py, angle, z } of byDepth(rng, sprays)) {
    const count = Math.round(rng.range(3, 6));
    for (let i = 0; i < count; i++) {
      const a = lerp(angle, 90 * DEG, 0.62) + ((i + 0.5) / count - 0.5) * 1.7 + rng.range(-0.2, 0.2);
      const tone = lerp(0.45, 0.95, z * z) * rng.range(0.85, 1.1);
      canvas.leaf(px + rng.range(-14, 14), py + rng.range(-10, 10), a, rng.range(74, 128), rng.range(11, 17), [tone * 0.96, tone, tone * 0.72], { open: 0.45 + z * 0.55, roll: rng.range(-0.4, 0.4), fold: 0.3, bend: rng.range(-0.1, 0.16) });
    }
  }
  return canvas;
}

/** 灌木：密集小叶，近中性明度。 */
function shrub() {
  const rng = createRng(71);
  const canvas = new Cluster();
  const stems = [-0.75, -0.4, 0, 0.4, 0.75].flatMap((lean) => growTwigs(canvas, rng, { x: 512 + lean * 120, y: 1010, angle: -90 * DEG + lean, length: 800 * (1 - Math.abs(lean) * 0.22), width: 12, color: BARK, forks: 5, spread: 0.7, maxDepth: 2 }));
  const leaves = stems.filter((n) => n.depth > 0 || n.t > 0.3).flatMap((n) => Array.from({ length: 4 }, () => n));
  for (const { px, py, angle, z } of byDepth(rng, leaves)) {
    const tone = lerp(0.36, 0.95, z * z) * rng.range(0.82, 1.12);
    canvas.leaf(px + rng.range(-18, 18), py + rng.range(-18, 18), angle + rng.range(-1.7, 1.7), rng.range(22, 37), rng.range(13, 20), [tone * rng.range(0.9, 1.04), tone, tone * 0.78], { open: 0.4 + z * 0.6, roll: rng.range(-0.5, 0.5) });
  }
  return canvas;
}

/** 草丛：自下缘丛生的细叶与几茎花穗，近中性明度。 */
function grass() {
  const rng = createRng(83);
  const canvas = new Cluster();
  const blades = byDepth(rng, Array.from({ length: 120 }, () => ({ x: 512 + rng.gauss() * 190 })));
  for (const { x, z } of blades) {
    const lean = (x - 512) / 620 + rng.range(-0.35, 0.35);
    const height = rng.range(430, 930) * (1 - Math.abs(lean) * 0.3);
    const width = rng.range(9, 17);
    const tone = lerp(0.42, 0.98, z) * rng.range(0.85, 1.1);
    const color = [tone * rng.range(0.9, 1.1), tone, tone * 0.6];
    const tip = [x + lean * height * 0.9, 1015 - height];
    const bow = [x + lean * height * 0.12, 1015 - height * 0.62];
    for (const side of [1, -1]) {
      canvas.fill(
        `M${f(x)} 1024L${f(x + side * width)} 1024Q${f(bow[0] + side * width * 0.9)} ${f(bow[1])} ${f(tip[0])} ${f(tip[1])}Q${f(bow[0])} ${f(bow[1])} ${f(x)} 1024Z`,
        shade(color, 1 + side * 0.12), [side * 0.5, 0.2], 0.5 + z * 0.5,
      );
    }
    if (rng() < 0.07) {
      for (let k = 0; k < 14; k++) canvas.leaf(tip[0] + rng.range(-5, 5), tip[1] + k * 8, -90 * DEG + (k % 2 ? 0.5 : -0.5), 22, 8, [0.95, 0.85, 0.6], { open: 1 });
    }
  }
  return canvas;
}

/** 藤萝：藤条自中央丛生处向两侧散开，长短参差地垂挂，轮廓上拱下尖，近中性明度。 */
function vine() {
  const rng = createRng(97);
  const canvas = new Cluster({ hanging: true });
  const strands = byDepth(rng, Array.from({ length: 22 }, () => {
    const lean = clamp(rng.gauss() * 0.44, -0.88, 0.88);
    const from = 24 + 260 * Math.abs(lean) ** 1.5 + rng.range(0, 70);
    return { x: 512 + lean * 440, from, length: (960 - from) * rng.range(0.4, 1) * (1 - 0.4 * Math.abs(lean)) };
  }));
  const leafAt = (x, y, angle, size, z) => {
    const tone = lerp(0.4, 0.95, z * 0.6 + rng() * 0.4);
    canvas.leaf(x, y, angle, rng.range(30, 48) * size, rng.range(21, 31) * size, [tone * 0.94, tone, tone * 0.74], { open: 0.5 + z * 0.5, roll: rng.range(-0.5, 0.5) });
  };
  for (const { x, from, length, z } of strands) {
    let px = x;
    const steps = Math.round(length / 24);
    for (let k = 0; k < 16; k++) leafAt(px + rng.gauss() * 26, from + 16 + rng.gauss() * 18, rng.range(-0.4, 3.5), 1, z);
    for (let i = 0; i < steps; i++) {
      const y = from + i * 24;
      const nx = px + rng.range(-7, 7);
      canvas.line(`M${f(px)} ${f(y)}L${f(nx)} ${f(y + 24)}`, 5 * (1 - (i / steps) * 0.6), BARK, [0, 0], 0.6);
      px = nx;
      for (let k = 0; k < 3; k++) leafAt(px + rng.range(-12, 12), y + rng.range(0, 24), 90 * DEG + rng.range(-1.2, 1.2), lerp(1, 0.5, i / steps), z);
    }
  }
  return canvas;
}

/** 松皮：纵长的鳞片层层剥落，裂隙深浅断续。四方连续，逐像素给出 [r, g, b, 高度]。 */
function bark() {
  const plate = {};
  const chip = {};
  return (u, v) => {
    const warp = tileFbm(u, v, 6, 5, 3, 5) * 0.06;
    tileWorley(u + warp, v + warp * 0.5, 11, 6, 9, plate);
    tileWorley(u - warp, v + warp, 30, 15, 31, chip);
    const gap = smoothstep(0.3, 0.02, plate.f2 - plate.f1) * saturate(0.7 + tileFbm(u, v, 8, 6, 3, 44) * 0.8);
    const seam = smoothstep(0.22, 0.02, chip.f2 - chip.f1);
    const fiber = tileFbm(u, v, 48, 10, 3, 21);
    const tone = 0.84 + chip.id * 0.2 + fiber * 0.35 - seam * 0.14;
    const scale = mix([0.34, 0.27, 0.22], [0.47, 0.33, 0.24], plate.id * 0.6 + chip.id * 0.4);
    const color = mix(scale, [0.17, 0.13, 0.105], gap * 0.8).map((c) => c * tone);
    return [...color, saturate(0.6 + plate.id * 0.14 + chip.id * 0.1 + fiber * 0.2 - seam * 0.12 - gap * 0.45)];
  };
}
export const FOLIAGE_RECIPES = { pine, cedar, broad, maple, blossom, bamboo, shrub, grass, vine };
export const BARK_RECIPE = bark;
