/**
 * 世界布局：全岛的地貌骨架与建筑场地。
 * 坐标单位为米，x 东 / y 上 / z 南，海平面 y = 0，正南为主视角方向。
 */
import { createRng } from '../lib/math.mjs';

const RAD = Math.PI / 180;

export const BOUNDS = { min: [-576, -14, -512], max: [576, 560, 640] };

/** 天玦：外圆与内圆偏心，形成西厚东薄的新月；gap 为崩断的角区间。 */
export const RING = {
  center: [-24, 260, -78],
  yaw: 14 * RAD,
  outer: 228,
  inner: 152,
  innerOffset: [29, 14],
  depth: [37, 23],
  gap: [41 * RAD, 77 * RAD],
};

/** 石环平面坐标 (u 横向, v 纵向, w 法向) → 世界坐标。 */
export function ringToWorld(u, v, w = 0) {
  const [cx, cy, cz] = RING.center;
  const c = Math.cos(RING.yaw);
  const s = Math.sin(RING.yaw);
  return [cx + u * c + w * s, cy + v, cz - u * s + w * c];
}

/**
 * 手工布置的主峰。style 决定轮廓：
 * tower 方正敦实 / needle 纤细束腰 / cap 顶部外挑 / wall 扁长石墙 / massif 台地
 */
const HERO_PILLARS = [
  // 环下台地：归真殿的基座
  { x: 0, z: 2, top: 128, r: 76, style: 'massif' },
  { x: -90, z: -50, top: 136, r: 60, style: 'massif' },
  { x: -86, z: 14, top: 131, r: 42, style: 'massif' },
  { x: 90, z: -44, top: 132, r: 54, style: 'massif' },
  { x: 86, z: 14, top: 129, r: 40, style: 'massif' },
  { x: 4, z: -100, top: 127, r: 70, style: 'massif' },
  { x: -176, z: -46, top: 218, r: 38, style: 'tower', satellites: 6 },
  { x: -214, z: -2, top: 286, r: 24, style: 'tower', satellites: 5 },
  { x: -242, z: -70, top: 356, r: 27, style: 'tower', satellites: 6 },
  { x: -200, z: -122, top: 284, r: 27, style: 'tower', satellites: 5 },
  { x: 196, z: -86, top: 202, r: 32, style: 'tower', satellites: 6 },
  { x: 168, z: -28, top: 158, r: 22, style: 'tower', satellites: 4 },

  // 中轴石脊
  { x: 0, z: 190, top: 92, r: 35, style: 'massif' },
  { x: -3, z: 252, top: 64, r: 20, style: 'massif' },
  { x: 2, z: 322, top: 36, r: 32, style: 'massif' },
  { x: 0, z: 407, top: 6, r: 33, style: 'massif' },

  // 西翼：藏经峰与针峰
  { x: -226, z: 158, top: 238, r: 28, style: 'tower', satellites: 7 },
  { x: -318, z: 72, top: 272, r: 21, style: 'cap', satellites: 5 },
  { x: -362, z: -22, top: 330, r: 19, style: 'needle', satellites: 6 },
  { x: -300, z: 8, top: 232, r: 15, style: 'needle', satellites: 4 },
  { x: -288, z: 232, top: 184, r: 18, style: 'cap', satellites: 5 },
  { x: -404, z: 96, top: 206, r: 20, style: 'tower', satellites: 6 },
  { x: -166, z: 252, top: 122, r: 17, style: 'tower', satellites: 4 },
  { x: -258, z: 92, top: 210, r: 13, style: 'needle', satellites: 3 },
  { x: -362, z: 190, top: 152, r: 16, style: 'tower', satellites: 5 },

  // 东翼：听松峰、丹霞峰
  { x: 214, z: 142, top: 204, r: 24, style: 'cap', satellites: 7 },
  { x: 306, z: 44, top: 246, r: 23, style: 'tower', satellites: 6 },
  { x: 262, z: -34, top: 312, r: 17, style: 'needle', satellites: 6 },
  { x: 372, z: -36, top: 222, r: 19, style: 'tower', satellites: 6 },
  { x: 292, z: 216, top: 164, r: 16, style: 'needle', satellites: 5 },
  { x: 392, z: 118, top: 152, r: 20, style: 'cap', satellites: 5 },
  { x: 172, z: 240, top: 108, r: 16, style: 'tower', satellites: 4 },
  { x: 250, z: 84, top: 176, r: 12, style: 'needle', satellites: 3 },

  // 北屏：透过石环可见的远峰，正北留低以透天光
  { x: -118, z: -262, top: 236, r: 25, style: 'tower', satellites: 6 },
  { x: -26, z: -318, top: 168, r: 21, style: 'cap', satellites: 5 },
  { x: 78, z: -268, top: 182, r: 18, style: 'needle', satellites: 5 },
  { x: 168, z: -226, top: 262, r: 24, style: 'tower', satellites: 6 },
  { x: 252, z: -168, top: 344, r: 21, style: 'cap', satellites: 6 },
  { x: -262, z: -206, top: 324, r: 23, style: 'needle', satellites: 6 },
  { x: -336, z: -136, top: 254, r: 21, style: 'tower', satellites: 6 },
  { x: 344, z: -196, top: 206, r: 19, style: 'tower', satellites: 5 },
  { x: -196, z: -342, top: 168, r: 20, style: 'cap', satellites: 5 },
  { x: 196, z: -350, top: 148, r: 18, style: 'tower', satellites: 4 },
];

