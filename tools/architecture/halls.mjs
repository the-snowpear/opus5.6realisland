/** 成套建筑：由台基、屋身与屋顶组合。构造函数形如 (b, detail, params)，原点在地面中心，正门朝 +z。 */
import { ROOFS, TINT, expand, inradius, polygonPlan, rectPlan } from './plan.mjs';
import { archedBase, balustrade, pavePlan, platform, steps } from './masonry.mjs';
import { bell, plaque } from './ornaments.mjs';
import { coneRoof, gableHipRoof, pagodaSpire, pyramidRoof, skirtRoof } from './roof.mjs';
import { balcony, handrail, lantern, storey } from './timber.mjs';

/** 立面做法：依边序与开间序返回填充类型。 */
const FACADES = {
  temple: (e, i, n) => {
    if (e === 0) return i === 0 || i === n - 1 ? 'window' : 'door';
    if (e === 2) return i === (n - 1) / 2 ? 'door' : 'wall';
    return i % 2 ? 'window' : 'wall';
  },
  bright: () => 'door',
  cell: (e, i, n) => (e === 0 ? (i === Math.floor(n / 2) ? 'door' : 'window') : e === 2 ? 'wall' : 'window'),
  open: () => 'open',
};

/** 吊顶：遮住敞开亭阁的梁架内部。 */
function ceiling(b, plan, y) {
  const corners = plan.map(({ origin, along, half }) => [origin[0] - along[0] * half, y, origin[1] - along[1] * half]);
  b.use('paint').polygon(corners.reverse());
}

/** 檐角与檐下的灯笼。 */
function hangLanterns(b, plan, { y, size, detail, reach, perEdge = 1 }) {
  for (const { origin, along, outward, half } of plan) {
    for (let i = 0; i < perEdge; i++) {
      const x = perEdge === 1 ? 0 : ((i / (perEdge - 1)) * 2 - 1) * half * 0.82;
      b.at(origin[0] + along[0] * x + outward[0] * reach, y, origin[1] + along[1] * x + outward[1] * reach, () => lantern(b, size, detail));
    }
  }
}

/** 檐下横匾：下缘在 y 处，略向前倾。 */
function eavePlaque(b, detail, glyphs, { y, z, size }) {
  b.at(0, y, z, () => b.turned('X', 0.16, () => plaque(b, detail, { glyphs, size })));
}

/** 重檐之间的竖匾：立于腰檐脊线 y 之上，留出上檐（承托点 top）的遮挡。 */
function gablePlaque(b, detail, glyphs, { y, top, z }) {
  b.at(0, y, z + 0.3, () => b.turned('X', 0.16, () => plaque(b, detail, { glyphs, size: ((top - y) * 0.76) / (glyphs.length * 1.08 + 1), vertical: true })));
}

/** 重檐：腰檐之上收进一圈高窗，返回新的轮廓、承托点与高窗底面高度。 */
function clerestory(b, plan, seat, { inset, rise, overhang, band, style, detail, curve, radius, bays, brackets }) {
  const upper = expand(plan, -inset);
  const y = skirtRoof(b, plan, { seat, rise, overhang, inset, style, detail, curve });
  const next = storey(b, upper, { y, height: band, radius, bays, infill: () => 'window', detail, brackets, beam: Math.min(0.5, band * 0.3), base: false });
  return { plan: upper, seat: next, sill: y };
}

