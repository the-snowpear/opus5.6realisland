/** 宗门生机：弟子、舟船、御剑者、鹤群与香烟炉火。 */
import { CatmullRomCurve3, Vector3 } from 'three';
import { ARCHES, FLOATERS, PADS, RIDGES, ringToWorld } from './layout.mjs';
import { anchor } from './registry.mjs';
import { deckHeight } from '../terrain/sites.mjs';

const SPACING = 8;
const pad = (id) => anchor(PADS.find((p) => p.id === id));
const each = (count, fn) => Array.from({ length: count }, (_, i) => fn(i));
const round = (v) => Number(v.toFixed(1));

/**
 * 闭合航线：控制点连成样条，再把贴近岩体的航段推到 margin 米之外。
 * 偏移量经过平滑，航线因此始终舒展。输出等距点列。
 */
function chartRoute(surface, controls, margin) {
  const curve = new CatmullRomCurve3(controls.map((p) => new Vector3(...p)), true, 'centripetal');
  const count = Math.round(curve.getLength() / SPACING);
  const base = curve.getSpacedPoints(count).slice(0, count);
  let offsets = base.map(() => new Vector3());
  const point = new Vector3();
  for (let pass = 0; pass < 70; pass++) {
    base.forEach((p, i) => {
      point.copy(p).add(offsets[i]);
      const d = surface.distance(point.x, point.y, point.z);
      if (d < margin) offsets[i].addScaledVector(new Vector3(...surface.normalAt(point.toArray(), 3)), margin - d);
    });
    offsets = offsets.map((o, i) => o.clone().multiplyScalar(0.6).addScaledVector(offsets[(i + 1) % count], 0.2).addScaledVector(offsets[(i + count - 1) % count], 0.2));
  }
  const path = new CatmullRomCurve3(base.map((p, i) => p.clone().add(offsets[i])), true);
  const points = path.getSpacedPoints(Math.round(path.getLength() / SPACING)).slice(0, -1);
  const clearance = Math.min(...points.map((p) => surface.distance(p.x, p.y, p.z)));
  return { points: points.map((p) => p.toArray().map(round)), clearance };
}

/** 绕 center 盘旋的控制点，高度随相位起伏。 */
const circling = ([x, y, z], radius, { rise = 6, squash = 1, count = 8 } = {}) =>
  each(count, (i) => {
    const a = (i / count) * Math.PI * 2;
    return [x + Math.cos(a) * radius, y + Math.sin(a * 2 + 1) * rise, z + Math.sin(a) * radius * squash];
  });

/** name: [控制点, 与岩体的最小间距]。 */
const ROUTES = {
  // 鲲：自环后而来，穿过天玦，掠过主轴，于湾外转向云海，再绕西、北而回
  kun: [[[6, 304, -85], [22, 298, 40], [6, 278, 190], [-60, 238, 350], [-190, 178, 520], [-380, 104, 640], [-610, 62, 560], [-800, 52, 300], [-850, 56, -20], [-760, 78, -330], [-540, 130, -560], [-290, 220, -610], [-110, 290, -450], [-30, 308, -250]], 60],
  voyage: [[[0, 300, 560], [330, 330, 470], [570, 300, 170], [570, 350, -200], [300, 420, -470], [-60, 400, -550], [-400, 380, -450], [-610, 340, -130], [-600, 310, 220], [-330, 290, 510]], 45],
  'ring-dive': [[[-10, 232, 70], [-24, 262, -78], [-40, 268, -220], [60, 290, -420], [230, 330, -440], [390, 330, -300], [450, 310, -120], [474, 285, 90], [410, 262, 262], [290, 246, 340], [150, 232, 330], [40, 212, 220]], 12],
  canyon: [[[-90, 130, 300], [-190, 165, 236], [-290, 188, 182], [-352, 212, 116], [-408, 236, 30], [-398, 256, -56], [-326, 286, -100], [-258, 308, -142], [-150, 300, -150], [-118, 250, -60], [-70, 222, 60], [-40, 190, 180], [-60, 150, 280]], 9],
  'east-peaks': [[[120, 170, 260], [180, 195, 200], [262, 190, 110], [330, 200, 130], [405, 190, 30], [425, 220, -90], [320, 250, -140], [226, 246, -50], [150, 236, 30], [90, 195, 130]], 9],
  shards: [[[130, 410, 60], [235, 440, -40], [205, 480, -180], [60, 535, -170], [0, 525, -20], [60, 455, 80]], 10],
  'cranes-bay': [circling([10, 112, 430], 120, { rise: 14, squash: 0.7 }), 14],
  'cranes-gap': [circling([110, 410, -20], 84, { rise: 16 }), 12],
  'cranes-bell': [circling([214, 236, 142], 62), 10],
  'cranes-library': [circling([-226, 302, 158], 66, { rise: 9 }), 10],
  'cranes-terrace': [circling([-236, 486, -262], 58), 12],
  'cranes-palace': [[[0, 158, 130], [46, 176, 60], [30, 232, -40], [-24, 262, -110], [-90, 270, -170], [-130, 280, -110], [-112, 250, -30], [-70, 205, 60], [-40, 172, 130]], 12],
  'cranes-canyon': [[[-300, 170, 300], [-330, 175, 200], [-250, 160, 60], [-160, 150, 110], [-120, 140, 220], [-200, 165, 320]], 10],
};

