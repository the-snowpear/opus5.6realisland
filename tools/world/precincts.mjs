/** 礼制建筑群：中轴线上的渡口、山门、石阶、天生桥与归真殿，以及各峰顶、悬山上的专设场所与点景名木。 */
import { ARCHES, PADS, RIDGES } from './layout.mjs';
import { anchor } from './registry.mjs';
import { deckHeight } from '../terrain/sites.mjs';

const pad = (id) => PADS.find((p) => p.id === id);
const QUARTER = Math.PI / 2;
const each = (count, fn) => Array.from({ length: count }, (_, i) => fn(i));

/** 全岛通用的小件。 */
export function defineFurnishings(town) {
  town.define('stone-lantern', 'stoneLantern', {}, { reach: [35, 140, 520], light: { y: 1.8, reach: 7, power: 0.5 }, clear: 1.2 });
  town.define('lantern-post', 'lanternPost', {}, { reach: [35, 140, 520], light: { y: 3.2, reach: 8, power: 0.5 }, clear: 1 });
  town.define('huabiao', 'huabiao', { height: 13 }, { reach: [60, 260] });
  town.define('ding', 'ding', {}, { reach: [45, 180, 700] });
  town.define('stele', 'stele', {}, { reach: [45, 180, 700], clear: 2.5 });
  town.define('tree-pool', 'roundTerrace', { tiers: [[2.7, 0.65]], sides: 8, rail: false }, { reach: [60, 220, 800] });
  town.define('pavilion-hex', 'pavilion', { sides: 6, apothem: 2.7, height: 3.4, eaves: 1, footing: 6 }, { reach: [70, 300], light: { y: 3, reach: 12, power: 0.7 }, clear: 5 });
  town.define('pavilion-grand', 'pavilion', { sides: 6, apothem: 3.4, height: 3.9, eaves: 2, footing: 6, finial: 0.7 }, { reach: [80, 340], light: { y: 3.4, reach: 14, power: 0.8 }, clear: 6 });
  town.define('pavilion-square', 'pavilion', { sides: 4, apothem: 2.3, height: 3.3, eaves: 1, style: 'clay', footing: 6, curve: 1.3 }, { reach: [70, 300], light: { y: 3, reach: 12, power: 0.7 }, clear: 5 });
}

/** 树池中的名木，根部高出地面少许。 */
function plantInPool(town, species, [x, y, z], options) {
  town.place('tree-pool', [x, y, z]).plant(species, [x, y + 0.7, z], options);
}

function palace(town) {
  const site = pad('palace');
  const { at } = anchor(site);
  const floor = 0.3;
  const size = [site.hx * 2 - 2, site.hz * 2 - 3];
  const sideGate = 38;
  town.define('palace-plaza', 'plaza', {
    width: size[0], depth: size[1], height: floor, footing: 3.8,
    gaps: [[-6, 6], [-sideGate - 5, -sideGate + 5], null, [sideGate - 5, sideGate + 5]],
    medallion: { radius: 14, z: 51 },
  }, { reach: [160, 700] });
  town.place('palace-plaza', at(0, 0));

  town.define('great-hall', 'greatHall', { title: '归真殿' }, { reach: [260, 1500], light: { y: 24, reach: 42, power: 1 } });
  town.place('great-hall', at(0, -20, floor));
  for (const [x, z, y, reach] of [[0, 8, 14, 26], [-30, -20, 14, 22], [30, -20, 14, 22], [0, -20, 48, 24]]) {
    town.lights.push({ position: at(x, z, y), reach, power: 0.9 });
  }
  // 宝顶之上悬着一枚玉玦，呼应天上的石环
  town.define('jade-slit-ring', 'jadeSlitRing', { radius: 3.4 }, { reach: [160, 700] });
  town.animate('jade-slit-ring', 'spin', { position: at(0, -20, 95), tilt: QUARTER, speed: 0.35 });

  town.define('que-west', 'que', { mirror: -1 }, { reach: [140, 700], light: { y: 20, reach: 18, power: 0.7 } });
  town.define('que-east', 'que', { mirror: 1 }, { reach: [140, 700], light: { y: 20, reach: 18, power: 0.7 } });
  town.place('que-west', at(-45, 60, floor)).place('que-east', at(45, 60, floor));

  town.define('corridor', 'corridor', { bays: 17 }, { reach: [90, 420], light: { y: 3, reach: 16, power: 0.5 } });
  for (const s of [-1, 1]) town.place('corridor', at(s * 54, -18, floor), { yaw: -s * QUARTER });

  for (const s of [-1, 1]) {
    each(3, (i) => town.place('ding', at(s * (21 + i * 7), 36, floor), { scale: 1.7 - i * 0.2 }));
    each(5, (i) => town.place('stone-lantern', at(s * 17, 38 + i * 7, floor), { scale: 1.35 }));
    plantInPool(town, 'pine', at(s * 43, 27, floor), { variant: 2, scale: 1.35, yaw: s * 1.3 });
  }
}

