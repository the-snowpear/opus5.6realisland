/** 法器与陈设：鼎、钟、丹炉、浑天仪、巨剑、锁链、碑碣。 */
import { TINT } from './plan.mjs';
import { circleProfile, ringPoints, sides } from './profiles.mjs';
import { lantern } from './timber.mjs';

/** 圆环：绕 y 轴，截面为 w × h 的矩形。 */
export function band(b, radius, w, h, segments) {
  const [r0, r1] = [radius - w / 2, radius + w / 2];
  b.lathe([[r0, -h / 2], [r1, -h / 2], [r1, -h / 2], [r1, h / 2], [r1, h / 2], [r0, h / 2], [r0, h / 2], [r0, -h / 2]], segments);
}

/** 三足圆鼎。 */
export function ding(b, detail) {
  const n = sides(detail, 28);
  b.use('bronze');
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI;
    b.at(Math.sin(a) * 0.78, 0, Math.cos(a) * 0.78, () => b.lathe([[0.3, 0], [0.26, 0.14], [0.15, 0.4], [0.17, 0.8], [0.3, 1.2]], sides(detail, 10)), a);
  }
  b.at(0, 0.95, 0, () => {
    b.lathe([[0, 0], [0.7, 0.12], [1.1, 0.44], [1.24, 0.9], [1.14, 1.32], [1.02, 1.5], [1.3, 1.66], [1.32, 1.8], [1.32, 1.8], [1.14, 1.8], [1.14, 1.8], [0.96, 1.3], [0, 1.1]], n);
    b.use('carved', [0.18, 0.14, 0.09]).lathe([[1.22, 0.62], [1.26, 0.7], [1.26, 1.02], [1.2, 1.1]], n);
    b.use('bronze');
    for (const s of [-1, 1]) {
      const loop = [[-0.3, 1.7], [-0.36, 2.2], [-0.2, 2.5], [0.2, 2.5], [0.36, 2.2], [0.3, 1.7]].map(([x, y]) => [s * (1.2 + (y - 1.7) * 0.16), y, x]);
      b.sweep(loop, [[-0.08, -0.11], [0.08, -0.11], [0.08, 0.11], [-0.08, 0.11]], { up: [1, 0, 0] });
    }
  });
}

/** 梵钟，悬挂点在原点，向下垂。 */
export function bell(b, size, detail) {
  const n = sides(detail, 32);
  b.at(0, -2.7 * size, 0, () => {
    b.use('bronze').lathe([[1.1, 0], [1.16, 0.06], [1.12, 0.16], [1.0, 0.3], [0.96, 0.9], [0.9, 1.5], [0.76, 1.9], [0.5, 2.12], [0, 2.18]], n);
    b.lathe([[0, 1.9], [0.84, 1.4], [0.96, 0.1], [1.1, 0]], n);
    for (const y of [0.42, 0.98, 1.5]) b.at(0, y, 0, () => band(b, 0.97 - Math.max(0, y - 0.9) * 0.14, 0.08, 0.07, n));
    b.sweep([[-0.24, 2.1, 0], [-0.26, 2.45, 0], [0, 2.66, 0], [0.26, 2.45, 0], [0.24, 2.1, 0]], circleProfile(0.09, 6), { up: [0, 0, 1] });
  }, 0, size);
}