function chartRoutes(town, surface) {
  for (const [name, [controls, margin]] of Object.entries(ROUTES)) {
    const { points, clearance } = chartRoute(surface, controls, margin);
    town.life.routes[name] = points;
    console.log(`  航线 ${name.padEnd(16)} ${(points.length * SPACING / 1000).toFixed(2)} km，最近岩体 ${clearance.toFixed(1)} m`);
  }
}

/** 鹤群：沿航线列阵盘旋。 */
const FLOCKS = [
  { route: 'cranes-bay', count: 13, speed: 10 },
  { route: 'cranes-gap', count: 11, speed: 10 },
  { route: 'cranes-bell', count: 7, speed: 8.5 },
  { route: 'cranes-library', count: 7, speed: 8.5 },
  { route: 'cranes-terrace', count: 9, speed: 8 },
  { route: 'cranes-palace', count: 11, speed: 10 },
  { route: 'cranes-canyon', count: 9, speed: 9.5 },
];

const LOOKS = {
  novice: { robe: [0.68, 0.74, 0.73], trim: [0.07, 0.26, 0.25] },
  adept: { robe: [0.16, 0.36, 0.37], trim: [0.72, 0.72, 0.66], long: true },
  scribe: { robe: [0.1, 0.16, 0.3], trim: [0.62, 0.6, 0.5] },
  elder: { robe: [0.78, 0.76, 0.7], trim: [0.3, 0.05, 0.03], long: true },
  sweeper: { robe: [0.42, 0.44, 0.42], trim: [0.12, 0.13, 0.13], pose: 'sweep', broom: true },
};