/** 殿堂：须弥座 + 一至两重檐 + 歇山顶。 */
export function hall(b, detail, {
  width, depth, bays, height, style = 'celestial', facade = 'temple', eaves = 1, tiers = 2, gallery = 0, curve = 1.15,
  base = 1.4, footing = 4, margin = 2.2, stairs = width * 0.3, lanterns = 2, ridge = 1, glyphs,
}) {
  const roof = ROOFS[style];
  let plan = rectPlan(width, depth);
  const radius = height * 0.05 + 0.05;
  const overhang = 1 + height * 0.36;
  const brackets = { tiers, scale: 0.55 + height * 0.08, gap: 1.5 + height * 0.08 };
  if (base) {
    const terrace = expand(plan, margin);
    const gap = stairs / 2 + 0.5;
    platform(b, terrace, base, { detail, footing });
    if (base > 1) balustrade(b, expand(terrace, 0.3), base, { detail, gaps: (e) => (e === 0 ? [-gap, gap] : null) });
    b.at(0, base, depth / 2 + margin + 0.36, () => steps(b, stairs, base, { detail }));
  }
  let seat = storey(b, plan, { y: base, height, radius, bays, infill: FACADES[facade], detail, recess: gallery || 0.12, brackets });
  if (lanterns) hangLanterns(b, [plan[0]], { y: base + height - 0.5, size: 0.5 + height * 0.06, detail, reach: overhang * 0.45, perEdge: lanterns });
  if (eaves === 2) {
    const upper = clerestory(b, plan, seat, {
      inset: Math.max(1.6, gallery), rise: overhang * 0.62, overhang, band: height * 0.3, style: roof, detail, curve, radius: radius * 0.9, bays, brackets,
    });
    ({ plan, seat } = upper);
    if (glyphs) gablePlaque(b, detail, glyphs, { y: upper.sill, top: seat.y, z: plan[1].half + radius + 0.2 });
  } else if (glyphs) {
    eavePlaque(b, detail, glyphs, { y: base + height - 0.9, z: depth / 2 + radius + 0.12, size: 0.3 + height * 0.1 });
  }
  const run = plan[1].half + overhang;
  gableHipRoof(b, plan, { seat, rise: run * 0.62, overhang, style: roof, detail, curve, ridgeSize: ridge * (0.5 + height * 0.085) });
}

/** 亭：敞开的攒尖建筑，平面为正多边形。 */
export function pavilion(b, detail, {
  sides = 6, apothem = 2.6, height = 3.4, style = 'celestial', eaves = 1, base = 0.7, footing = 3, curve = 1.5, finial = 0.55, stairs = 2, seats = true, bays = [1], brackets = { tiers: 1, scale: 0.75, gap: 1.6 },
}) {
  const roof = ROOFS[style];
  let plan = polygonPlan(sides, apothem);
  const terrace = expand(plan, 0.9);
  const radius = 0.06 + height * 0.035;
  const overhang = height * 0.44;
  platform(b, terrace, base, { detail, footing });
  b.at(0, base, apothem + 0.9 + 0.36, () => steps(b, stairs, base, { detail, rails: false }));
  if (seats) {
    plan.forEach((edge, e) => {
      if (e === 0 || (sides === 4 && e === 2)) return;
      b.facing(edge, base, () => {
        handrail(b, [[-edge.half + radius, edge.half - radius]], 0, { detail, height: 0.62, pitch: 1.6 });
        b.use('wood', TINT.timber).boxAt(0, 0.4, -0.22, edge.half * 2 - radius * 2, 0.08, 0.4, { faces: 'ftbd' });
      });
    });
  }
  let seat = storey(b, plan, { y: base, height, radius, bays, infill: FACADES.open, detail, brackets, beam: 0.42 });
  ceiling(b, plan, seat.y - 0.06);
  b.at(0, seat.y - 0.1, 0, () => lantern(b, 0.8, detail));
  if (eaves === 2) {
    ({ plan, seat } = clerestory(b, plan, seat, {
      inset: apothem * 0.28, rise: overhang * 0.55, overhang, band: height * 0.26, style: roof, detail, curve, radius: radius * 0.9, bays, brackets,
    }));
  }
  const run = inradius(plan) + overhang;
  pyramidRoof(b, plan, { seat, rise: run * 0.85, overhang, style: roof, detail, curve, finial });
}

