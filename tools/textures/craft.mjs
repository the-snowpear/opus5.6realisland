/**
 * 营造材质配方，约定同 nature.mjs。
 * 多数图层为中性亮度，最终颜色由顶点色相乘决定；彩画、槅扇、铺地、金属自带固有色。
 * 槅扇（lattice）高度低于 0.3 处为窗纸，夜间透光；栏杆（railing）高度低于 0.2 处为镂空。
 */
import { createRng, lerp, saturate, smoothstep } from '../lib/math.mjs';
import { createTileBeds, tileFacets, tileFbm, tileNoise, tileRidged, tileWorley } from '../lib/tile-noise.mjs';
import { auspiciousCloud, circle, rasterize, rect, spiral, stroke, tiled } from './svg.mjs';

const SIZE = 1024;
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const scale3 = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const toLinear = (c) => c.map((x) => Math.pow(x, 2.2));
const fract = (x) => x - Math.floor(x);
const hash = (a, b = 0, c = 0) => fract(Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453);

// ───────────────────────── 瓦 ─────────────────────────

const TILE_ROWS = 4;
const TILE_COURSES = 4;
const COVER_HALF = 0.24;

/** 一垄筒瓦配一垄板瓦；corrugated 为真时把瓦垄起伏写进法线，供远景平面屋顶使用。 */
const roofTile = (corrugated) => ({
  size: SIZE,
  relief: corrugated ? 0.075 : 0.02,
  cavity: 0.7,
  create() {
    return (u, v) => {
      const row = Math.floor(u * TILE_ROWS);
      const across = (fract(u * TILE_ROWS) - 0.5) / COVER_HALF;
      const cover = Math.abs(across) < 1;
      const shift = cover ? 0 : 0.5;
      const along = v * TILE_COURSES + shift;
      const course = Math.floor(along) % TILE_COURSES;
      const fv = fract(along);
      const lip = smoothstep(0.1, 0, fv);
      const gap = smoothstep(0.93, 1, fv);
      const arch = cover ? Math.sqrt(1 - across * across) : 0;
      const trough = cover ? 0 : Math.pow(saturate((Math.abs(across) - 1) / (0.5 / COVER_HALF - 1)), 2);
      const wave = cover ? 0.38 + arch * 0.55 : 0.2 - trough * 0.14;
      const step = (1 - fv) * 0.07 + lip * 0.05 - gap * 0.06;
      const grain = tileFbm(u, v, 48, 48, 3, 21);
      const height = corrugated ? wave + step : 0.5 + step * 3.2 + grain * 0.02;

      const id = hash(row + (cover ? 0 : 40), course, 3);
      const tone = 0.66 + id * 0.42;
      const hue = hash(row, course, cover ? 8 : 9) - 0.5;
      const dirt = saturate((cover ? 0 : 0.5) + gap * 0.5 + smoothstep(0, 0.5, tileFbm(u, v, 5, 5, 4, 33)) * 0.45);
      const lichen = smoothstep(0.3, 0.5, tileFbm(u, v, 18, 18, 4, 41)) * 0.5;
      let color = scale3([0.86 + hue * 0.16, 0.9, 0.9 - hue * 0.14], tone);
      color = mix3(color, [0.36, 0.34, 0.28], dirt * 0.55);
      color = mix3(color, [0.62, 0.64, 0.5], lichen);
      return [height, ...scale3(color, 1 + grain * 0.12), saturate(0.3 + dirt * 0.4 + lichen * 0.4 + grain * 0.1)];
    };
  },
});

// ───────────────────────── 木作 ─────────────────────────