/** 弟子：各处晨课、洒扫、迎客、论道。位置为场地局部坐标 [u, w, 装束, 朝向]。 */
function disciples(town, rng) {
  for (const [name, look] of Object.entries(LOOKS)) town.define(name, 'figure', look, { reach: [16, 55, 360] });
  const stand = (position, name, yaw) => town.place(name, position, { yaw: yaw + rng.range(-0.12, 0.12), scale: rng.range(0.96, 1.06) });
  const gather = (id, dy, list) => {
    const { at, yaw } = pad(id);
    for (const [u, w, name, face] of list) stand(at(u, w, dy), name, yaw + face);
  };
  const NORTH = Math.PI;

  // 归真殿前晨课：长老面南，弟子成列
  gather('palace', 0.3, [
    [0, 33.5, 'elder', 0], [-2.4, 34.4, 'scribe', 0.2], [2.4, 34.4, 'scribe', -0.2],
    ...each(28, (i) => [((i % 7) - 3) * 3 + ((i / 7) & 1 ? 0.5 : 0), 43 + Math.floor(i / 7) * 3.4, i % 5 === 2 ? 'adept' : 'novice', NORTH]),
    [26, 57, 'adept', 0.8], [27.4, 58.2, 'scribe', -2.4], [-25, 50, 'sweeper', 1.2], [-30, 22, 'sweeper', 2.2], [31, 25, 'novice', 2.8],
  ]);
  gather('palace-west', 0.25, [[6, -3, 'novice', 1.3], [7.4, -1.8, 'adept', -1.9], [4, 12, 'sweeper', 0.4]]);
  gather('palace-east', 0.25, [[-6, 4, 'elder', 2.8], [-7, 2, 'novice', 0.1], [-5, 2.2, 'novice', -0.4]]);
  gather('mid-terrace', 0.2, [[2.6, -4, 'adept', NORTH], [4, -4.4, 'novice', NORTH], [-9, 4, 'sweeper', 0.7], [12.6, -3, 'scribe', 2], [-3, 9, 'novice', 0.2]]);
  gather('gate', 0.2, [[-4, 9.4, 'adept', 0], [4, 9.4, 'adept', 0], [1.2, 14, 'novice', NORTH], [2.6, 14.6, 'novice', NORTH], [-12, 15, 'sweeper', 1.9]]);
  gather('harbor', 0.4, [[-3, -3, 'elder', 0.1], [-1.2, 0.5, 'novice', NORTH], [0.6, 0.8, 'novice', NORTH], [11, 10, 'adept', 0.5], [-14, 11, 'novice', -0.4], [16, 3, 'sweeper', -1.1]]);
  gather('library', 0.2, [[2.2, 13.4, 'scribe', 0.3], [3.4, 14, 'scribe', -2.6], [-8, 11, 'novice', NORTH]]);
  gather('observatory', 3.8, [[-9, 6, 'scribe', 2.2], [8.6, 10, 'elder', -2.5]]);
  gather('alchemy', 2.7, [[-5.4, 10.6, 'adept', 2.5], [6, 9.4, 'novice', -2.4], [8.2, 3.4, 'novice', -1.5], [0.8, 13.6, 'elder', NORTH]]);
  gather('sword', 0, [[-3, 18, 'elder', NORTH]]);
  gather('crane', 0.05, [[-2.6, 10.6, 'elder', 0.5]]);

  // 石阶与天生桥上的行人：dt 为沿程比例，side 为横向位置
  const walk = (a, b, height, list) => {
    const heading = Math.atan2(b[0] - a[0], b[2] - a[2]);
    const [sx, sz] = [Math.cos(heading), -Math.sin(heading)];
    for (const [t, side, name, down] of list) {
      const [x, z] = [a[0] + (b[0] - a[0]) * t + sx * side, a[2] + (b[2] - a[2]) * t + sz * side];
      stand([x, height(t), z], name, heading + (down ? 0 : Math.PI));
    }
  };
  const climbers = {
    'stair-upper': [[0.2, 1.4, 'novice', true], [0.48, -1.6, 'adept', false], [0.5, -0.4, 'novice', false], [0.83, 2.2, 'sweeper', true]],
    'stair-middle': [[0.3, -1.2, 'novice', false], [0.62, 1.8, 'scribe', true]],
    'stair-lower': [[0.16, 1.5, 'novice', false], [0.36, -1.5, 'adept', true], [0.39, -0.3, 'novice', true], [0.7, 0.8, 'novice', false], [0.73, -0.4, 'novice', false]],
  };
  for (const { id, a, b } of RIDGES) walk(a, b, (t) => a[1] + (b[1] - a[1]) * t + 0.2, climbers[id]);
  const travellers = {
    duchen: [[0.22, 1.2, 'novice', true], [0.25, -0.2, 'novice', true], [0.52, -1.8, 'elder', false], [0.7, 1.6, 'adept', true], [0.86, -1, 'sweeper', false]],
    'west-sky': [[0.3, 0.5, 'scribe', true], [0.66, -0.6, 'novice', false]],
    'east-sky': [[0.42, 0.4, 'novice', false], [0.46, -0.6, 'adept', false]],
    'west-ring': [[0.5, 0.3, 'adept', true]],
    'east-ring': [[0.36, -0.4, 'novice', true]],
  };
  for (const spec of ARCHES.filter(({ id }) => travellers[id])) walk(spec.a, spec.b, (t) => deckHeight(spec, t) + 0.14, travellers[spec.id]);
}