/** 东西配殿与连接广场的侧阶。 */
function sideHalls(town) {
  town.define('side-steps', 'stairway', { width: 9, drop: 3.7, run: 6.6 }, { reach: [90, 400] });
  for (const [id, s, title] of [['palace-west', 1, '明心堂'], ['palace-east', -1, '见性堂']]) {
    const site = pad(id);
    const { at } = anchor(site);
    const yaw = s * QUARTER;
    town.define(`${id}-court`, 'plaza', { width: site.hx * 2 - 2, depth: site.hz * 2 - 2, height: 0.25, footing: 3.8, gaps: s > 0 ? [null, [-5, 5], null, null] : [null, null, null, [-5, 5]] }, { reach: [120, 500] });
    town.place(`${id}-court`, at(0, 0));
    town.define(`${id}-hall`, 'hall', { width: 27, depth: 14, bays: [7, 3], height: 5.4, eaves: 2, base: 1.6, stairs: 9, facade: 'temple', lanterns: 4, title }, {
      reach: [120, 560], light: { y: 5, reach: 24, power: 0.9 },
    });
    town.place(`${id}-hall`, at(-s * 5, 0, 0.25), { yaw });
    town.place('side-steps', at(s * (site.hx - 0.8), 0, 0.2), { yaw });
    for (const w of [-9, 9]) town.place('stone-lantern', at(s * 13, w, 0.25), { scale: 1.2 });
    town.place('ding', at(s * 14, 0, 0.25), { scale: 1.2 });
    for (const w of [-17, 17]) plantInPool(town, s > 0 ? 'ginkgo' : 'blossom', at(s * 12, w, 0.25), { scale: 1.35, yaw: w });
  }
}