/** 大漆：竖向木纹、细密断纹与磨损。 */
const lacquer = {
  size: SIZE, relief: 0.012, cavity: 0.9,
  create() {
    const cell = {};
    return (u, v) => {
      const grain = tileFbm(u + tileNoise(u, v, 4, 2, 3) * 0.01, v, 64, 3, 4, 51);
      tileWorley(u, v, 46, 20, 60, cell);
      const crackle = smoothstep(0.06, 0, cell.f2 - cell.f1) * smoothstep(0.05, 0.4, tileFbm(u, v, 4, 4, 4, 66));
      const worn = smoothstep(0.2, 0.5, tileFbm(u, v, 7, 4, 5, 70));
      const height = 0.6 + grain * 0.12 - crackle * 0.3 - worn * 0.12;
      const color = mix3([0.86, 0.84, 0.82], [0.46, 0.42, 0.4], worn * 0.7);
      return [height, ...scale3(color, 1 + grain * 0.2 - crackle * 0.4), saturate(0.36 + worn * 0.35 + grain * 0.1)];
    };
  },
};

/** 陈年木板：六块拼板，木纹沿 v 方向。 */
const wood = {
  size: SIZE, relief: 0.02, cavity: 1,
  create() {
    const PLANKS = 6;
    return (u, v) => {
      const plank = Math.floor(u * PLANKS);
      const fu = fract(u * PLANKS);
      const tone = hash(plank, 5);
      const shifted = fract(v + hash(plank, 9));
      const wobble = tileNoise(u, v, 12, 3, 80) * 0.02;
      const rings = tileNoise(u + wobble, shifted, 90, 2, 85 + plank) * 0.6 + tileNoise(u + wobble, shifted, 190, 4, 95) * 0.4;
      const seam = Math.min(fu, 1 - fu);
      const gap = smoothstep(0.03, 0.005, seam);
      const joint = smoothstep(0.006, 0.001, Math.abs(shifted - 0.5) * 0.5);
      const age = tileFbm(u, v, 5, 3, 4, 99);
      const height = 0.6 + rings * 0.14 - gap * 0.55 - joint * 0.4 + age * 0.05;
      let color = mix3([0.62, 0.47, 0.34], [0.82, 0.66, 0.5], tone);
      color = mix3(color, [0.6, 0.58, 0.54], smoothstep(-0.1, 0.5, age) * 0.6);
      return [height, ...scale3(color, (0.86 + rings * 0.34) * (1 - gap * 0.7)), saturate(0.78 + rings * 0.1)];
    };
  },
};

const PIGMENT = { azure: '#1c4c8c', sky: '#4f86bd', malachite: '#1e7358', mint: '#63ab8c', gold: '#dba94a', white: '#efe9d8', red: '#a8321f', ink: '#101820' };

/** 旋花：同心花瓣。 */
function rosette(x, y, r, inner, outer) {
  const petals = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2;
    return circle(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7, r * 0.27, i % 2 ? inner : outer, `stroke="${PIGMENT.white}" stroke-width="3"`);
  }).join('');
  return circle(x, y, r, outer, `stroke="${PIGMENT.gold}" stroke-width="5"`) + petals +
    circle(x, y, r * 0.42, inner, `stroke="${PIGMENT.white}" stroke-width="4"`) + circle(x, y, r * 0.2, PIGMENT.gold);
}

/** 额枋彩画：箍头、找头旋花、枋心。y 为条带顶部，h 为条带高。 */
function beamBand(y, h, ground, accent) {
  const mid = y + h / 2;
  const half = [
    rect(0, y, 512, h, accent),
    ...[[0, 22, PIGMENT.gold], [22, 34, ground], [56, 8, PIGMENT.white], [64, 30, accent], [94, 8, PIGMENT.gold]].map(([x, w, c]) => rect(x, y, w, h, c)),
    rosette(168, mid, h * 0.4, ground, accent),
    rosette(262, y, h * 0.36, accent, ground), rosette(262, y + h, h * 0.36, accent, ground),
    `<path d="M300 ${mid}L372 ${y + 14}H512V${y + h - 14}H372Z" fill="${ground}" stroke="${PIGMENT.gold}" stroke-width="8"/>`,
    `<path d="M328 ${mid}L384 ${y + 32}H512V${y + h - 32}H384Z" fill="none" stroke="${PIGMENT.white}" stroke-width="3"/>`,
  ].join('');
  const scroll = stroke(auspiciousCloud(440, mid + 6, h * 0.3, -1), 9, PIGMENT.gold);
  const body = `<g>${half}${scroll}</g><g transform="translate(1024 0) scale(-1 1)">${half}${scroll}</g>` +
    rosette(512, mid, h * 0.2, PIGMENT.red, ground) + rect(0, y, 1024, 7, PIGMENT.gold) + rect(0, y + h - 7, 1024, 7, PIGMENT.gold);
  return `<svg x="0" y="${y}" width="1024" height="${h}" viewBox="0 ${y} 1024 ${h}">${body}</svg>`;
}