/** 立鹤：聚于鹤台与殿前水畔。 */
function standingCranes(town, rng) {
  town.define('crane-alert', 'craneStanding', {}, { reach: [18, 60, 300] });
  town.define('crane-grazing', 'craneStanding', { graze: true }, { reach: [18, 60, 300] });
  const { at } = pad('crane');
  for (const [u, w] of [[-7.4, 9], [-5.8, 12.4], [-2.4, 13.8], [0.6, 11.6], [-8.8, 13.6], [-4.6, 7.6], [2.6, 14.4]]) {
    town.place(rng() < 0.6 ? 'crane-alert' : 'crane-grazing', at(u, w, 0.02), { yaw: rng.range(0, 6.28), scale: rng.range(1.1, 1.35) });
  }
}

/** 泊舟：两侧栈桥的乌篷船、湾中福船与搁在礁上的断舟。 */
function boats(town, surface) {
  town.define('sampan', 'sampan', {}, { reach: [45, 180, 900] });
  town.define('junk', 'junk', {}, { reach: [140, 480] });
  town.define('wreck', 'wreck', {}, { reach: [70, 260, 900] });
  const { at } = pad('harbor');
  const piers = [[-12, 0.1, [[12, 1], [25, -1], [34, 1]]], [12, -0.06, [[9, -1], [21, 1], [31, -1]]]];
  for (const [u, yaw, berths] of piers) {
    for (const [along, side] of berths) {
      const [x, , z] = at(u + Math.sin(yaw) * along + side * 3.9, 19.6 + Math.cos(yaw) * along);
      town.animate('sampan', 'moor', { position: [x, 0.05, z].map(round), yaw: yaw + (side > 0 ? 0 : Math.PI), heave: 0.09, rock: 0.045, period: 4.2 });
    }
  }
  for (const [x, z, yaw] of [[-58, 486, 2.4], [46, 516, -0.7], [-96, 560, 0.9]]) town.animate('sampan', 'moor', { position: [x, 0.05, z], yaw, heave: 0.12, rock: 0.05, period: 4.6 });
  for (const [x, z, yaw] of [[84, 486, -2.3], [-40, 640, 2.9], [250, 560, -1.9]]) town.animate('junk', 'moor', { position: [x, 0, z], yaw, heave: 0.22, rock: 0.022, period: 7.5 });
  const [wx, wz] = [-44, 431];
  town.place('wreck', [wx, Math.max(0.2, (surface.heightAt(wx, wz, 30, -8) ?? -0.4) + 0.5), wz], { yaw: 2.5, roll: 0.42, pitch: -0.2 });
}

/** 灵舟：一艘巡行全岛，一艘泊在观星台畔的悬空栈桥。 */
function skyships(town, surface) {
  town.define('skyship', 'skyship', {}, { reach: [160, 520] });
  town.animate('skyship', 'voyage', { route: 'voyage', speed: 9, offset: 200, scale: 1.45 });
  const isle = FLOATERS.find((f) => f.id === 'observatory');
  const heading = 0.42;
  const out = [Math.sin(heading), Math.cos(heading)];
  const edge = isle.r * 0.8;
  const [x, z] = [isle.x + out[0] * edge, isle.z + out[1] * edge];
  const y = (surface.heightAt(x, z, isle.y + 30, isle.y - 30) ?? isle.y) + 0.8;
  town.define('sky-pier', 'pier', { length: 30, width: 4.4, depth: 5 }, { reach: [90, 380] });
  town.place('sky-pier', [x, y, z], { yaw: heading });
  town.clear([x, y, z], 9);
  const scale = 1.2;
  const reach = edge + 22;
  town.animate('skyship', 'moor', {
    position: [isle.x + out[0] * reach + out[1] * 7.4, y - 1.1 * scale, isle.z + out[1] * reach - out[0] * 7.4].map(round),
    yaw: heading, heave: 0.5, rock: 0.012, period: 11, scale,
  });
}