/** 中轴：石阶、平台与天生桥。 */
function ascent(town) {
  for (const { id, a, b, deck } of RIDGES) {
    const run = Math.abs(b[2] - a[2]);
    const yaw = Math.atan2(b[0] - a[0], b[2] - a[2]);
    town.define(id, 'stairway', { width: deck * 2 - 1.6, drop: a[1] - b[1], run }, { reach: [130, 520] });
    town.place(id, [a[0], a[1] + 0.12, a[2]], { yaw });
  }
  for (const spec of ARCHES.filter((s) => s.deck)) {
    const grand = spec.id === 'duchen';
    const n = grand ? 40 : 30;
    const points = each(n + 1, (i) => [spec.a[0] + ((spec.b[0] - spec.a[0]) * i) / n, deckHeight(spec, i / n) + 0.14, spec.a[2] + ((spec.b[2] - spec.a[2]) * i) / n]);
    town.layOut(`bridge-${spec.id}`, 'bridgeDeck', { points, halfWidth: spec.deck - 0.3 }, { reach: [130, 560] });
    points.filter((_, i) => i % 5 === 2).forEach((p) => {
      const l = Math.hypot(spec.b[0] - spec.a[0], spec.b[2] - spec.a[2]);
      const side = [-(spec.b[2] - spec.a[2]) / l, (spec.b[0] - spec.a[0]) / l];
      for (const s of [-1, 1]) town.place('stone-lantern', [p[0] + side[0] * s * (spec.deck - 1.1), p[1], p[2] + side[1] * s * (spec.deck - 1.1)]);
    });
  }

  const middle = pad('mid-terrace');
  const m = anchor(middle);
  town.define('mid-plaza', 'plaza', { width: middle.hx * 2 - 1, depth: middle.hz * 2 - 1, height: 0.2, footing: 3.8, gaps: [[-5, 5], null, [-5, 5], null], medallion: { radius: 6, z: 2 } }, { reach: [120, 500] });
  town.place('mid-plaza', m.at(0, 0));
  town.define('paifang', 'paifang', { width: 17, height: 9.6, title: '渡尘桥' }, { reach: [110, 460], light: { y: 6, reach: 14, power: 0.6 } });
  town.place('paifang', m.at(0, -13, 0.2));
  for (const s of [-1, 1]) {
    town.place('pavilion-grand', m.at(s * 16, 2, 0.2), { yaw: -s * 0.6 });
    town.place('stele', m.at(s * 8.5, 11, 0.2));
    each(3, (i) => town.place('stone-lantern', m.at(s * 7, -8 + i * 7, 0.2)));
  }

  const landing = pad('landing');
  const l = anchor(landing);
  town.define('landing-plaza', 'plaza', { width: landing.hx * 2 - 1, depth: landing.hz * 2 - 1, height: 0.15, footing: 4, gaps: [[-5, 5], null, [-5, 5], null] }, { reach: [90, 360] });
  town.place('landing-plaza', l.at(0, 0));
  for (const s of [-1, 1]) town.place('stone-lantern', l.at(s * 8, 0, 0.15), { scale: 1.2 });
}

/** 问尘门。 */
function mountainGate(town) {
  const site = pad('gate');
  const { at } = anchor(site);
  town.define('gate-plaza', 'plaza', { width: site.hx * 2 - 1, depth: site.hz * 2 - 1, height: 0.2, footing: 3.8, gaps: [[-5.5, 5.5], null, [-5, 5], null] }, { reach: [120, 500] });
  town.place('gate-plaza', at(0, 0));
  town.define('gatehouse', 'gatehouse', { title: '问尘门' }, { reach: [160, 760], light: { y: 15, reach: 26, power: 0.9 } });
  town.place('gatehouse', at(0, -4, 0.2));
  town.lights.push({ position: at(0, 8, 5), reach: 18, power: 0.7 });
  for (const s of [-1, 1]) {
    town.place('huabiao', at(s * 10, 11, 0.2));
    each(2, (i) => town.place('stone-lantern', at(s * 7, 8 + i * 7, 0.2), { scale: 1.25 }));
    plantInPool(town, 'pine', at(s * 19.5, 15.5, 0.2), { variant: 1, scale: 1.15, yaw: s > 0 ? 2.4 : 0.2 });
  }
  // 门前双碑成联，上联居右
  for (const [name, s, title] of [['couplet-first', 1, '万峰朝碧海'], ['couplet-second', -1, '一玦断红尘']]) {
    town.define(name, 'stele', { title }, { reach: [55, 200, 700], clear: 2.5 });
    town.place(name, at(s * 16, 10, 0.2), { scale: 1.3 });
  }
}