/** 彩画图集，自下而上：大额枋、小额枋、花卉带、回纹带、斗拱四色块（对应 v 分区见 architecture-layers.js）。 */
const paint = {
  size: SIZE, relief: 0.006, cavity: 0.4,
  async create() {
    const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
    const floral = rect(0, 384, 1024, 128, PIGMENT.malachite) +
      repeat(8, (i) => rosette(64 + i * 128, 448, 44, i % 2 ? PIGMENT.red : PIGMENT.azure, i % 2 ? PIGMENT.mint : PIGMENT.sky)) +
      rect(0, 384, 1024, 9, PIGMENT.gold) + rect(0, 503, 1024, 9, PIGMENT.gold);
    const fret = rect(0, 256, 1024, 128, PIGMENT.red) +
      repeat(8, (i) => stroke(`M${i * 128 + 14} 358V282H${i * 128 + 100}V336H${i * 128 + 46}V312H${i * 128 + 74}M${i * 128 + 100} 358H${i * 128 + 142}`, 11, PIGMENT.gold)) +
      rect(0, 256, 1024, 9, PIGMENT.gold) + rect(0, 375, 1024, 9, PIGMENT.gold);
    const block = (i, fill, inner) => rect(i * 256, 0, 256, 256, PIGMENT.gold) + rect(i * 256 + 12, 12, 232, 232, PIGMENT.white) + rect(i * 256 + 22, 22, 212, 212, fill) + rect(i * 256 + 54, 54, 148, 148, inner, 'opacity="0.55"');
    const blocks = block(0, PIGMENT.azure, PIGMENT.sky) + block(1, PIGMENT.malachite, PIGMENT.mint) + block(2, PIGMENT.red, '#c9573a') + rect(768, 0, 256, 256, PIGMENT.gold);
    const art = await rasterize(SIZE, blocks + fret + floral + beamBand(512, 256, PIGMENT.malachite, PIGMENT.azure) + beamBand(768, 256, PIGMENT.azure, PIGMENT.malachite));
    return (u, v) => {
      const color = toLinear(art(u, v));
      const gold = smoothstep(0.25, 0.5, color[0] - color[2]);
      const fade = tileFbm(u, v, 6, 6, 5, 110);
      const grime = smoothstep(0, 0.5, tileFbm(u, v, 14, 14, 4, 117));
      return [0.45 + gold * 0.3, ...scale3(mix3(color, [0.2, 0.18, 0.15], grime * 0.28), 0.92 + fade * 0.25), lerp(0.72, 0.34, gold)];
    };
  },
};