/** 楼阁与塔：逐层收分，层层出檐并设平座。 */
export function tower(b, detail, {
  sides = 8, apothem = 8, storeys = 7, height = 5, shrink = 0.92, settle = 0.95, style = 'celestial', base = 2, footing = 4, bays = [3], spire = 1, curve = 1.2,
  facade = 'bright', tiers = 2, terraceMargin = 3, roofRise = 1, lanterns = true, glyphs,
}) {
  const roof = ROOFS[style];
  const terrace = polygonPlan(sides, apothem + terraceMargin);
  platform(b, terrace, base, { detail, footing });
  const doorway = apothem * 0.28 + 0.6;
  balustrade(b, expand(terrace, 0.3), base, { detail, gaps: (e) => (e === 0 ? [-doorway, doorway] : null) });
  b.at(0, base, apothem + terraceMargin + 0.36, () => steps(b, doorway * 2 - 1, base, { detail }));

  let y = base;
  let a = apothem;
  let h = height;
  for (let i = 0; i < storeys; i++) {
    const plan = polygonPlan(sides, a);
    const radius = 0.1 + h * 0.04;
    const overhang = 0.8 + h * 0.34;
    const brackets = { tiers, scale: 0.4 + h * 0.09, gap: 1.3 + h * 0.06 };
    if (i > 0) {
      // 平座层：暗层外墙托起挑廊
      const reach = 0.5 + h * 0.16;
      const plinth = h * 0.2;
      b.use('lacquer', TINT.oxblood);
      for (const edge of plan) b.facing(edge, y, () => b.quad([-edge.half, -0.4, 0], [edge.half, -0.4, 0], [edge.half, plinth, 0], [-edge.half, plinth, 0]));
      y += plinth;
      balcony(b, plan, { y, reach, detail, rail: 0.95 });
    }
    const seat = storey(b, plan, { y, height: h, radius, bays, infill: FACADES[facade], detail, brackets, beam: h * 0.12, base: i === 0 });
    if (glyphs && i === 0) eavePlaque(b, detail, glyphs, { y: y + h - 0.7, z: a + radius + 0.1, size: 0.2 + h * 0.1 });
    if (lanterns && detail < 2) {
      for (const { origin, along, half, outward } of plan) {
        const [x, z] = [origin[0] + along[0] * half + (outward[0] + along[0]) * overhang * 0.62, origin[1] + along[1] * half + (outward[1] + along[1]) * overhang * 0.62];
        b.at(x, seat.y - 0.2, z, () => lantern(b, 0.36 + h * 0.05, detail + 1));
      }
    }
    if (i === storeys - 1) {
      const run = a + overhang;
      const top = pyramidRoof(b, plan, { seat, rise: run * 0.78 * roofRise, overhang, style: roof, detail, curve, finial: spire ? 0 : 0.5 + h * 0.06 });
      if (spire) b.at(0, top - 0.5, 0, () => pagodaSpire(b, spire, detail));
      return;
    }
    const next = a * shrink;
    y = skirtRoof(b, plan, { seat, rise: (overhang + a - next) * 0.46, overhang, inset: a - next, style: roof, detail, curve });
    a = next;
    h *= settle;
  }
}

/** 城门楼：三券石台上立重檐楼阁。 */
export function gatehouse(b, detail, { width = 36, depth = 13, height = 11.5, style = 'celestial', glyphs }) {
  const arches = [{ x: -11, half: 2.5, spring: 4 }, { x: 0, half: 4, spring: 4.6 }, { x: 11, half: 2.5, spring: 4 }];
  archedBase(b, { width, depth, height, batter: 0.9, arches, detail });
  const top = rectPlan(width, depth);
  pavePlan(b, top, height, {});
  balustrade(b, top, height, { detail });
  b.use('carved', TINT.marble);
  for (const edge of top) b.facing(edge, height - 0.9, () => b.boxAt(0, 0, 0, edge.half * 2 + 0.4, 0.8, 0.4, { faces: 'ftd' }));
  b.at(0, height, 0, () => hall(b, detail, {
    width: 23, depth: 6.6, bays: [7, 3], height: 4.6, eaves: 2, style, base: 0.5, footing: 0, margin: 0.9, stairs: 3, facade: 'bright', lanterns: 4, ridge: 1.15, glyphs,
  }));
}