/** 海蚀柱：散布在外海，把岛的轮廓打散进海里。 */
const SEA_STACKS = [
  { x: -226, z: 452, top: 74, r: 14, style: 'cap' },
  { x: -262, z: 486, top: 42, r: 10, style: 'needle' },
  { x: 196, z: 432, top: 66, r: 14, style: 'needle' },
  { x: 236, z: 470, top: 34, r: 11, style: 'cap' },
  { x: 118, z: 372, top: 48, r: 10, style: 'needle' },
  { x: -104, z: 336, top: 58, r: 11, style: 'needle' },
  { x: 92, z: 268, top: 44, r: 9, style: 'cap' },
  { x: -78, z: 262, top: 36, r: 8, style: 'tower' },
  { x: 286, z: 408, top: 52, r: 12, style: 'tower' },
  { x: -478, z: 272, top: 88, r: 16, style: 'needle' },
  { x: -508, z: 236, top: 38, r: 11, style: 'cap' },
  { x: -436, z: 338, top: 46, r: 12, style: 'tower' },
  { x: 470, z: 246, top: 78, r: 15, style: 'cap' },
  { x: 504, z: 214, top: 34, r: 9, style: 'needle' },
  { x: 518, z: -72, top: 92, r: 15, style: 'needle' },
  { x: -522, z: -88, top: 82, r: 15, style: 'cap' },
  { x: 462, z: -286, top: 96, r: 17, style: 'needle' },
  { x: -446, z: -296, top: 108, r: 18, style: 'tower' },
  { x: 46, z: -462, top: 76, r: 15, style: 'cap' },
  { x: -70, z: -448, top: 46, r: 12, style: 'needle' },
];

/** 天然石桥：a、b 为两端桥面高度点，rise 为拱高；deck 为可行走路面的半宽。 */
export const ARCHES = [
  { id: 'duchen', a: [0, 92, 171], b: [0, 126, 60], rise: 5, width: [9.5, 17], thick: [11, 24], deck: 4.2 },
  { id: 'west-sky', a: [-244, 236, 140], b: [-310, 250, 84], rise: 15, width: [9, 16], thick: [10, 22], deck: 2.6 },
  { id: 'west-ring', a: [-308, 252, 58], b: [-222, 270, -30], rise: 22, width: [10, 19], thick: [12, 26], deck: 2.6 },
  { id: 'east-sky', a: [226, 203, 124], b: [298, 226, 58], rise: 17, width: [8, 14], thick: [9, 20], deck: 2.6 },
  { id: 'east-ring', a: [196, 176, -60], b: [300, 206, 26], rise: 20, width: [11, 20], thick: [13, 28], deck: 2.6 },
  { id: 'north-sky', a: [172, 226, -218], b: [250, 262, -174], rise: 14, width: [8, 13], thick: [9, 18] },
  { id: 'north-west', a: [-250, 214, -196], b: [-136, 206, -254], rise: 24, width: [9, 16], thick: [11, 24] },
];

/** 海蚀门：站在门外海面，恰能从门洞里看见完整的天玦。 */
export const SEA_GATE = {
  center: [-126, 0, 512],
  yaw: 13 * RAD,
  halfWidth: 60,
  height: 108,
  depth: 21,
  openHalfWidth: 34,
  openHeight: 82,
};