/** 槅扇门窗：每幅两扇，上部菱花窗格糊纸，下部裙板雕如意云。 */
const lattice = {
  size: SIZE, relief: 0.03, cavity: 0.8,
  async create() {
    const bars = [];
    for (let k = -14; k < 30; k++) {
      bars.push(stroke(`M${k * 46} 20L${k * 46 + 400} 712`, 9), stroke(`M${k * 46} 20L${k * 46 - 400} 712`, 9));
    }
    for (let y = 20; y < 720; y += 80) bars.push(stroke(`M0 ${y}H512`, 9));
    const nodes = [];
    for (let row = 0; row < 18; row++) {
      for (let col = 0; col < 13; col++) nodes.push(circle(col * 46 + (row % 2) * 23, 20 + row * 40, 11, '#fff'));
    }
    const panel = (x, y, w, h) => rect(x, y, w, h, '#555') + rect(x + 10, y + 10, w - 20, h - 20, '#999');
    const leaf = [
      `<clipPath id="c"><rect x="46" y="40" width="420" height="640"/></clipPath>`,
      rect(0, 0, 512, 1024, '#e8e8e8'),
      rect(46, 40, 420, 640, '#141414'),
      `<g clip-path="url(#c)"><g stroke-opacity="0.8">${bars.join('')}</g>${nodes.join('')}</g>`,
      panel(46, 716, 420, 62),
      panel(46, 812, 420, 180),
      stroke(auspiciousCloud(256, 900, 120), 13, '#dcdcdc'),
      stroke('M130 747H382', 10, '#dcdcdc'),
      rect(0, 0, 7, 1024, '#3a3a3a'), rect(505, 0, 7, 1024, '#3a3a3a'),
    ].join('');
    const shape = await rasterize(SIZE, `${leaf}<g transform="translate(512 0)">${leaf}</g>`, { blur: 1.1 });
    return (u, v) => {
      const height = shape(u, v)[0];
      const paper = smoothstep(0.34, 0.2, height);
      const grain = tileFbm(u, v, 80, 5, 3, 130);
      const stain = smoothstep(-0.1, 0.6, tileFbm(u, v, 5, 5, 4, 133));
      const timber = scale3([0.36, 0.075, 0.042], 0.75 + height * 0.35 + grain * 0.25);
      const sheet = scale3(mix3([0.72, 0.64, 0.48], [0.5, 0.4, 0.26], stain * 0.7), 0.95 + grain * 0.1);
      return [height, ...mix3(timber, sheet, paper), lerp(0.48, 0.9, paper)];
    };
  },
};

/** 木栏杆：寻杖、瘿项与步步锦栏板，空隙镂空。 */
const railing = {
  size: SIZE, relief: 0.03, cavity: 0.6,
  async create() {
    const unit = (x) => [
      rect(x, 0, 512, 92, '#fff'), rect(x, 250, 512, 62, '#f0f0f0'), rect(x, 930, 512, 94, '#fff'),
      rect(x + 226, 80, 60, 180, '#ddd'), rect(x + 470, 0, 84, 1024, '#fff'), rect(x - 42, 0, 84, 1024, '#fff'),
      `<g fill="none" stroke="#d8d8d8" stroke-width="32"><rect x="${x + 92}" y="372" width="328" height="496"/><rect x="${x + 172}" y="462" width="168" height="316"/></g>`,
      stroke(`M${x + 256} 310V462M${x + 256} 778V930M${x + 42} 620H${x + 172}M${x + 340} 620H${x + 470}M${x + 42} 430H${x + 92}M${x + 420} 430H${x + 470}M${x + 42} 810H${x + 92}M${x + 420} 810H${x + 470}`, 30, '#d8d8d8'),
      circle(x + 256, 620, 44, '#eee'),
    ].join('');
    const shape = await rasterize(SIZE, unit(0) + unit(512), { blur: 1.2 });
    return (u, v) => {
      const height = shape(u, v)[0];
      const grain = tileFbm(u, v, 60, 60, 3, 140);
      return [height, ...scale3([0.84, 0.8, 0.76], 0.8 + height * 0.2 + grain * 0.25), 0.55];
    };
  },
};

// ───────────────────────── 石作 ─────────────────────────