/** 阙：高台承楼，母阙旁附子阙。mirror 为 ±1，决定子阙所在一侧。 */
export function que(b, detail, { height = 15, mirror = 1, style = 'celestial' }) {
  const block = (x, w, d, h, floors) => {
    b.at(x, 0, 0, () => {
      archedBase(b, { width: w, depth: d, height: h, batter: 0.9, arches: [], detail, tint: TINT.pale });
      const plan = rectPlan(w, d);
      b.use('carved', TINT.marble);
      for (const edge of plan) b.facing(edge, h - 0.7, () => b.boxAt(0, 0, 0, edge.half * 2 + 0.3, 0.7, 0.3, { faces: 'ftd' }));
      pavePlan(b, plan, h, {});
      b.at(0, h, 0, () => keep(b, detail, { width: w - 2, depth: d - 2, height: 3.1, floors, style }));
    });
  };
  block(0, 10, 8, height, 2);
  block(mirror * 8.4, 6.8, 6.2, height * 0.68, 1);
}

/** 方楼：平面矩形的一至两层小楼，歇山收顶。 */
function keep(b, detail, { width, depth, height, floors, style }) {
  const roof = ROOFS[style];
  const brackets = { tiers: 2, scale: 0.8, gap: 1.6 };
  const overhang = 2.1;
  let plan = rectPlan(width, depth);
  let y = 0;
  balcony(b, plan, { y, reach: 0.9, detail });
  let seat = storey(b, plan, { y, height, radius: 0.2, bays: [3, 2], infill: FACADES.bright, detail, brackets, beam: 0.42, base: false });
  for (let i = 1; i < floors; i++) {
    y = skirtRoof(b, plan, { seat, rise: 1.5, overhang, inset: 0.8, style: roof, detail, curve: 1.4 }) + 0.4;
    plan = expand(plan, -0.8);
    balcony(b, plan, { y, reach: 0.8, detail });
    seat = storey(b, plan, { y, height: height * 0.9, radius: 0.18, bays: [3, 2], infill: FACADES.bright, detail, brackets, beam: 0.42, base: false });
  }
  const run = plan[1].half + overhang;
  gableHipRoof(b, plan, { seat, rise: run * 0.7, overhang, style: roof, detail, curve: 1.5, ridgeSize: 0.75 });
}

/** 牌坊：四柱三间，冲天柱夹小檐楼。 */
export function paifang(b, detail, { width = 17, height = 9.4, style = 'celestial', glyphs }) {
  const center = width * 0.42;
  const side = (width - center) / 2;
  const roof = ROOFS[style];
  for (const [x, h] of [[-width / 2, height * 0.8], [-center / 2, height], [center / 2, height], [width / 2, height * 0.8]]) {
    b.at(x, 0, 0, () => {
      b.use('carved', TINT.marble).box(1.5, 0.9, 2.5, { faces: 'fblrt' });
      b.use('lacquer', TINT.vermilion).lathe([[0.42, 0.9], [0.4, h * 0.6], [0.36, h]], detail === 0 ? 16 : 8);
      b.use('gold').at(0, h, 0, () => b.lathe([[0.42, 0], [0.46, 0.2], [0.2, 0.34], [0.3, 0.6], [0, 1]], detail === 0 ? 12 : 6));
      for (const s of [-1, 1]) {
        b.at(0, 0.9, s * 0.75, () => b.use('carved', TINT.marble).turned('Z', Math.PI / 2, () => b.at(0.62, 0, 0, () => b.lathe([[0, -0.16], [0.6, -0.16], [0.66, 0], [0.6, 0.16], [0, 0.16]], detail === 0 ? 18 : 8))));
      }
    });
  }
  for (const [x, w, top] of [[0, center, height * 0.86], [-(center + side) / 2, side, height * 0.66], [(center + side) / 2, side, height * 0.66]]) {
    b.at(x, 0, 0, () => {
      if (glyphs && x === 0) eavePlaque(b, detail, glyphs, { y: top - 1.95, z: 0.4, size: 0.92 });
      const plan = rectPlan(w - 0.5, 0.9);
      const seat = storey(b, plan, {
        y: 0, height: top, radius: 0.18, bays: [1], infill: FACADES.open, detail, columns: false, beam: 0.7, brackets: { tiers: 2, scale: 0.72, gap: 1 },
      });
      // 花板与下枋
      for (const s of [-1, 1]) {
        b.use('carved', TINT.jade).at(0, top - 1.75, 0, () => b.quad([(-w / 2 + 0.4) * s, 0, 0.1 * s], [(w / 2 - 0.4) * s, 0, 0.1 * s], [(w / 2 - 0.4) * s, 1.05, 0.1 * s], [(-w / 2 + 0.4) * s, 1.05, 0.1 * s]));
      }
      b.use('paint').boxAt(0, top - 2.3, 0, w - 0.5, 0.56, 0.5, { faces: 'fbd', uv: [0, 0.256, 1, 0.494] });
      gableHipRoof(b, plan, { seat, rise: 1.5, overhang: 1.5, style: roof, detail, curve: 1.6, ridgeSize: 0.6 });
    });
  }
}

