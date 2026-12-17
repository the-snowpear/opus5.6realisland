/**
 * 自然材质配方。每个配方含 { size?, relief, cavity, create() }：
 * create() 产出逐像素函数 (u, v) → [height 0..1, r, g, b, roughness]，颜色为线性反照率，v 轴朝上。
 * relief 为高度满量程对应的纹理宽度比例，决定法线强度；cavity 为凹处积尘变暗的程度；
 * quality 为压缩品质，缺省取统一值。
 */
import { createRng, lerp, saturate, smoothstep } from '../lib/math.mjs';
import { createTileBeds, createTileBlades, createTileStrata, tileFacets, tileFbm, tileNoise, tileRidged, tileWorley } from '../lib/tile-noise.mjs';

const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const scale3 = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

/** 石英砂岩崖壁：厚薄相间的岩层被节理切成圆角岩块，局部崩落成棱面，叠加层理、风化穴与流痕。 */
const cliff = {
  relief: 0.085,
  cavity: 1.0,
  create() {
    const rng = createRng(11);
    const major = createTileStrata(rng, { beds: 8, joints: [2, 5] });
    const minor = createTileStrata(rng, { beds: 23, joints: [4, 11] });
    const lamina = createTileBeds(rng, 78, 0.35);
    /** 裂隙边缘的圆角：round 为圆角宽度，depth 为裂隙深度。 */
    const shoulder = ({ edge, joint }, round, ratio) => {
      const a = 1 - Math.exp(-edge / round);
      const b = 1 - Math.exp(-joint / (round * ratio));
      return a * (0.35 + 0.65 * b);
    };
    return (u, v) => {
      const bend = tileFbm(u, v, 2, 2, 5, 5) * 0.035;
      const wu = u + tileFbm(u, v, 3, 6, 6, 12, 0.55) * 0.045;
      const wv = v + bend + tileFbm(u, v, 7, 9, 6, 14, 0.6) * 0.012;
      const big = major(wu, wv);
      const small = minor(wu + 0.31, wv + 0.17);
      const visible = smoothstep(-0.25, 0.35, tileFbm(u, v, 3, 4, 4, 33));
      const body = 0.5 + big.bed * 0.13 + big.block * 0.07 + big.lean * 0.35;
      const split = (small.bed * 0.045 + small.block * 0.03 + small.lean * 0.5) * (0.35 + 0.65 * visible);
      const rounded = shoulder(big, 0.011, 0.75) * 0.2 + shoulder(small, 0.0045, 0.7) * 0.075 * visible;

      // 崩落：岩块边角被棱面削去，露出新鲜断口；越近岩块中部越完整
      const fracture = 0.6 + (Math.max(tileFacets(wu, wv, 6, 11, 31, 1.6), tileFacets(wu, wv, 4, 8, 37, 1.6)) - 0.5) * 0.4 + Math.min(big.edge, big.joint) * 5;
      const chipped = 0.66 + (tileFacets(wu, wv, 19, 31, 43, 1.5) - 0.5) * 0.26 + Math.min(small.edge, small.joint) * 13;
      const whole = body + split + rounded;
      const broken = Math.min(whole, fracture, chipped);
      const fresh = smoothstep(0.002, 0.05, whole - broken);

      const erosion = tileFbm(wu, wv, 5, 8, 7, 61, 0.62) * 0.75 + (tileRidged(wu, wv, 5, 9, 6, 66, 0.6) - 0.55) * 0.9;
      const hollow = smoothstep(0.16, 0.5, tileFbm(wu, wv, 7, 15, 4, 130)) * (1 - fresh);
      const fine = lamina(v + bend * 1.2 + tileNoise(u, v, 14, 18, 3) * 0.002);
      const grain = tileFbm(u, v, 150, 150, 3, 150, 0.75);
      // 岩缝：时断时续的深色裂隙
      const open = smoothstep(-0.35, 0.2, tileFbm(u, v, 9, 11, 4, 160));
      const crevice = Math.max(
        Math.exp(-big.edge / 0.0032) * lerp(0.5, 1, open), Math.exp(-big.joint / 0.0022) * open,
        Math.max(Math.exp(-small.edge / 0.0014), Math.exp(-small.joint / 0.001) * open) * visible * 0.6,
      );
      const height = broken + erosion * 0.115 - hollow * 0.085 - crevice * 0.2 + fine.value * 0.01 * (1 - fresh) + grain * 0.014 - 0.05;

      const tint = tileFbm(u, v, 2, 3, 5, 200);
      let color = mix3([0.37, 0.295, 0.215], [0.5, 0.45, 0.375], saturate(0.5 + big.bed * 0.4 + small.block * 0.35));
      color = mix3(color, [0.315, 0.3, 0.28], saturate(0.4 + tint * 1.5));
      color = mix3(color, [0.54, 0.45, 0.345], fresh * 0.55);
      const iron = tileFbm(wu, wv, 4, 10, 5, 220) + small.bed * 0.07;
      color = mix3(color, [0.385, 0.225, 0.13], smoothstep(0.1, 0.5, iron) * 0.42);
      // 雨水自上而下的暗色流痕
      const streak = smoothstep(0.02, 0.5, tileFbm(u + tileNoise(u, v, 4, 3, 71) * 0.012, v, 20, 1, 4, 260));
      color = mix3(color, [0.13, 0.128, 0.12], streak * smoothstep(-0.2, 0.3, tileFbm(u, v, 3, 2, 3, 270)) * 0.55);
      const lichen = smoothstep(0.24, 0.44, tileFbm(u, v, 20, 20, 5, 280));
      color = mix3(color, [0.37, 0.375, 0.32], lichen * 0.34 * (1 - fresh));
      const tone = (0.94 + grain * 0.28 + erosion * 0.55 + small.bed * 0.07 + fine.value * 0.05) * (1 - crevice * 0.62) * (1 - hollow * 0.22);
      return [height, ...scale3(color, tone), saturate(0.88 + grain * 0.1 - streak * 0.12)];
    };
  },
};
/** 岩阶与裸岩顶面：各向同性的风化碎裂岩。 */
const rock = {
  relief: 0.08,
  cavity: 0.85,
  create() {
    return (u, v) => {
      const wu = u + tileFbm(u, v, 4, 4, 5, 300) * 0.06;
      const wv = v + tileFbm(u, v, 4, 4, 5, 310) * 0.06;
      const blocks = Math.max(tileFacets(wu, wv, 5, 5, 320, 1.4), tileFacets(wu, wv, 4, 4, 324, 1.5) * 0.95);
      const plates = Math.max(tileFacets(wu, wv, 13, 13, 330, 1.3), tileFacets(wu, wv, 10, 10, 334, 1.3) * 0.95);
      const chips = tileFacets(wu, wv, 36, 36, 340, 1.2);
      const rough = tileRidged(u, v, 5, 5, 5, 350);
      const grain = tileFbm(u, v, 120, 120, 3, 355, 0.7);
      const height = 0.04 + blocks * 0.34 + plates * 0.18 + chips * 0.07 + rough * 0.24 + grain * 0.025;
      let color = mix3([0.31, 0.28, 0.235], [0.44, 0.395, 0.32], saturate(plates * 0.5 + rough * 0.4));
      color = mix3(color, [0.2, 0.205, 0.175], smoothstep(0.02, 0.42, tileFbm(u, v, 7, 7, 5, 360)) * 0.6);
      color = mix3(color, [0.36, 0.37, 0.3], smoothstep(0.26, 0.46, tileFbm(u, v, 26, 26, 4, 365)) * 0.4);
      const tone = 0.86 + grain * 0.3 + (chips - 0.5) * 0.14;
      return [height, ...scale3(color, tone), saturate(0.9 + grain * 0.08)];
    };
  },
};