/** 石雕：祥云卷草浮雕。 */
const carved = {
  size: SIZE, relief: 0.05, cavity: 1.2,
  async create() {
    const clouds = [[250, 220, 150, 1], [740, 300, 170, -1], [230, 640, 170, -1], [760, 780, 150, 1], [500, 960, 110, 1], [500, 510, 100, -1]];
    const art = tiled(clouds.map(([x, y, s, f]) => stroke(auspiciousCloud(x, y, s, f), 34, '#ddd')).join('') +
      [[60, 420], [950, 560], [480, 90], [990, 60]].map(([x, y]) => stroke(spiral(x, y, 62, 1.6, 0), 24, '#bbb')).join(''));
    const shape = await rasterize(SIZE, art, { blur: 7 });
    return (u, v) => {
      const relief = shape(u, v)[0];
      const grain = tileFbm(u, v, 90, 90, 3, 150, 0.7);
      const stain = smoothstep(0, 0.5, tileFbm(u, v, 5, 5, 5, 155));
      const height = 0.22 + relief * 0.72 + grain * 0.03;
      const color = mix3([0.8, 0.78, 0.74], [0.5, 0.49, 0.44], stain * 0.6 + (1 - relief) * 0.2);
      return [height, ...scale3(color, 0.92 + grain * 0.2), 0.72];
    };
  },
};

/** 汉白玉与青石：细粒、隐约石脉与水渍。 */
const stone = {
  size: SIZE, relief: 0.012, cavity: 0.9,
  create() {
    return (u, v) => {
      const grain = tileFbm(u, v, 110, 110, 3, 160, 0.7);
      const veins = tileRidged(u + tileFbm(u, v, 4, 4, 4, 165) * 0.12, v, 3, 4, 4, 168);
      const stain = tileFbm(u, v, 4, 4, 5, 172);
      const pits = smoothstep(0.34, 0.6, tileFbm(u, v, 40, 40, 3, 177));
      const height = 0.6 + grain * 0.1 - pits * 0.3 + stain * 0.1;
      let color = mix3([0.82, 0.8, 0.76], [0.62, 0.62, 0.6], smoothstep(0.6, 0.95, veins) * 0.5);
      color = mix3(color, [0.44, 0.44, 0.38], smoothstep(0.05, 0.5, stain) * 0.55);
      return [height, ...scale3(color, 0.95 + grain * 0.18 - pits * 0.2), saturate(0.66 + grain * 0.1 + pits * 0.2)];
    };
  },
};

/** 错缝砌石：逐块起伏的条石墙。 */
const ashlar = {
  size: SIZE, relief: 0.03, cavity: 1,
  create() {
    const COURSES = 8;
    const PER_COURSE = 4;
    return (u, v) => {
      const course = Math.floor(v * COURSES);
      const fv = fract(v * COURSES);
      const x = u * PER_COURSE + (course % 2) * 0.5 + (hash(course, 7) - 0.5) * 0.3;
      const i = ((Math.floor(x) % PER_COURSE) + PER_COURSE) % PER_COURSE;
      const fx = fract(x);
      const warp = tileFbm(u, v, 24, 24, 3, 180) * 0.012;
      const edge = Math.min(Math.min(fx, 1 - fx) * 2, Math.min(fv, 1 - fv)) + warp;
      const face = smoothstep(0.015, 0.1, edge);
      const id = hash(i, course, 2);
      const rough = tileFbm(u, v, 20, 20, 5, 185, 0.6);
      const height = face * (0.6 + id * 0.18) + rough * 0.16;
      const stain = smoothstep(0, 0.5, tileFbm(u, v, 3, 4, 5, 190));
      let color = scale3([0.74, 0.72, 0.67], 0.72 + id * 0.4);
      color = mix3(color, [0.3, 0.3, 0.26], (1 - face) * 0.8);
      color = mix3(color, [0.4, 0.41, 0.35], stain * 0.45);
      return [height, ...scale3(color, 0.94 + rough * 0.3), saturate(0.82 + rough * 0.1)];
    };
  },
};