/** 钟楼：石台券门，上层敞阁悬巨钟。 */
export function bellTower(b, detail, { style = 'celestial', glyphs }) {
  platform(b, rectPlan(17, 17), 1.4, { detail, footing: 4 });
  b.at(0, 1.4, 17 / 2 + 0.36, () => steps(b, 5, 1.4, { detail, rails: false }));
  b.at(0, 1.4, 0, () => {
    archedBase(b, { width: 12, depth: 12, height: 7, batter: 0.8, arches: [{ x: 0, half: 2, spring: 3 }], detail });
    const plan = rectPlan(12, 12);
    pavePlan(b, plan, 7, {});
    balustrade(b, plan, 7, { detail });
    const body = rectPlan(7.6, 7.6);
    const brackets = { tiers: 2, scale: 1, gap: 1.9 };
    let seat = storey(b, body, { y: 7, height: 5.2, radius: 0.3, bays: [3], infill: FACADES.open, detail, brackets });
    b.at(0, 12.4, 0, () => bell(b, 1.25, detail));
    if (glyphs) eavePlaque(b, detail, glyphs, { y: 11.2, z: 4.25, size: 0.85 });
    b.use('lacquer', TINT.oxblood).boxAt(0, 12.2, 0, 7.6, 0.5, 0.5);
    ceiling(b, body, seat.y - 0.1);
    const upper = clerestory(b, body, seat, { inset: 1.3, rise: 2, overhang: 2.9, band: 1.4, style: ROOFS[style], detail, curve: 1.4, radius: 0.26, bays: [3], brackets });
    seat = upper.seat;
    pyramidRoof(b, upper.plan, { seat, rise: 5, overhang: 2.9, style: ROOFS[style], detail, curve: 1.4, finial: 0.9 });
  });
}

/** 长廊：一侧敞开、一侧漏窗的连檐步廊。 */
export function corridor(b, detail, { bays = 12, span = 3.8, depth = 3.6, height = 3.4, style = 'celestial' }) {
  const plan = rectPlan(bays * span, depth);
  const brackets = { tiers: 1, scale: 0.75, gap: 1.9 };
  platform(b, expand(plan, 0.8), 0.45, { detail, footing: 0 });
  const seat = storey(b, plan, { y: 0.45, height, radius: 0.17, bays: [bays, 1], infill: (e) => (e === 2 ? 'window' : 'open'), detail, brackets, beam: 0.4, glow: 0.35 });
  ceiling(b, plan, seat.y - 0.05);
  const run = plan[1].half + 1.4;
  gableHipRoof(b, plan, { seat, rise: run * 0.62, overhang: 1.4, style: ROOFS[style], detail, curve: 1.2, ridgeSize: 0.6 });
}

/** 层坛：逐级内收的多边形石坛，正面设踏跺。tiers 为 [边心距, 高度]。 */
export function roundTerrace(b, detail, { tiers, sides = 16, rail = true, footing = 4 }) {
  let y = 0;
  tiers.forEach(([apothem, h], i) => {
    const plan = polygonPlan(sides, apothem);
    const width = Math.min(6, plan[0].half * 2 - 0.9);
    const gap = width / 2 + 0.4;
    b.at(0, y, 0, () => {
      platform(b, plan, h, { detail, footing: i ? 0 : footing });
      if (rail) balustrade(b, expand(plan, 0.3), h, { detail, gaps: (e) => (e === 0 ? [-gap, gap] : null) });
      b.at(0, h, apothem + 0.36, () => steps(b, width, h, { detail, rails: false }));
    });
    y += h;
  });
}