/** 悬山：y 为台面高度，depth 为山根垂下的深度；spires 为台上石柱 [方位角, 径向比例, 半径, 高度]。 */
export const FLOATERS = [
  {
    id: 'observatory', x: -356, y: 366, z: 176, r: 70, depth: 146, seed: 11,
    spires: [[150, 0.78, 13, 78], [185, 0.7, 10, 52], [118, 0.82, 9, 38], [232, 0.82, 8, 30]],
  },
  {
    id: 'alchemy', x: 362, y: 312, z: 156, r: 60, depth: 124, seed: 23,
    spires: [[-40, 0.76, 12, 64], [-8, 0.82, 8, 36], [-78, 0.8, 9, 44]],
  },
  {
    id: 'sword', x: 268, y: 428, z: -262, r: 46, depth: 108, seed: 37,
    spires: [[-120, 0.74, 9, 54], [-70, 0.8, 7, 30]],
  },
  { id: 'crane', x: -236, y: 462, z: -272, r: 38, depth: 96, seed: 41, spires: [[200, 0.72, 8, 42]] },
  { id: 'isle-a', x: 306, y: 392, z: 22, r: 21, depth: 58, seed: 53, spires: [[40, 0.4, 7, 22]] },
  { id: 'isle-b', x: 268, y: 258, z: 268, r: 17, depth: 46, seed: 59 },
  { id: 'isle-c', x: -286, y: 312, z: 264, r: 19, depth: 52, seed: 61, spires: [[120, 0.45, 6, 20]] },
  { id: 'isle-d', x: -424, y: 296, z: 62, r: 15, depth: 44, seed: 67 },
  { id: 'isle-e', x: 420, y: 252, z: 38, r: 14, depth: 40, seed: 71 },
  { id: 'isle-f', x: -150, y: 372, z: 92, r: 12, depth: 36, seed: 73 },
];

/** 断环碎片：沿断口弧线向外、向上飘散（deg 环角，dr 径向外移，dw 法向偏移，size 半径）。 */
const shard = (deg, dr, dw, size, seed, lift = 0) => ({ deg, dr, dw, size, seed, lift });
export const SHARDS = [
  shard(48.5, 8, 4, 18, 101),
  shard(58.5, 30, -8, 23, 103, 6),
  shard(69, 20, 7, 17, 107, 12),
  shard(52, 68, 16, 13, 109, 10),
  shard(63, 86, -16, 16, 113, 20),
  shard(74, 66, -4, 11, 127, 22),
  shard(47, 108, 6, 8, 131, 26),
  shard(57, 132, 20, 10, 137, 38),
  shard(68, 126, 10, 9, 139, 46),
  shard(79, 98, 14, 7, 149, 44),
  shard(62, 178, -6, 6, 151, 66),
];

/** 建筑场地：在岩体上凿出的平整台面。 */
export const PADS = [
  { id: 'palace', x: 0, z: -22, y: 126, hx: 62, hz: 74, yaw: 0, depth: 34, clear: 90 },
  { id: 'palace-west', x: -86, z: 16, y: 130, hx: 22, hz: 24, yaw: 0, depth: 28, clear: 50 },
  { id: 'palace-east', x: 86, z: 14, y: 128, hx: 21, hz: 23, yaw: 0, depth: 28, clear: 50 },
  { id: 'mid-terrace', x: 0, z: 190, y: 92, hx: 25, hz: 19, yaw: 0, depth: 24, clear: 50 },
  { id: 'landing', x: -2, z: 254, y: 64, hx: 12, hz: 7, yaw: 0, depth: 16, clear: 40 },
  { id: 'gate', x: 2, z: 322, y: 36, hx: 23, hz: 20, yaw: 0, depth: 20, clear: 50 },
  { id: 'harbor', x: 0, z: 412, y: 5, hx: 30, hz: 21, yaw: 0, depth: 14, clear: 40 },
  { id: 'library', x: -226, z: 158, y: 236, hx: 19, hz: 19, yaw: 22 * RAD, depth: 26, clear: 90 },
  { id: 'bell', x: 214, z: 142, y: 203, hx: 14, hz: 14, yaw: -24 * RAD, depth: 20, clear: 50 },
  { id: 'observatory', x: -352, z: 182, y: 366, hx: 27, hz: 27, yaw: 30 * RAD, depth: 20, clear: 70 },
  { id: 'alchemy', x: 358, z: 160, y: 312, hx: 25, hz: 23, yaw: -34 * RAD, depth: 20, clear: 70 },
  { id: 'sword', x: 270, z: -256, y: 428, hx: 20, hz: 20, yaw: 40 * RAD, depth: 16, clear: 70 },
  { id: 'crane', x: -234, z: -268, y: 462, hx: 15, hz: 15, yaw: -35 * RAD, depth: 14, clear: 60 },
];

