/** 依山而生的部分：贴崖栈道与悬壁寮、峰顶亭塔、天玦之巅，以及拴住悬山的巨链。 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { FLOATERS, RING, buildPillars, ringToWorld } from './layout.mjs';
import { acrossRing, alongCliff, aroundPillar, hangChain, sliceTrail, traceTrail } from './trails.mjs';

const CHAIN_SCALE = 3.1;
const CHAIN_PITCH = 1.2;

/** 悬壁寮的几种体量。 */
const HOUSES = {
  'cliff-loft': { width: 11, depth: 5.2, floors: 2, height: 3 },
  'cliff-tower': { width: 8, depth: 5.4, floors: 3, height: 2.9 },
  'cliff-cell': { width: 7.4, depth: 4.4, floors: 1, height: 2.9 },
  'cliff-hall': { width: 16, depth: 6, floors: 2, height: 3.5, style: 'celestial' },
};

/** 之字形登环天路：turns 为各折返点的环面坐标，houses 为每段沿途的悬壁寮。 */
const switchback = (id, turns, houses, face) =>
  houses.map((list, i) => ({ id: `${id}-${i}`, guide: acrossRing({ a: turns[i], b: turns[i + 1], face }), houses: list }));

/**
 * 崖居聚落：一条栈道串起数座悬壁寮。
 * houses 为 [沿程比例, 体量]；路线端点与桥、台地相接。
 */
const VILLAGES = [
  { id: 'library-spiral', guide: aroundPillar({ x: -226, z: 158, from: 20, to: 262, y: [158, 233] }), houses: [[0.14, 'cliff-hall'], [0.3, 'cliff-loft'], [0.46, 'cliff-tower'], [0.62, 'cliff-cell'], [0.8, 'cliff-loft']] },
  { id: 'west-tower', guide: aroundPillar({ x: -214, z: -2, from: 160, to: -40, y: [214, 262] }), houses: [[0.16, 'cliff-loft'], [0.36, 'cliff-tower'], [0.56, 'cliff-hall'], [0.78, 'cliff-cell']] },
  { id: 'bell-spiral', guide: aroundPillar({ x: 214, z: 142, from: 190, to: -10, y: [148, 199] }), houses: [[0.18, 'cliff-loft'], [0.4, 'cliff-hall'], [0.62, 'cliff-tower'], [0.82, 'cliff-cell']] },
  { id: 'east-tower', guide: aroundPillar({ x: 306, z: 44, from: 200, to: 10, y: [172, 224] }), houses: [[0.2, 'cliff-tower'], [0.42, 'cliff-loft'], [0.66, 'cliff-hall']] },
  // 归真殿台地正面：栈道自双瀑背后穿过
  { id: 'palace-west-face', guide: alongCliff({ a: [-92, 96, 150], b: [-19, 112, 150], outward: [-0.12, 1] }), houses: [[0.13, 'cliff-tower'], [0.86, 'cliff-hall']] },
  { id: 'palace-east-face', guide: alongCliff({ a: [92, 94, 150], b: [19, 110, 150], outward: [0.12, 1] }), houses: [[0.14, 'cliff-hall'], [0.84, 'cliff-loft']] },
  ...switchback('ring-west', [[-216, -62], [-138, -34], [-214, -4], [-130, 26], [-206, 58], [-112, 94], [-178, 126], [-90, 172], [10, 200]], [
    [[0.48, 'cliff-cell'], [0.93, 'cliff-tower']],
    [[0.45, 'cliff-loft'], [0.92, 'cliff-hall']],
    [[0.5, 'cliff-cell'], [0.93, 'cliff-loft']],
    [[0.9, 'cliff-tower']],
    [[0.42, 'cliff-loft'], [0.93, 'cliff-hall']],
    [[0.88, 'cliff-cell']],
    [[0.5, 'cliff-tower'], [0.92, 'cliff-loft']],
    [[0.5, 'cliff-cell'], [0.94, 'cliff-tower']],
  ]),
  ...switchback('ring-east', [[188, -36], [222, -18], [186, 8], [220, 34], [178, 62], [206, 86], [160, 112]], [
    [[0.5, 'cliff-cell']], [[0.8, 'cliff-tower']], [[0.82, 'cliff-loft']], [[0.8, 'cliff-hall']], [[0.8, 'cliff-cell']], [[0.8, 'cliff-tower']],
  ]),
  ...switchback('ring-north', [[-208, 10], [-134, 40], [-196, 76], [-104, 112]], [
    [[0.3, 'cliff-loft'], [0.9, 'cliff-hall']], [[0.85, 'cliff-tower']], [[0.4, 'cliff-cell'], [0.9, 'cliff-loft']],
  ], -1),
  { id: 'north-west', guide: aroundPillar({ x: -242, z: -70, from: 60, to: 190, y: [262, 312] }), houses: [[0.22, 'cliff-tower'], [0.5, 'cliff-loft'], [0.78, 'cliff-cell']] },
  { id: 'north-east', guide: aroundPillar({ x: 252, z: -168, from: 170, to: 30, y: [248, 300] }), houses: [[0.2, 'cliff-loft'], [0.5, 'cliff-hall'], [0.8, 'cliff-cell']] },
];