/** 归真殿：三重汉白玉台上的明堂式高阁——下方、中八角、上圆，合天地之数。 */
export function greatHall(b, detail, { glyphs }) {
  const style = ROOFS.celestial;
  const terraces = [[86, 3.4], [73, 3.2], [60, 3]];
  let y = 0;
  for (const [size, h] of terraces) {
    const plan = rectPlan(size, size);
    b.at(0, y, 0, () => {
      platform(b, plan, h, { detail, footing: y ? 0 : 4 });
      balustrade(b, expand(plan, 0.3), h, { detail, gaps: (e) => (e === 0 ? [-9, 9] : [-5, 5]) });
      plan.forEach((edge, e) => b.facing(edge, h, () => b.at(0, 0, 0.36, () => steps(b, e ? 8.6 : 16.6, h, { detail, ramp: e ? 0 : 5, tread: 0.31 }))));
    });
    y += h;
  }

  // 下层：方形回廊大殿，重檐
  const square = rectPlan(46, 46);
  const low = { tiers: 3, scale: 1.5, gap: 2.5 };
  let seat = storey(b, square, { y, height: 9.6, radius: 0.58, bays: [9], infill: FACADES.bright, recess: 4.2, detail, brackets: low, beam: 1.15 });
  hangLanterns(b, square, { y: y + 8.6, size: 1.35, detail, reach: 1.8, perEdge: 8 });
  const overhang = 5.6;
  const sill = skirtRoof(b, square, { seat, rise: 5.4, overhang, inset: 4.6, style, detail, curve: 1.15 });
  const upper = expand(square, -4.6);
  seat = storey(b, upper, { y: sill, height: 3.4, radius: 0.5, bays: [7], infill: () => 'window', detail, brackets: { ...low, scale: 1.3 }, beam: 0.8, base: false });
  gablePlaque(b, detail, glyphs, { y: sill, top: seat.y, z: upper[0].origin[1] + 0.9 });
  y = skirtRoof(b, upper, { seat, rise: 5.8, overhang: 5, inset: 4.8, style, detail, curve: 1.2 });
  const deck = expand(upper, -4.8);
  b.use('carved', TINT.marble);
  for (const edge of deck) b.facing(edge, y, () => b.quad([-edge.half, 0, 0], [edge.half, 0, 0], [edge.half, 1.4, 0], [-edge.half, 1.4, 0]));
  y += 1.4;
  pavePlan(b, deck, y, {});
  balustrade(b, deck, y, { detail });

  // 中层：八角楼，平座回栏
  const octagon = polygonPlan(8, 11.4);
  const mid = { tiers: 2, scale: 1.25, gap: 2.1 };
  seat = storey(b, octagon, { y, height: 7.4, radius: 0.44, bays: [3], infill: FACADES.bright, detail, brackets: mid, beam: 0.95 });
  hangLanterns(b, octagon, { y: y + 6.8, size: 1.1, detail, reach: 2 });
  y = skirtRoof(b, octagon, { seat, rise: 3.6, overhang: 4.4, inset: 2.2, style, detail, curve: 1.3 });

  // 上层：圆阁，双重圆檐
  const round = polygonPlan(16, 8.2);
  b.use('lacquer', TINT.oxblood).lathe([[9, y - 0.6], [9, y + 1.1]], detail === 2 ? 16 : 32);
  y += 1.1;
  balcony(b, round, { y, reach: 1.7, detail, rail: 1.1 });
  const high = { tiers: 2, scale: 1.1, gap: 1.9 };
  seat = storey(b, round, { y, height: 6.4, radius: 0.34, bays: [1], infill: FACADES.bright, detail, brackets: high, beam: 0.8, base: false });
  y = skirtRoof(b, round, { seat, rise: 2.6, overhang: 3.8, inset: 1.6, style, detail, curve: 0.35 });
  const crown = polygonPlan(16, 6.6);
  seat = storey(b, crown, { y, height: 2.2, radius: 0.28, bays: [1], infill: () => 'window', detail, brackets: high, beam: 0.5, base: false });
  coneRoof(b, { radius: 6.7, seat, rise: 8.6, overhang: 3.9, style, detail, finial: 2.1 });
}