/** 御剑弟子：各循航线穿峰越环，身后曳出流光。 */
function riders(town) {
  const looks = { cyan: LOOKS.novice, gold: LOOKS.elder, violet: LOOKS.scribe };
  for (const [name, look] of Object.entries(looks)) town.define(`rider-${name}`, 'swordRider', look, { reach: [26, 90, 900] });
  const fly = (route, speed, list) => {
    for (const [name, offset] of list) town.animate(`rider-${name}`, 'voyage', { route, speed, offset, scale: 1.25, trail: name });
  };
  fly('ring-dive', 46, [['cyan', 0], ['cyan', 26], ['gold', 900]]);
  fly('canyon', 38, [['violet', 120], ['cyan', 700]]);
  fly('east-peaks', 36, [['cyan', 0], ['gold', 460]]);
  fly('shards', 30, [['violet', 80], ['cyan', 420]]);
}

/** 香烟、丹火与炊烟：kind 见 src/effects/Plumes.js。 */
function plumes(town) {
  const add = (kind, position, size, strength = 1) => town.life.plumes.push({ kind, position: position.map(round), size, strength });
  const palace = pad('palace');
  for (const s of [-1, 1]) each(3, (i) => add('incense', palace.at(s * (21 + i * 7), 36, 0.3 + 4.2 - i * 0.5), [1.9, 22 - i * 3], 1));
  for (const [id, s] of [['palace-west', 1], ['palace-east', -1]]) add('incense', pad(id).at(s * 14, 0, 3.3), [1.7, 16], 0.9);
  const furnace = pad('alchemy');
  add('ember', furnace.at(0, 5, 2.7 + 14.2), [7, 52], 1);
  add('flame', furnace.at(0, 5, 2.7 + 13.6), [3.4, 9], 1);
  for (const s of [-1, 1]) add('incense', furnace.at(s * 12, 14, 3), [2, 14], 0.8);
  for (const s of [-1, 1]) add('hearth', pad('harbor').at(s * 19, -6, 7), [2.4, 24], 0.6);
  for (const [u, v, w] of [[-176, 14, 60], [-150, 118, 52], [206, 22, 46]]) add('hearth', ringToWorld(u, v, w), [2.6, 30], 0.6);
}

/** 游移的灵光：kind 见 src/effects/Motes.js，spread 为三轴散布半径。 */
function motes(town) {
  const add = (kind, center, spread, count, size) => town.life.motes.push({ kind, center: center.map(round), spread, count, size });
  add('jade', ringToWorld(112, 196), [78, 66, 46], 900, 1.5);
  add('jade', ringToWorld(176, 118, 8), [26, 22, 22], 160, 1.1);
  add('jade', ringToWorld(60, 196, 8), [26, 22, 22], 160, 1.1);
  add('jade', pad('palace').at(0, -20, 92), [16, 12, 16], 90, 0.8);
  for (const { x, y, z, r, depth } of FLOATERS.slice(0, 4)) add('jade', [x, y - depth * 0.9, z], [r * 0.6, depth * 0.35, r * 0.6], 110, 1.3);
  add('sword', pad('sword').at(0, 0, 14), [20, 20, 20], 260, 0.7);
  add('ember', pad('alchemy').at(0, 5, 22), [7, 14, 7], 150, 0.5);
  for (const [id, spread, count] of [['palace', [70, 12, 70], 260], ['mid-terrace', [60, 22, 40], 170], ['gate', [50, 16, 40], 130], ['library', [34, 14, 34], 90], ['observatory', [50, 8, 50], 130], ['crane', [34, 8, 34], 120]]) {
    add('firefly', pad(id).at(0, 0, spread[1] * 0.7), spread, count, 0.45);
  }
}

export function buildLife(town, surface, rng) {
  chartRoutes(town, surface);
  town.life.flocks = FLOCKS;
  town.define('crane', 'crane', {}, { reach: [400] });
  disciples(town, rng);
  standingCranes(town, rng);
  boats(town, surface);
  skyships(town, surface);
  riders(town);
  plumes(town);
  motes(town);
}