/** 青石铺地：大小相间的石板，缝中生苔。 */
const paving = {
  size: SIZE, relief: 0.018, cavity: 1,
  create() {
    const ROWS = 4;
    const beds = createTileBeds(createRng(5), 4, 0.05);
    return (u, v) => {
      const row = Math.floor(v * ROWS);
      const fv = fract(v * ROWS);
      const columns = row % 2 ? 4 : 3;
      const x = u * columns + hash(row, 3);
      const i = ((Math.floor(x) % columns) + columns) % columns;
      const fx = fract(x);
      const warp = tileFbm(u, v, 16, 16, 4, 200) * 0.014;
      const edge = Math.min(Math.min(fx, 1 - fx) / columns, Math.min(fv, 1 - fv) / ROWS) + warp * 0.4;
      const face = smoothstep(0.004, 0.018, edge);
      const id = hash(i, row, 4);
      const rough = tileFbm(u, v, 22, 22, 5, 205, 0.6);
      const wear = tileFbm(u, v, 4, 4, 4, 209);
      const moss = saturate((1 - face) * 1.2 + smoothstep(0.2, 0.55, wear + rough * 0.3) * 0.5);
      const height = face * (0.62 + id * 0.12) + rough * 0.12 + moss * 0.08 + beds(u).value * 0.01;
      let color = scale3(mix3([0.3, 0.305, 0.29], [0.4, 0.385, 0.345], id), 0.9 + rough * 0.3);
      color = mix3(color, [0.085, 0.115, 0.04], moss * 0.85);
      return [height, ...color, saturate(0.74 + moss * 0.2 + rough * 0.1)];
    };
  },
};

/** 白垩墙：抹灰起伏与雨渍。 */
const plaster = {
  size: SIZE, relief: 0.01, cavity: 0.8,
  create() {
    return (u, v) => {
      const trowel = tileFbm(u, v, 8, 14, 5, 220);
      const grain = tileFbm(u, v, 120, 120, 2, 225);
      const rain = smoothstep(0.05, 0.5, tileFbm(u, v, 26, 2, 4, 230)) * smoothstep(-0.2, 0.3, tileFbm(u, v, 3, 3, 4, 235));
      const flake = smoothstep(0.36, 0.42, tileFbm(u, v, 6, 6, 5, 240));
      const height = 0.6 + trowel * 0.2 + grain * 0.04 - flake * 0.25;
      let color = mix3([0.84, 0.81, 0.73], [0.6, 0.57, 0.48], rain * 0.7);
      color = mix3(color, [0.5, 0.46, 0.38], flake * 0.7);
      return [height, ...scale3(color, 1 + trowel * 0.12), 0.9];
    };
  },
};

// ───────────────────────── 金属与织物 ─────────────────────────

const gold = {
  size: SIZE, relief: 0.01, cavity: 0.5,
  create() {
    return (u, v) => {
      const dents = tileFacets(u, v, 22, 22, 250, 0.8);
      const smudge = tileFbm(u, v, 6, 6, 5, 255);
      const grime = smoothstep(0.12, 0.5, tileFbm(u, v, 10, 10, 5, 258));
      const color = mix3([1, 0.68, 0.26], [0.34, 0.2, 0.08], grime * 0.6);
      return [0.55 + dents * 0.14 + smudge * 0.1, ...scale3(color, 0.95 + smudge * 0.15), saturate(0.28 + smudge * 0.14 + grime * 0.3)];
    };
  },
};

/** 青铜：底色赤铜，凹处与流痕生绿锈。 */
const bronze = {
  size: SIZE, relief: 0.02, cavity: 0.7,
  create() {
    return (u, v) => {
      const cast = tileFbm(u, v, 18, 18, 5, 270, 0.6);
      const patina = smoothstep(-0.12, 0.34, tileFbm(u, v, 5, 4, 5, 275) + tileFbm(u, v, 24, 3, 3, 279) * 0.5);
      const pits = smoothstep(0.3, 0.5, tileFbm(u, v, 34, 34, 3, 283));
      const color = mix3([0.46, 0.27, 0.13], [0.16, 0.34, 0.27], patina * 0.85);
      return [0.55 + cast * 0.2 - pits * 0.2, ...scale3(color, 0.95 + cast * 0.3), lerp(0.42, 0.86, patina)];
    };
  },
};

