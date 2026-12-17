/**
 * 草木名录与生境。
 * variants 为建模参数（kind 见 flora/species.mjs），reach 为各级细节的切换距离，hide 为隐去距离；
 * cell 为剔除簇的边长，shadow 为假则不投影；
 * suits(s) 给出某处岩面的适宜度 0..1，s 含位置 x y z、法线 nx ny nz，以及烘焙的
 * open 天光、convex 凸度、green 苔草、jade 玉髓；spacing 为株距（米）；
 * crown 为 [树冠中心高, 半径]，用来排除会撞进岩体的落点；cliff 表示自崖壁横生。
 */
import { smoothstep } from '../lib/math.mjs';
import { fbm3 } from '../lib/noise.mjs';

const patches = (scale, seed) => (s) => fbm3(s.x * scale + seed, s.y * scale, s.z * scale, 2);
const near = (s, spots) => Math.max(...spots.map(([x, y, z, r]) => smoothstep(r, r * 0.45, Math.hypot(s.x - x, (s.y - y) * 1.4, s.z - z))));
const flat = (s, lo = 0.62, hi = 0.86) => smoothstep(lo, hi, s.ny);
const soil = (s) => smoothstep(0.16, 0.5, s.green) * (1 - s.jade);
const steep = (s) => smoothstep(0.52, 0.34, s.ny) * smoothstep(-0.25, -0.05, s.ny);

const groves = { maple: patches(0.011, 31), blossom: patches(0.012, 67), bamboo: patches(0.013, 91), cedar: patches(0.01, 13), heath: patches(0.03, 45) };

/** 点景花木的着意之处 [x, y, z, 半径]。 */
const MAPLE_SPOTS = [[214, 204, 142, 42], [358, 312, 156, 66], [-86, 130, 16, 60], [90, 92, 200, 70], [306, 246, 44, 40], [-230, 210, 150, 60], [60, 30, 340, 60]];
const BLOSSOM_SPOTS = [[0, 126, 70, 70], [-236, 462, -272, 44], [0, 20, 380, 70], [-356, 366, 176, 72], [84, 128, 14, 60], [0, 92, 190, 46], [-120, 60, 120, 80]];