/** 八卦丹炉：三足、鼓腹、八门、重盖，炉门透出炉火。 */
export function furnace(b, detail) {
  const n = sides(detail, 48);
  const iron = [0.85, 0.8, 0.78];
  b.use('bronze', iron);
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) / 4) * Math.PI * 2;
    const leg = [[1.7, 2.9], [2.3, 2.4], [2.75, 1.5], [2.6, 0.7], [2.85, 0.15], [3.2, 0.12]];
    b.at(0, 0, 0, () => b.sweep(leg.map(([r, y]) => [0, y, r]), circleProfile(0.36, sides(detail, 10)), { scale: (t) => 1.25 - 0.45 * t, up: [1, 0, 0] }), a);
  }
  const belly = [[0.8, 2.3], [1.7, 2.45], [2.5, 3.0], [2.95, 3.9], [3.0, 4.7], [2.7, 5.6], [2.2, 6.1], [1.9, 6.3]];
  b.lathe(belly, n);
  b.use('gold', [0.9, 0.85, 0.8]);
  b.at(0, 3.25, 0, () => band(b, 2.76, 0.14, 0.2, n));
  b.at(0, 5.45, 0, () => band(b, 2.82, 0.14, 0.2, n));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.at(0, 4.35, 0, () => {
      const hole = Array.from({ length: 10 }, (_, k) => [Math.sin((k / 10) * Math.PI * 2) * -0.46, Math.cos((k / 10) * Math.PI * 2) * 0.62]);
      b.use('fabric', [1, 0.3, 0.06], { glow: 1 }).polygon(hole.map(([x, y]) => [x, y, 3.06]));
      const rim = hole.map(([x, y]) => [x, y, 3.05]);
      b.use('gold', [0.9, 0.85, 0.8]).sweep([...rim, rim[0]], circleProfile(0.07, 5), { closed: true, up: [0, 0, 1] });
    }, a);
  }
  // 炉颈、重檐炉盖与火焰宝珠
  b.use('bronze', iron).lathe([[1.9, 6.3], [2.1, 6.45], [2.1, 6.6], [1.7, 6.7], [1.62, 7.2]], n);
  b.use('fabric', [1, 0.34, 0.08], { glow: 1 }).lathe([[1.5, 6.72], [1.5, 7.2]], n);
  for (const [y, r, h] of [[7.2, 2.5, 0.9], [8.4, 1.6, 0.75]]) {
    b.use('bronze', iron).lathe([[r, y], [r * 1.02, y + 0.1], [r * 0.7, y + h * 0.45], [r * 0.42, y + h], [r * 0.4, y + h + 0.3]], sides(detail, 24));
    b.use('gold', [0.9, 0.85, 0.8]).at(0, y + 0.04, 0, () => band(b, r, 0.1, 0.12, sides(detail, 24)));
  }
  b.use('gold', TINT.white).lathe([[0.62, 9.45], [0.7, 9.6], [0.3, 9.8], [0.5, 10.1], [0.42, 10.5], [0.14, 10.8], [0, 11.3]], sides(detail, 16));
  for (const s of [-1, 1]) {
    b.at(s * 3.0, 4.9, 0, () => {
      b.use('bronze', iron).turned('Z', Math.PI / 2 - s * 0.25, () => b.sweep(ringPoints(sides(detail, 20), (a) => [Math.cos(a) * 0.62 - 0.5, 0, Math.sin(a) * 0.62]), circleProfile(0.1, 6), { closed: true }));
    });
  }
}

/** 浑天仪底座：十二龙柱托起地平环。 */
export function armillaryBase(b, detail, { radius }) {
  const n = sides(detail, 72);
  b.use('bronze').lathe([[radius * 0.36, 0], [radius * 0.36, 0.5], [radius * 0.26, 0.8], [radius * 0.1, 1.4], [radius * 0.08, radius * 0.42]], sides(detail, 24));
  b.at(0, radius + 1.2, 0, () => {
    band(b, radius * 1.1, 0.9, 0.36, n);
    b.use('carved', [0.5, 0.36, 0.14]);
    band(b, radius * 1.1, 0.96, 0.2, n);
  });
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    const r = radius * 1.1;
    const spine = [[r * 0.72, 0], [r * 0.84, radius * 0.22], [r * 1.12, radius * 0.5], [r * 0.98, radius * 0.82], [r, radius + 1.1]];
    b.use('bronze').at(0, 0, 0, () => b.sweep(spine.map(([x, y]) => [0, y, x]), circleProfile(0.3, sides(detail, 8)), { scale: (t) => 1.3 - 0.4 * t, up: [1, 0, 0] }), a);
    b.use('carved', TINT.marble).at(Math.sin(a) * r * 0.72, 0, Math.cos(a) * r * 0.72, () => b.lathe([[0.8, 0], [0.8, 0.4], [0.55, 0.6]], sides(detail, 12)));
  }
}

/** 浑天仪活动环：双环夹刻度，另附黄道珠饰。绕自身 y 轴转动。 */
export function armillaryRing(b, detail, { radius, width, beads = 0 }) {
  const n = sides(detail, 96);
  b.use('gold', TINT.white);
  for (const s of [-1, 1]) b.at(0, s * width * 0.5, 0, () => band(b, radius, 0.16, 0.16, n));
  b.use('carved', [0.36, 0.27, 0.12]);
  band(b, radius, 0.1, width, n);
  for (let i = 0; i < beads; i++) {
    const a = (i / beads) * Math.PI * 2;
    const star = i % 7 === 0;
    b.use(star ? 'jade' : 'gold', TINT.white, { glow: star ? 1 : 0 });
    b.at(Math.sin(a) * radius, 0, Math.cos(a) * radius, () => b.lathe([[0, -0.3], [0.26, 0], [0, 0.3]], sides(detail, 8)), a);
  }
}

/** 天球核心：玉髓星核。 */
export function starCore(b, detail, { radius }) {
  b.use('jade', TINT.white, { glow: 1 });
  const n = sides(detail, 24);
  b.lathe(Array.from({ length: 13 }, (_, i) => [Math.sin((i / 12) * Math.PI) * radius, -Math.cos((i / 12) * Math.PI) * radius]), n);
}