/** 石脊：承托石阶的斜脊，脊面即石阶的坡线。 */
export const RIDGES = [
  { id: 'stair-upper', a: [0, 92, 208], b: [-2, 64, 248], width: 9, deck: 4.6 },
  { id: 'stair-middle', a: [-2, 64, 260], b: [2, 36, 303], width: 9, deck: 4.6 },
  { id: 'stair-lower', a: [2, 36, 341], b: [0, 5, 392], width: 10, deck: 5 },
];

const STYLE_SHRINK = { tower: 0.58, needle: 0.66, cap: 0.55, wall: 0.5 };

/** 主峰周围的伴生石柱：贴着母体、高低错落，形成峰丛而非孤柱。 */
function growSatellites(heroes, rng) {
  const result = [];
  for (const hero of heroes) {
    for (let i = 0; i < (hero.satellites ?? 0); i++) {
      const angle = (i / hero.satellites) * Math.PI * 2 + rng.range(-0.45, 0.45);
      const r = Math.max(5.5, hero.r * rng.range(0.3, STYLE_SHRINK[hero.style]));
      const dist = hero.r * rng.range(0.95, 1.15) + r * rng.range(0.4, 1.5);
      result.push({
        x: hero.x + Math.cos(angle) * dist,
        z: hero.z + Math.sin(angle) * dist,
        top: hero.top * rng.range(0.32, 0.9),
        r,
        style: rng.pick(['tower', 'needle', 'needle', 'cap']),
      });
    }
  }
  return result;
}

/** 各区域允许的峰高上限：为正面视线、石环窗口和中轴海湾让路。 */
function heightLimit(x, z) {
  const r = Math.hypot(x, z * 1.04);
  const coast = Math.max(0, 1 - r / 486);
  let limit = 60 + 300 * Math.min(1, coast * 2.2);
  if (z > 40 && Math.abs(x) < 190) limit = Math.min(limit, 34 + Math.abs(x) * 0.5);
  if (z < -120 && Math.abs(x - 40) < 140) limit = Math.min(limit, 172);
  return limit;
}

const inMainAxis = (x, z) => Math.abs(x) < 62 && z > 40;
const inPalace = (x, z) => Math.abs(x) < 136 && z > -170 && z < 84;

/** 在剩余空地上散布次级石柱，密度向岛心升高。 */
function scatterPillars(existing, rng, count) {
  const result = [];
  for (let attempt = 0; result.length < count && attempt < count * 60; attempt++) {
    const x = rng.range(-470, 470);
    const z = rng.range(-440, 440);
    const r = Math.hypot(x, z * 1.04);
    if (r > 470 || inMainAxis(x, z) || inPalace(x, z)) continue;
    if (rng() > 0.35 + 0.65 * (1 - r / 470)) continue;
    const radius = rng.range(6, 16.5) * (r > 380 ? 0.85 : 1);
    const crowd = [...existing, ...result].some(
      (p) => Math.hypot(p.x - x, p.z - z) < (p.r + radius) * 0.95 + 3,
    );
    if (crowd) continue;
    const limit = heightLimit(x, z);
    const top = Math.max(24, limit * (0.26 + 0.74 * Math.pow(rng(), 1.3)));
    const slender = top / radius > 11;
    result.push({ x, z, top, r: radius, style: slender ? 'needle' : rng.pick(['tower', 'tower', 'cap', 'wall']) });
  }
  return result;
}

export function buildPillars(seed = 7) {
  const rng = createRng(seed);
  const heroes = [...HERO_PILLARS, ...SEA_STACKS];
  const satellites = growSatellites(HERO_PILLARS, rng).filter((p) => !inMainAxis(p.x, p.z) && !inPalace(p.x, p.z));
  const scattered = scatterPillars([...heroes, ...satellites], rng, 120);
  return [...heroes, ...satellites, ...scattered].map((p, i) => ({ ...p, seed: i + 1 }));
}