function cliffVillages(town, surface) {
  for (const [name, params] of Object.entries(HOUSES)) {
    town.define(name, 'cliffHouse', params, { reach: [95, 420], light: { y: params.height * params.floors * 0.5, reach: 13 + params.width * 0.4, power: 0.9 }, clear: params.width * 0.7 });
  }
  for (const { id, guide, houses } of VILLAGES) {
    const trail = traceTrail(surface, guide);
    const last = trail.points.length - 1;
    let start = 0;
    const emit = (from, to, part) => {
      if (to - from < 3) return;
      town.layOut(`trail-${id}-${part}`, 'plankRoad', sliceTrail(trail, from, to), { reach: [75, 300] });
    };
    houses.forEach(([t, house], k) => {
      const i = Math.round(t * last);
      const { width } = HOUSES[house];
      const span = Math.round((width / 2 + 0.6) / 2.4);
      const [nx, nz] = trail.normals[i];
      const p = trail.points[i];
      // 屋身后墙抵住岩壁：以路线到岩壁的距离回退
      const setback = Math.min(3, trail.inner[i] - 0.7) - 1.2;
      town.place(house, [p[0] - nx * setback, p[1] + 0.06, p[2] - nz * setback], { yaw: Math.atan2(nx, nz) });
      emit(start, Math.max(0, i - span), k);
      start = Math.min(last, i + span);
    });
    emit(start, last, houses.length);
    trail.points.forEach((p, i) => i % 2 === 0 && town.clear(p, 3.4));
  }
}

/** 台顶最平坦的一处：在半径内试探多个落脚点，返回 { position, relief }。 */
function flattestSpot(surface, { x, z, top, r }, half) {
  let best = null;
  const span = Math.max(0, r * 0.55);
  for (let i = 0; i < 24; i++) {
    const a = i * 2.39996;
    const d = Math.sqrt(i / 24) * span;
    const [cx, cz] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
    const heights = [];
    for (const u of [-1, -0.5, 0, 0.5, 1]) for (const w of [-1, -0.5, 0, 0.5, 1]) heights.push(surface.heightAt(cx + u * half, cz + w * half, top + 14, top * 0.55) ?? 0);
    heights.sort((p, q) => p - q);
    const relief = heights[22] - heights[2];
    const high = heights[21];
    const score = relief + d * 0.08;
    if (!best || score < best.score) best = { score, relief, position: [cx, high, cz] };
  }
  return best;
}

/** 峰顶亭塔：优先选择高而窄的石柱，越险越好。 */
function summitShrines(town, surface, rng) {
  town.define('spire-pagoda', 'tower', { sides: 6, apothem: 3, storeys: 4, height: 3, shrink: 0.9, settle: 0.95, base: 0.9, footing: 7, bays: [1], spire: 0.5, terraceMargin: 1.2, tiers: 1, style: 'malachite', curve: 1.5 }, {
    reach: [90, 420], light: { y: 7, reach: 14, power: 0.8 }, clear: 5.5,
  });
  town.define('summit-hall', 'hermitage', { width: 10, depth: 6, style: 'celestial', footing: 7 }, { reach: [95, 420], light: { y: 2.6, reach: 15, power: 0.8 }, clear: 8 });
  const kinds = [['pavilion-hex', 3.8], ['spire-pagoda', 4], ['pavilion-grand', 4.4], ['summit-hall', 5.4], ['pavilion-square', 3.4]];
  const taken = [[-226, 158], [214, 142]];
  const candidates = buildPillars()
    .filter((p) => p.style !== 'massif' && p.r >= 8.5 && p.top > 30)
    .sort((a, b) => b.top / b.r - a.top / a.r + (b.top - a.top) * 0.02);
  let placed = 0;
  for (const pillar of candidates) {
    if (placed >= 34) break;
    if (taken.some(([x, z]) => Math.hypot(x - pillar.x, z - pillar.z) < 46)) continue;
    const options = kinds.filter(([, half]) => half < pillar.r * 0.72);
    if (!options.length) continue;
    const [name, half] = options[(placed * 3 + 1) % options.length];
    const spot = flattestSpot(surface, pillar, half);
    if (!spot || spot.relief > 4.2) continue;
    const [x, y, z] = spot.position;
    // 正门朝向岛心或海湾
    const yaw = Math.atan2(-x * 0.6, 260 - z) + rng.range(-0.3, 0.3);
    town.place(name, [x, y - 0.35, z], { yaw });
    taken.push([pillar.x, pillar.z]);
    placed++;
  }
}