/** 玉玦：有缺口的玉环，卧于 xz 平面。 */
export function jadeSlitRing(b, detail, { radius }) {
  const slit = 0.16;
  const n = sides(detail, 64);
  const arc = (r) => Array.from({ length: n + 1 }, (_, i) => {
    const a = slit + (i / n) * (Math.PI * 2 - slit * 2);
    return [Math.sin(a) * r, 0, Math.cos(a) * r];
  });
  const w = radius * 0.3;
  const h = radius * 0.08;
  b.use('jade', TINT.white, { glow: 0.7 }).sweep(arc(radius), [[-w, -h * 0.5], [-w * 0.8, -h], [w * 0.8, -h], [w, -h * 0.5], [w, h * 0.5], [w * 0.8, h], [-w * 0.8, h], [-w, h * 0.5]]);
}

/** 剑：剑尖在原点、剑身向上，剑面朝 z。length 为全长；glow 为血槽中玉髓的亮度。 */
export function sword(b, detail, { length, glow = 0 }) {
  const blade = length * 0.76;
  const w = length * 0.034;
  const t = w * 0.26;
  const n = sides(detail, 14);
  // 剑刃横截面的右半：刃口 → 剑脊 → 血槽，左半与背面由对称得到
  const facets = [['steel', TINT.white, 1, 0, 0.3, 1, 0], ['steel', [0.5, 0.54, 0.58], 0.3, 1, 0.12, 0.6, 0], ['jade', TINT.white, 0.12, 0.6, 0, 0.6, glow]];
  const rows = [0, 0.025, 0.05, 0.075, 0.1, 0.4, 0.7, 1];
  const taper = (k) => Math.min(1, k / 0.1) * (1 - 0.14 * k);
  for (const face of [1, -1]) {
    for (const hand of [1, -1]) {
      for (const [layer, tint, x0, z0, x1, z1, light] of facets) {
        b.use(layer, tint, { glow: light });
        for (let i = 0; i < rows.length - 1; i++) {
          const p = (x, z, k) => [x * w * taper(k) * hand, k * blade, z * t * Math.min(1, taper(k) * 1.2) * face];
          const quad = [p(x1, z1, rows[i]), p(x0, z0, rows[i]), p(x0, z0, rows[i + 1]), p(x1, z1, rows[i + 1])];
          b.quad(...(face * hand > 0 ? quad : [quad[1], quad[0], quad[3], quad[2]]));
        }
      }
    }
  }
  const fitting = [0.86, 0.8, 0.72];
  b.at(0, blade, 0, () => {
    // 剑格：如意云头，两翼上扬
    const wing = [[0, -0.95], [0.5, -0.5], [1.25, -0.62], [2.1, -0.2], [2.75, 0.62], [2.5, 1.02], [1.9, 0.74], [1.2, 0.5], [0.62, 0.95], [0, 1.1]];
    const outline = [...wing, ...wing.slice(1, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => [x * w, y * w]);
    b.use('bronze', [0.9, 0.8, 0.7]).extrude(outline, t * 3.4);
    b.use('gold', fitting).extrude(outline.map(([x, y]) => [x * 0.8, y * 0.74]), t * 4.4);
    b.use('jade', TINT.white, { glow: glow * 0.8 });
    for (const s of [1, -1]) b.at(0, w * 0.1, s * t * 2.2, () => b.turned('X', (s * Math.PI) / 2, () => b.lathe([[w * 0.42, 0], [w * 0.36, w * 0.14], [0, w * 0.2]], n)));
    // 剑柄缠绳，剑首为环
    b.use('carved', TINT.oxblood).lathe([[w * 0.4, w], [w * 0.5, length * 0.07], [w * 0.36, length * 0.19]], n);
    b.use('gold', fitting);
    for (const y of [0.06, 0.1, 0.14]) b.at(0, length * y, 0, () => band(b, w * 0.46, w * 0.14, w * 0.14, n));
    b.lathe([[w * 0.36, length * 0.185], [w * 0.62, length * 0.196], [w * 0.4, length * 0.21]], n);
    b.at(0, length * 0.226, 0, () => b.turned('X', Math.PI / 2, () => b.sweep(ringPoints(sides(detail, 24), (a) => [Math.cos(a) * w * 0.86, 0, Math.sin(a) * w * 0.86]), circleProfile(w * 0.22, sides(detail, 8)), { closed: true })));
  });
}

/** 巨链的一环：长轴沿 x，节距为 1（由实例缩放决定实际大小）。 */
export function chainLink(b, detail) {
  const half = 0.42;
  const r = 0.3;
  const n = [9, 5, 3][detail];
  const arc = (cx, from) => Array.from({ length: n + 1 }, (_, i) => {
    const a = from + (i / n) * Math.PI;
    return [cx + Math.cos(a) * r, 0, Math.sin(a) * r];
  });
  const path = [...arc(half, -Math.PI / 2), ...arc(-half, Math.PI / 2)];
  b.use('bronze', [0.42, 0.4, 0.4]).sweep([...path, path[0]], circleProfile(0.105, [8, 5, 3][detail]), { closed: true });
}

/** 一行立体字：竖排自上而下，横排依古制自右向左。当前材质即字色。 */
function lettering(b, glyphs, { size, relief, vertical }) {
  const middle = (glyphs.length - 1) / 2;
  glyphs.forEach((shapes, i) => {
    const offset = (middle - i) * size * 1.08;
    b.at(vertical ? 0 : offset, vertical ? offset : 0, 0, () => {
      for (const { outline, holes } of shapes) b.extrude(outline, relief / size, holes);
    }, 0, size);
  });
}

/** 斗匾：群青地、鎏金字，四边花板外撇。下缘中点在原点，字面朝 z。 */
export function plaque(b, detail, { glyphs, size, vertical = false }) {
  const run = size * (glyphs.length * 1.08 + 0.4);
  const [w, h] = vertical ? [size * 1.4, run] : [run, size * 1.4];
  const depth = size * 0.16;
  const flare = size * 0.3;
  const rim = (grow, z) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x * (w / 2 + grow), y * (h / 2 + grow), z]);
  b.at(0, h / 2 + flare, depth, () => {
    b.use('lacquer', [0.016, 0.045, 0.1]).quad(...rim(0, 0));
    b.use('lacquer', TINT.oxblood).boxAt(0, -h / 2, -depth / 2, w, h, depth, { faces: 'blrtd' });
    const loops = [rim(0, 0), rim(size * 0.06, size * 0.05), rim(flare, flare * 0.55), rim(flare, flare * 0.3)];
    loops.slice(1).forEach((outer, k) => {
      const inner = loops[k];
      b.use(k === 1 ? 'carved' : 'gold', k === 1 ? [0.62, 0.4, 0.12] : TINT.white);
      for (let e = 0; e < 4; e++) b.quad(outer[e], outer[(e + 1) % 4], inner[(e + 1) % 4], inner[e]);
    });
    if (detail < 2) b.use('gold', TINT.white).at(0, 0, size * 0.03, () => lettering(b, glyphs, { size, relief: size * 0.09, vertical }));
  });
}