/** 悬壁寮：自崖面挑出的楼阁，后身没入岩体，斜撑深入石壁。z = 0 为崖面。 */
export function cliffHouse(b, detail, { width = 11, depth = 5.4, floors = 2, height = 3, style = 'clay', sides = 0, bury = 3 }) {
  const roof = ROOFS[style];
  const brackets = { tiers: 1, scale: 0.8, gap: 1.6 };
  const tint = style === 'clay' ? TINT.timber : TINT.vermilion;
  const front = depth - 1.1;
  let plan = rectPlan(width, front + bury);
  const overhang = 1.7;
  b.at(0, 0, (front - bury) / 2, () => {
    cantilever(b, detail, { width: width + 2, from: -(front + bury) / 2, to: (front + bury) / 2 + 1 });
    let y = 0;
    let seat;
    for (let i = 0; i < floors; i++) {
      balcony(b, plan, { y, reach: 1, detail, tint });
      seat = storey(b, plan, { y, height: height * (1 - i * 0.06), radius: 0.15, bays: [Math.max(3, Math.round(width / 2.8)), 2], infill: FACADES.cell, detail, brackets, beam: 0.36, tint, base: false });
      if (i === floors - 1) break;
      y = skirtRoof(b, plan, { seat, rise: 1.1, overhang, inset: 0.5, style: roof, detail, curve: 1.5 }) + 0.45;
      plan = expand(plan, -0.5);
    }
    if (detail < 2) hangLanterns(b, [plan[0]], { y: seat.y - 0.5, size: 0.7, detail, reach: 1.2, perEdge: 2 });
    if (sides) pyramidRoof(b, plan, { seat, rise: (inradius(plan) + overhang) * 0.85, overhang, style: roof, detail, curve: 1.6, finial: 0.5 });
    else gableHipRoof(b, plan, { seat, rise: (plan[1].half + overhang) * 0.66, overhang, style: roof, detail, curve: 1.5, ridgeSize: 0.6 });
  });
}

/** 挑梁与斜撑：from..to 为 z 向范围，from 一端在岩体内。 */
export function cantilever(b, detail, { width, from, to, drop = 4.2, spacing = 2.4 }) {
  const count = Math.max(2, Math.round(width / spacing));
  b.use('wood', TINT.timber);
  b.boxAt(0, -0.3, (from + to) / 2, width, 0.3, to - from, { faces: 'fblrd' });
  if (detail === 2) return;
  for (let i = 0; i <= count; i++) {
    const x = (i / count - 0.5) * (width - 0.5);
    b.boxAt(x, -0.62, (from + to) / 2 + 0.15, 0.28, 0.34, to - from + 0.3, { faces: 'fblrd' });
    const foot = from + 0.4;
    b.sweep([[x, -drop, foot], [x, -0.6, to - 0.5]], [[-0.13, -0.13], [0.13, -0.13], [0.13, 0.13], [-0.13, 0.13]], { caps: false });
    b.boxAt(x, -drop * 0.55, (foot + to - 0.5) / 2 - (to - foot) * 0.3, 0.18, 0.22, (to - foot) * 0.6, { faces: 'fblrtd' });
  }
}

/** 草庐：木骨茅顶，供鹤台与孤礁所用。 */
export function hermitage(b, detail, { width = 8, depth = 5.4, style = 'clay', footing = 5 }) {
  hall(b, detail, {
    width, depth, bays: [3, 2], height: 3, style, facade: 'cell', base: 0.8, footing, margin: 1.4, stairs: 2.2, tiers: 1, lanterns: 2, ridge: 0.8, curve: 1.4,
  });
}