/** 天玦之巅：缺月台与摘星亭，分踞断口两端。 */
function ringSummit(town, surface) {
  town.define('star-tower', 'tower', { sides: 8, apothem: 4.2, storeys: 3, height: 3.8, shrink: 0.88, settle: 0.95, base: 1.2, footing: 9, bays: [1], spire: 0.7, terraceMargin: 2.4, curve: 1.5, title: '缺月台' }, {
    reach: [110, 560], light: { y: 8, reach: 18, power: 0.9 }, clear: 8,
  });
  const summit = (deg, half, name) => {
    const a = (deg * Math.PI) / 180;
    const [x, , z] = ringToWorld(Math.cos(a) * 196, Math.sin(a) * 196);
    const spot = flattestSpot(surface, { x, z, top: 510, r: 16 }, half);
    town.place(name, [spot.position[0], spot.position[1] - 0.6, spot.position[2]], { yaw: RING.yaw });
    return spot.position;
  };
  summit(84, 5.5, 'star-tower');
  summit(97, 4.4, 'pavilion-grand');
  summit(112, 4.4, 'summit-hall');
  summit(34, 4, 'pavilion-hex');
}

/** 巨链：两端没入岩体，链环交替翻转。 */
function anchorChains(town, surface) {
  town.define('chain-link', 'chainLink', {}, { reach: [70, 260] });
  const floater = (id) => FLOATERS.find((f) => f.id === id);
  const CHAINS = [
    ['observatory', [-404, 190, 96]], ['observatory', [-288, 168, 232]], ['observatory', [-240, 214, 160]], ['observatory', [-362, 290, -22]],
    ['alchemy', [306, 226, 44]], ['alchemy', [392, 134, 118]], ['alchemy', [222, 188, 146]],
    ['sword', [252, 318, -168]], ['sword', [344, 186, -196]], ['crane', [-262, 298, -206]], ['crane', [-196, 150, -342]],
    ['isle-a', [306, 236, 44]], ['isle-f', [-176, 208, -20]],
  ];
  const axis = new Vector3();
  const turn = new Matrix4();
  for (const [id, target] of CHAINS) {
    const f = floater(id);
    const toward = new Vector3(target[0] - f.x, 0, target[2] - f.z).normalize();
    const from = [f.x + toward.x * f.r * 1.5, f.y - f.depth * 0.14, f.z + toward.z * f.r * 1.5];
    const reach = surface.cast(from, [-toward.x, 0, -toward.z], f.r * 1.5);
    const start = reach === null ? [f.x, f.y - f.depth * 0.3, f.z] : [from[0] - toward.x * (reach + 2), from[1], from[2] - toward.z * (reach + 2)];
    const away = new Vector3(start[0] - target[0], 0, start[2] - target[2]).normalize();
    const outside = [target[0] + away.x * 60, target[1], target[2] + away.z * 60];
    const hit = surface.cast(outside, [-away.x, 0, -away.z], 90);
    const end = hit === null ? target : [outside[0] - away.x * (hit + 2), target[1], outside[2] - away.z * (hit + 2)];
    const points = hangChain(start, end, 0.07, CHAIN_PITCH * CHAIN_SCALE);
    points.slice(0, -1).forEach((p, i) => {
      const q = points[i + 1];
      axis.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
      const side = new Vector3().crossVectors(axis, new Vector3(0, 1, 0)).normalize();
      const up = new Vector3().crossVectors(side, axis);
      // 相邻链环互成直角，basis 保持右手系
      if (i % 2) turn.makeBasis(axis, up, side);
      else turn.makeBasis(axis, side, up.negate());
      town.place('chain-link', p.map((c, a) => (c + q[a]) / 2), { quaternion: new Quaternion().setFromRotationMatrix(turn), scale: CHAIN_SCALE });
    });
  }
}

export function buildWilds(town, surface, rng) {
  cliffVillages(town, surface);
  summitShrines(town, surface, rng);
  ringSummit(town, surface);
  anchorChains(town, surface);
}