/** 石碑，立于赑屃座上；glyphs 为朱砂碑文。 */
export function stele(b, detail, { glyphs } = {}) {
  b.use('stone', TINT.bluestone).box(2.4, 0.5, 3.6, { faces: 'fblrt' });
  b.at(0, 0.5, 0, () => {
    b.lathe([[1.35, 0], [1.3, 0.3], [0.9, 0.75], [0, 0.95]], sides(detail, 12));
    b.at(0, 0.2, 1.5, () => b.lathe([[0, 0], [0.34, 0.15], [0.38, 0.5], [0.2, 0.8], [0, 0.86]], sides(detail, 8)));
    b.boxAt(0, 0.7, 0, 1.5, 3.6, 0.42);
    b.use('carved', TINT.bluestone).boxAt(0, 4.3, 0, 1.76, 1, 0.56);
    b.at(0, 5.3, 0, () => b.extrude([[-0.88, 0], [0.88, 0], [0.62, 0.42], [0, 0.6], [-0.62, 0.42]], 0.56));
    if (!glyphs || detail === 2) return;
    b.use('lacquer', TINT.vermilion).at(0, 2.55, 0.22, () => lettering(b, glyphs, { size: Math.min(1.1, 3.3 / (glyphs.length * 1.08)), relief: 0.03, vertical: true }));
  });
}
/** 灯杆：石座木杆，挑出一盏纱灯。 */
export function lanternPost(b, detail) {
  b.use('stone', TINT.pale).lathe([[0.34, 0], [0.34, 0.24], [0.24, 0.42]], sides(detail, 8));
  b.use('lacquer', TINT.oxblood).lathe([[0.1, 0.4], [0.08, 4.1]], sides(detail, 8));
  b.boxAt(0.42, 3.86, 0, 1.3, 0.12, 0.12);
  b.at(0, 4.1, 0, () => b.use('gold').lathe([[0.1, 0], [0.16, 0.12], [0, 0.34]], sides(detail, 8)));
  b.at(0.9, 3.86, 0, () => lantern(b, 0.85, detail));
}

/** 悬于檐下或绳上的单盏灯笼。 */
export const hangingLantern = (b, detail, { size = 1, tint } = {}) => lantern(b, size, detail, tint);