/** 苔草地被：团簇状的苔垫上密生短草。 */
const moss = {
  relief: 0.03,
  cavity: 1.2,
  quality: 46,
  create() {
    const cell = {};
    const blades = createTileBlades(createRng(43), 2048, { count: 46000, length: [0.008, 0.024], width: 0.0022 });
    return (u, v) => {
      const wu = u + tileFbm(u, v, 9, 9, 4, 400) * 0.035;
      const wv = v + tileFbm(u, v, 9, 9, 4, 410) * 0.035;
      tileWorley(wu, wv, 13, 13, 420, cell);
      const tuft = Math.sqrt(saturate(1 - cell.f1 * 1.1));
      const broad = tileFbm(u, v, 3, 3, 5, 440);
      const grassy = smoothstep(-0.3, 0.15, tileFbm(u, v, 5, 5, 4, 460));
      const blade = blades(u, v);
      const velvet = Math.max(tileFacets(wu, wv, 74, 74, 430, 1.4), tileFacets(wu, wv, 52, 52, 434, 1.4)) - 0.5;
      const height = 0.12 + tuft * 0.26 + blade.height * 0.42 * grassy + velvet * 0.2 * (1 - grassy * 0.7) + broad * 0.12;
      let color = mix3([0.034, 0.047, 0.017], [0.094, 0.112, 0.038], saturate(blade.tone * 0.75 * grassy + velvet * 0.5 + 0.2));
      color = mix3(color, [0.16, 0.142, 0.07], smoothstep(0.55, 1, blade.tone) * grassy * 0.5);
      color = mix3(color, [0.125, 0.112, 0.055], smoothstep(0.05, 0.5, broad) * 0.5);
      color = mix3(color, [0.04, 0.062, 0.03], smoothstep(0, 0.45, tileFbm(u, v, 6, 6, 4, 470)) * 0.55);
      return [height, ...scale3(color, 0.5 + 0.85 * saturate(height)), 0.95];
    };
  },
};
/** 林下腐土：泥土、落叶与零星碎石。 */
const soil = {
  relief: 0.035,
  cavity: 0.9,
  create() {
    const cell = {};
    return (u, v) => {
      const wu = u + tileFbm(u, v, 8, 8, 4, 520) * 0.03;
      const wv = v + tileFbm(u, v, 8, 8, 4, 521) * 0.03;
      const broad = tileFbm(u, v, 4, 4, 5, 500);
      const crumbs = tileFbm(u, v, 56, 56, 4, 510, 0.68);
      tileWorley(wu, wv, 22, 22, 530, cell);
      const stone = cell.id > 0.82 ? Math.sqrt(saturate(1 - cell.f1 * (2 + cell.id * 1.6))) : 0;
      const stoneTone = (cell.id * 53) % 1;
      const litter = Math.max(tileFacets(wu, wv, 62, 44, 540, 1.5), tileFacets(wu, wv, 40, 66, 544, 1.5));
      const cover = smoothstep(0.45, 0.8, litter) * smoothstep(-0.35, 0.2, tileFbm(u, v, 5, 5, 3, 550));
      const height = 0.3 + broad * 0.22 + crumbs * 0.13 + stone * 0.22 + cover * 0.16;
      let color = mix3([0.07, 0.05, 0.032], [0.135, 0.1, 0.064], saturate(0.5 + broad));
      color = mix3(color, mix3([0.19, 0.11, 0.045], [0.11, 0.105, 0.04], (litter * 17) % 1), cover * 0.7);
      color = mix3(color, mix3([0.15, 0.138, 0.118], [0.26, 0.235, 0.195], stoneTone), smoothstep(0.05, 0.4, stone));
      return [height, ...scale3(color, 0.82 + crumbs * 0.6), saturate(0.95 - stone * 0.12)];
    };
  },
};

export const NATURE = { cliff, rock, moss, soil };