/** 百炼钢：锻打流纹与错落的云雷暗刻，中性亮度。 */
const steel = {
  size: SIZE, relief: 0.008, cavity: 0.6,
  async create() {
    const motif = await rasterize(SIZE, tiled([[256, 256], [768, 768], [768, 256], [256, 768]].map(([x, y], i) => stroke(spiral(x, y, 92, 2.4, i), 15, '#fff')).join('')), { blur: 1.4 });
    return (u, v) => {
      const folded = tileNoise(u + tileFbm(u, v, 3, 2, 4, 300) * 0.16, v, 26, 2, 305);
      const brushed = tileFbm(u, v, 220, 3, 2, 308);
      const etched = motif(u, v)[0];
      const rust = smoothstep(0.22, 0.5, tileFbm(u, v, 7, 5, 5, 311));
      const color = mix3(scale3([0.62, 0.66, 0.7], 0.86 + folded * 0.22 + brushed * 0.12 - etched * 0.3), [0.3, 0.23, 0.17], rust * 0.5);
      return [0.6 + folded * 0.06 - etched * 0.22, ...color, saturate(0.24 + folded * 0.06 + etched * 0.2 + rust * 0.4)];
    };
  },
};

/** 青玉：谷纹隆起，絮状石脉。 */
const jade = {
  size: SIZE, relief: 0.03, cavity: 0.5,
  create() {
    const GRAINS = 7;
    return (u, v) => {
      const [x, y] = [fract(u * GRAINS) - 0.5, fract(v * GRAINS + (Math.floor(u * GRAINS) % 2) * 0.5) - 0.5];
      const bead = Math.sqrt(saturate(1 - (x * x + y * y) * 9));
      const cloud = tileFbm(u, v, 4, 4, 5, 320);
      const veins = tileRidged(u + tileFbm(u, v, 3, 3, 4, 325) * 0.2, v, 3, 3, 4, 328);
      const color = mix3(mix3([0.05, 0.21, 0.16], [0.2, 0.46, 0.36], saturate(0.5 + cloud)), [0.5, 0.7, 0.58], smoothstep(0.62, 0.95, veins) * 0.6);
      return [0.35 + bead * 0.4 + cloud * 0.1, ...color, 0.2];
    };
  },
};

/** 绫罗：经纬细纹与暗花云纹。 */
const fabric = {
  size: SIZE, relief: 0.006, cavity: 0.4,
  async create() {
    const clouds = [[256, 256, 120, 1], [768, 512, 120, -1], [256, 780, 120, 1], [768, 60, 90, -1]];
    const motif = await rasterize(SIZE, tiled(clouds.map(([x, y, s, f]) => stroke(auspiciousCloud(x, y, s, f), 16, '#fff')).join('')), { blur: 1 });
    return (u, v) => {
      const weave = 0.5 + 0.25 * Math.sin(u * 2 * Math.PI * 200) + 0.25 * Math.sin(v * 2 * Math.PI * 200);
      const pattern = motif(u, v)[0];
      const fold = tileFbm(u, v, 3, 2, 3, 290);
      return [0.4 + weave * 0.2 + pattern * 0.2, ...scale3([0.82, 0.8, 0.78], 0.86 + pattern * 0.3 + weave * 0.1 + fold * 0.1), 0.62 - pattern * 0.2];
    };
  },
};

export const CRAFT = {
  glaze: roofTile(false), tile: roofTile(true), lacquer, wood, paint, lattice, railing,
  carved, stone, ashlar, paving, plaster, gold, bronze, steel, jade, fabric,
};