/** 断舟渡：驳岸、栈桥与候船的屋舍。 */
function harbor(town) {
  const site = pad('harbor');
  const { at } = anchor(site);
  town.define('quay', 'quay', { width: site.hx * 2 - 1, depth: site.hz * 2 - 1, height: 0.4, footing: 9 }, { reach: [130, 560] });
  town.place('quay', at(0, 0));
  town.define('harbor-gate', 'paifang', { width: 15, height: 8.6, style: 'malachite', title: '断舟渡' }, { reach: [110, 460], light: { y: 5, reach: 14, power: 0.6 } });
  town.place('harbor-gate', at(0, -12, 0.4));
  town.define('harbor-hall', 'hall', { width: 15, depth: 8, bays: [5, 3], height: 3.8, style: 'clay', facade: 'cell', base: 0.7, footing: 2, stairs: 3, tiers: 1, curve: 1.3, lanterns: 3 }, {
    reach: [110, 440], light: { y: 3, reach: 18, power: 0.8 },
  });
  town.place('harbor-hall', at(-19, -5, 0.4), { yaw: 0.35 }).place('harbor-hall', at(19, -6, 0.4), { yaw: -0.3 });
  town.define('pier', 'pier', { length: 40, width: 4.2, depth: 9 }, { reach: [90, 380] });
  town.define('pier-steps', 'steps', { width: 4, drop: 2.7, rails: false }, { reach: [90, 380] });
  for (const [u, yaw] of [[-12, 0.1], [12, -0.06]]) {
    town.place('pier', at(u, site.hz - 1.4, -2.4), { yaw });
    town.place('pier-steps', at(u, site.hz - 0.3, 0.4), { yaw });
    each(3, (i) => town.place('lantern-post', at(u + 1.8 + Math.sin(yaw) * (10 + i * 14), site.hz + 9 + i * 14, -2.4)));
  }
  for (const s of [-1, 1]) {
    each(3, (i) => town.place('stone-lantern', at(s * (6 + i * 5), 15, 0.4)));
    plantInPool(town, 'pine', at(s * 25, 10, 0.4), { variant: s > 0 ? 1 : 3, scale: 1.1, yaw: s });
  }
}

/** 万卷浮图与听松钟楼。 */
function peaks(town) {
  const library = pad('library');
  const l = anchor(library);
  town.define('library-court', 'plaza', { width: library.hx * 2 - 3, depth: library.hz * 2 - 3, height: 0.2, footing: 3.8, gaps: [[-3, 3], null, null, null] }, { reach: [110, 460] });
  town.place('library-court', l.at(0, 0), { yaw: l.yaw });
  town.define('pagoda', 'tower', { sides: 8, apothem: 7.4, storeys: 9, height: 4.5, shrink: 0.925, settle: 0.955, base: 1.8, spire: 1.25, terraceMargin: 2.6, title: '万卷浮图' }, {
    reach: [170, 1000], light: { y: 18, reach: 26, power: 0.8 },
  });
  town.place('pagoda', l.at(0, -2, 0.2), { yaw: l.yaw });
  town.lights.push({ position: l.at(0, -2, 44), reach: 18, power: 0.7 });
  for (const s of [-1, 1]) town.place('stone-lantern', l.at(s * 5, 14, 0.2), { yaw: l.yaw, scale: 1.2 }).place('stele', l.at(s * 12, 12, 0.2), { yaw: l.yaw });

  const bell = pad('bell');
  const b = anchor(bell);
  town.define('bell-tower', 'bellTower', { title: '听松' }, { reach: [130, 620], light: { y: 10, reach: 18, power: 0.8 } });
  town.place('bell-tower', b.at(0, 0, 0.1), { yaw: b.yaw });
}

/** 观星台：三重圆坛托起巨型浑天仪，诸环各自运转。 */
function observatory(town) {
  const site = pad('observatory');
  const { at, yaw } = anchor(site);
  town.define('star-terrace', 'roundTerrace', { tiers: [[21, 1.3], [16, 1.3], [11.5, 1.2]] }, { reach: [130, 560] });
  town.place('star-terrace', at(0, 3), { yaw });
  const floor = 3.8;
  town.define('armillary-base', 'armillaryBase', { radius: 8 }, { reach: [110, 520] });
  town.place('armillary-base', at(0, 3, floor), { yaw });
  const center = at(0, 3, floor + 9.2);
  for (const [radius, width, beads, tilt, speed] of [[7.9, 1, 0, 0.62, 0.1], [6.9, 0.8, 28, 1.02, -0.17], [5.9, 0.7, 0, -0.5, 0.26], [4.8, 0.6, 12, 1.5, -0.36]]) {
    const name = `armillary-ring-${radius}`;
    town.define(name, 'armillaryRing', { radius, width, beads }, { reach: [110, 480] });
    town.animate(name, 'spin', { position: center, tilt, yaw: yaw + radius, speed });
  }
  town.define('star-core', 'starCore', { radius: 1.15 }, { reach: [110, 480] });
  town.animate('star-core', 'spin', { position: center, speed: 0.2 });
  town.define('star-hall', 'hall', { width: 14, depth: 7, bays: [5, 3], height: 3.8, style: 'azure', facade: 'bright', base: 1, stairs: 3.6, eaves: 2, curve: 1.4, title: '观星台' }, { reach: [110, 460], light: { y: 4, reach: 18, power: 0.8 }, clear: 11 });
  town.place('star-hall', at(0, -20.5, 0.1), { yaw });
  for (const s of [-1, 1]) town.place('stone-lantern', at(s * 5, 25.2, 0.1), { yaw });
}