export const FLORA = {
  pine: {
    variants: [
      ['pine', { seed: 3, height: 9.5, spread: 4.2, tiers: 7 }],
      ['pine', { seed: 14, height: 7.6, spread: 4.4, tiers: 5, lean: 0.34, greeting: 1.55 }],
      ['pine', { seed: 27, height: 11.5, spread: 3.9, tiers: 8, lean: 0.08, twist: 1.4, bare: 0.42 }],
      ['pine', { seed: 41, height: 6.2, spread: 3.6, tiers: 5, lean: 0.2, twist: 1.8, bare: 0.28 }],
    ],
    reach: [55, 190, 420], count: 5600, spacing: 5, scale: [0.42, 1.05], crown: [5, 2.4], sink: 0.1,
    suits: (s) => flat(s, 0.5, 0.8) * soil(s) * smoothstep(18, 70, s.y) * (0.35 + s.convex),
  },
  'cliff-pine': {
    variants: [
      ['pine', { seed: 8, height: 7.5, spread: 2.9, tiers: 5, cliff: true }],
      ['pine', { seed: 19, height: 6, spread: 2.6, tiers: 4, cliff: true, bare: 0.3 }],
    ],
    reach: [55, 190, 420], count: 2400, spacing: 8, scale: [0.4, 1.1], crown: [2.2, 1.8], cliff: true,
    suits: (s) => steep(s) * smoothstep(0.46, 0.62, s.convex) * smoothstep(18, 50, s.y) * (1 - s.jade) * smoothstep(0.2, 0.6, s.open),
  },
  broadleaf: {
    variants: [
      ['broadleaf', { seed: 5, height: 9.5, radius: 3.7, clumps: 12, tint: [0.105, 0.19, 0.04] }],
      ['broadleaf', { seed: 16, height: 8, radius: 3.9, clumps: 10, tint: [0.14, 0.21, 0.045], bole: 0.26 }],
      ['broadleaf', { seed: 29, height: 11.5, radius: 3.4, clumps: 13, tint: [0.08, 0.16, 0.045], bole: 0.3 }],
    ],
    reach: [55, 180, 420], count: 4200, spacing: 5.4, scale: [0.45, 1], crown: [5.4, 2.6],
    suits: (s) => flat(s) * soil(s) * smoothstep(5, 14, s.y) * smoothstep(150, 70, s.y) * smoothstep(0.3, 0.7, s.open),
  },
  maple: {
    variants: [
      ['broadleaf', { seed: 33, height: 8.4, radius: 3.5, clumps: 11, layer: 'maple', tint: [0.5, 0.085, 0.032], bole: 0.28 }],
      ['broadleaf', { seed: 46, height: 7, radius: 3.2, clumps: 10, layer: 'maple', tint: [0.6, 0.2, 0.045], bole: 0.3, lean: 0.16 }],
    ],
    reach: [55, 190, 420], count: 640, spacing: 5.2, scale: [0.5, 0.95], crown: [4.6, 2.2],
    suits: (s) => flat(s, 0.55, 0.8) * soil(s) * smoothstep(8, 20, s.y) * Math.max(near(s, MAPLE_SPOTS), smoothstep(0.2, 0.36, groves.maple(s)) * 0.25),
  },
  blossom: {
    variants: [
      ['broadleaf', { seed: 52, height: 6.4, radius: 3.3, clumps: 10, layer: 'blossom', tint: [1, 0.94, 0.95], bole: 0.28, bark: [0.5, 0.42, 0.42], lean: 0.14 }],
      ['broadleaf', { seed: 63, height: 5.2, radius: 2.9, clumps: 8, layer: 'blossom', tint: [1, 0.8, 0.84], bole: 0.3, bark: [0.5, 0.42, 0.42], lean: 0.24 }],
    ],
    reach: [55, 190, 420], count: 760, spacing: 4.8, scale: [0.55, 1], crown: [3.8, 2],
    suits: (s) => flat(s, 0.55, 0.8) * soil(s) * smoothstep(6, 14, s.y) * Math.max(near(s, BLOSSOM_SPOTS), smoothstep(0.22, 0.38, groves.blossom(s)) * 0.3),
  },
  ginkgo: {
    variants: [['broadleaf', { seed: 71, height: 12, radius: 3.4, clumps: 13, tint: [0.66, 0.42, 0.065], bole: 0.24, lean: 0.02, twist: 0.2 }]],
    reach: [60, 200, 420], count: 120, spacing: 6, scale: [0.6, 1], crown: [6.4, 2.6],
    suits: (s) => flat(s) * soil(s) * near(s, [[86, 130, 0, 70], [-100, 130, -20, 80], [10, 36, 330, 60], [-300, 60, 120, 60]]),
  },
  cedar: {
    variants: [
      ['conifer', { seed: 81, height: 14, spread: 2.7 }],
      ['conifer', { seed: 92, height: 11, spread: 2.5, tint: [0.9, 1, 1.1] }],
    ],
    reach: [55, 200, 420], count: 3600, spacing: 4.4, scale: [0.42, 1.05], crown: [6, 1.8],
    suits: (s) => flat(s, 0.55, 0.8) * soil(s) * smoothstep(6, 18, s.y) * smoothstep(0.02, 0.22, groves.cedar(s)) * smoothstep(240, 110, s.y),
  },
  bamboo: {
    variants: [
      ['bambooClump', { seed: 7, height: 9.5 }],
      ['bambooClump', { seed: 18, height: 7.6, culms: 10, radius: 1.5 }],
    ],
    reach: [45, 150, 420], count: 900, spacing: 3.2, scale: [0.6, 1], crown: [5, 1.5],
    suits: (s) => flat(s) * soil(s) * smoothstep(7, 14, s.y) * Math.max(smoothstep(0.2, 0.32, groves.bamboo(s)), near(s, [[-226, 238, 158, 34], [70, 128, 34, 34]])),
  },
  shrub: {
    variants: [
      ['shrub', { seed: 12, height: 1.6, radius: 1.5 }],
      ['shrub', { seed: 24, height: 1.1, radius: 1.3, tint: [0.16, 0.21, 0.05] }],
      ['shrub', { seed: 36, height: 2.1, radius: 1.5, tint: [0.085, 0.14, 0.045] }],
    ],
    reach: [32, 95], hide: 420, count: 15000, spacing: 1.9, scale: [0.5, 1.25],
    suits: (s) => flat(s, 0.34, 0.66) * smoothstep(0.1, 0.4, s.green) * (1 - s.jade) * smoothstep(4, 9, s.y) * (0.5 + s.convex * 0.6),
  },
  azalea: {
    variants: [['shrub', { seed: 48, height: 1.3, radius: 1.3, layer: 'blossom', tint: [0.8, 0.27, 0.42] }]],
    reach: [32, 95], hide: 420, count: 1500, spacing: 2, scale: [0.5, 1.1],
    suits: (s) => flat(s, 0.4, 0.7) * smoothstep(0.1, 0.4, s.green) * (1 - s.jade) * smoothstep(8, 16, s.y) * smoothstep(0.14, 0.3, groves.heath(s)),
  },
  vine: {
    variants: [
      ['vine', { seed: 4, drop: 4.2 }],
      ['vine', { seed: 9, drop: 6.5, width: 3.2, tint: [0.1, 0.17, 0.045] }],
    ],
    reach: [35, 110], hide: 480, count: 3600, spacing: 3.4, scale: [0.6, 1.3], cliff: true,
    suits: (s) => smoothstep(0.42, 0.2, Math.abs(s.ny - 0.06)) * smoothstep(0.5, 0.64, s.convex) * smoothstep(0.02, 0.3, s.green) * (1 - s.jade) * smoothstep(10, 24, s.y),
  },
  grass: {
    variants: [
      ['grassTuft', { seed: 2, height: 0.8 }],
      ['grassTuft', { seed: 6, height: 0.55, radius: 0.7, tint: [0.12, 0.18, 0.045] }],
      ['grassTuft', { seed: 10, height: 1.15, radius: 0.5, tint: [0.28, 0.25, 0.09] }],
    ],
    reach: [18, 45], hide: 120, cell: 40, shadow: false, count: 30000, spacing: 0.7, scale: [0.6, 1.2],
    suits: (s) => flat(s, 0.6, 0.85) * smoothstep(0.2, 0.5, s.green) * (1 - s.jade) * smoothstep(4, 8, s.y) * (0.15 + near(s, [[0, 126, 0, 150], [0, 60, 260, 130], [-226, 236, 158, 40], [214, 204, 142, 40], [-352, 366, 182, 72], [358, 312, 160, 66], [270, 428, -256, 50], [-234, 462, -268, 46]])),
  },
};