/** 丹霞炉：八角坛上的巨型丹炉。 */
function alchemy(town) {
  const site = pad('alchemy');
  const { at, yaw } = anchor(site);
  town.define('furnace-terrace', 'roundTerrace', { tiers: [[15, 1.4], [10.5, 1.3]], sides: 8 }, { reach: [120, 520] });
  town.place('furnace-terrace', at(0, 5), { yaw });
  town.define('furnace', 'furnace', {}, { reach: [120, 560], light: { y: 5, reach: 22, power: 1 } });
  town.place('furnace', at(0, 5, 2.7), { yaw, scale: 1.45 });
  town.define('alchemy-hall', 'hall', { width: 19, depth: 8.4, bays: [7, 3], height: 4.4, style: 'malachite', facade: 'bright', base: 1.1, stairs: 4, eaves: 2, curve: 1.35, title: '丹霞殿' }, { reach: [110, 480], light: { y: 4.5, reach: 20, power: 0.9 } });
  town.place('alchemy-hall', at(0, -15.5, 0.1), { yaw });
  for (const s of [-1, 1]) {
    town.place('ding', at(s * 12, 14, 0.1), { yaw, scale: 1.2 });
    town.place('stone-lantern', at(s * 18, 2, 0.1), { yaw, scale: 1.2 });
  }
}

/** 剑冢：开山祖师的断尘巨剑，四周万剑朝宗。 */
function swordMound(town, rng) {
  const site = pad('sword');
  const { at, yaw } = anchor(site);
  town.define('sword-terrace', 'roundTerrace', { tiers: [[11, 1.2], [7, 1.1]], sides: 8, rail: false }, { reach: [110, 480] });
  town.place('sword-terrace', at(0, 0), { yaw });
  town.define('great-sword', 'sword', { length: 52, glow: 1 }, { reach: [160, 900] });
  town.place('great-sword', at(0, 0, -7), { yaw: -0.5, roll: 0.07, pitch: 0.05 });
  town.define('sword', 'sword', { length: 4.2 }, { reach: [60, 240, 900] });
  each(64, (i) => {
    const a = i * 2.39996;
    const r = 8.6 + Math.sqrt(i / 64) * 10.5;
    const height = r < 11.5 ? 1.2 : 0;
    town.place('sword', at(Math.sin(a) * r, Math.cos(a) * r, height - rng.range(0.5, 1.1)), {
      yaw: rng.range(0, 6.28), roll: rng.range(-0.28, 0.28), pitch: rng.range(-0.28, 0.28), scale: rng.range(0.7, 1.35),
    });
  });
  town.define('sword-stele', 'stele', { title: '剑冢' }, { reach: [55, 200, 700], clear: 2.5 });
  town.place('sword-stele', at(0, 15, 0), { yaw, scale: 1.3 });
  town.clear(at(0, 0), 25);
}

/** 鹤台。 */
function craneTerrace(town) {
  const site = pad('crane');
  const { at, yaw } = anchor(site);
  town.define('hermitage', 'hermitage', {}, { reach: [90, 380], light: { y: 2.6, reach: 14, power: 0.8 }, clear: 7.5 });
  town.place('hermitage', at(-3, -5, 0), { yaw });
  town.place('pavilion-hex', at(8, 5, 0), { yaw: yaw - 0.5 });
  town.clear(at(-5, 11, 0), 10);
}

export function buildPrecincts(town, rng) {
  defineFurnishings(town);
  for (const site of [palace, sideHalls, ascent, mountainGate, harbor, peaks, observatory, alchemy, craneTerrace]) site(town);
  swordMound(town, rng);
}
