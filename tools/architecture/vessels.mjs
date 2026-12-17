/** 舟船：乌篷船、福船与凌空的凤首灵舟。船首朝 +z，水线在 y = 0。 */
import { lerp } from '../lib/math.mjs';
import { pavilion } from './halls.mjs';
import { ROOFS, TINT, rectPlan } from './plan.mjs';
import { boxProfile, circleProfile, sides } from './profiles.mjs';
import { gableHipRoof } from './roof.mjs';
import { lantern } from './timber.mjs';

const SAILCLOTH = [0.62, 0.44, 0.27];
const SILK = [0.86, 0.84, 0.76];
const MAT = [0.13, 0.11, 0.085];

/** 船体线型：s 自船尾 0 到船首 1，给出该处半宽、龙骨与舷高。 */
const hullLines = ({ length, beam, draft, freeboard, bow, stern }) => (s) => {
  const t = s * 2 - 1;
  const fore = Math.max(0, t);
  const aft = Math.max(0, -t);
  return {
    z: (t * length) / 2,
    half: (beam / 2) * (1 - fore ** 2.4 * (1 - bow.width) - aft ** 2.4 * (1 - stern.width)),
    keel: -draft * (1 - fore ** 2.6 * bow.lift - aft ** 2.6 * stern.lift),
    rail: freeboard + fore ** 2.2 * bow.rise + aft ** 2.2 * stern.rise,
  };
};

/** 船壳、甲板与舷缘。range 截取船身的一段，断面处露出肋骨；返回各站位线型。 */
function hull(b, detail, { bulwark, fullness, ...form }, { shell, trim, deck = TINT.driftwood, range = [0, 1] }) {
  const nu = [30, 14, 8][detail];
  const nv = [8, 5, 3][detail];
  const at = hullLines(form);
  const rows = Array.from({ length: nu + 1 }, (_, i) => at(lerp(range[0], range[1], i / nu)));
  const skin = (side, inset) => (i, j) => {
    const { z, half, keel, rail } = rows[i];
    const a = (j / nv) * (Math.PI / 2);
    const floor = keel + inset;
    return [side * Math.max(0, half * Math.sin(a) ** fullness - inset), floor + (rail - floor) * (1 - Math.cos(a)), z];
  };
  const planks = (i, j) => [(j / nv) * 2.4, rows[i].z / 3];
  const broken = range[0] > 0 || range[1] < 1;
  b.use('wood', shell);
  for (const s of [1, -1]) {
    b.surface(nu, nv, skin(s, 0), planks, { flip: s > 0 });
    if (detail < 2) b.surface(nu, nv, skin(s, 0.09), planks, { flip: s < 0 });
  }
  for (const [row, order] of [[rows[0], -1], [rows[nu], 1]]) {
    if (row.half < 0.1 || broken) continue;
    const i = rows.indexOf(row);
    const edge = Array.from({ length: nv + 1 }, (_, j) => j);
    const ring = [...edge.map((j) => skin(1, 0)(i, j)), ...edge.slice(1).reverse().map((j) => skin(-1, 0)(i, j))];
    b.polygon(order > 0 ? ring : ring.reverse());
  }
  if (broken) {
    for (let i = 1; i < nu; i += 2) {
      for (const s of [1, -1]) b.sweep(Array.from({ length: nv + 1 }, (_, j) => skin(s, 0.12)(i, j)), boxProfile(0.12, 0.16), { caps: false, up: [0, 0, 1] });
    }
  } else {
    b.use('wood', deck).surface(
      1, nu,
      (i, j) => [(i * 2 - 1) * Math.max(0, rows[j].half - 0.06), rows[j].rail - bulwark, rows[j].z],
      (i, j) => [((i * 2 - 1) * rows[j].half) / 1.5, rows[j].z / 3],
      { flip: true },
    );
  }
  b.use('wood', trim);
  const thick = form.beam * 0.035;
  for (const s of [1, -1]) b.sweep(rows.map((r) => [s * r.half, r.rail, r.z]), boxProfile(thick, thick * 0.8));
  return rows;
}

/** 硬帆：竹条横撑的扇形帆。原点在桅脚，帆面沿 x 展开、鼓向 +z。 */
function battenedSail(b, detail, { mast, width, foot, height, battens = 7, tint }) {
  const at = (u, v) => [
    (u - 0.27) * width * (0.76 + 0.3 * Math.sin(Math.PI * (0.2 + 0.6 * v))),
    foot + height * v * (0.84 + 0.2 * u),
    mast * 0.018 + Math.sin(u * Math.PI) * width * 0.08 + Math.abs(Math.sin(v * battens * Math.PI)) * width * 0.02,
  ];
  b.use('wood', TINT.timber).lathe([[mast * 0.016, 0], [mast * 0.008, mast]], sides(detail, 10));
  const nu = [10, 6, 3][detail];
  const nv = battens * [4, 2, 1][detail];
  b.use('fabric', tint).surface(nu, nv, (i, j) => at(i / nu, j / nv), (i, j) => [((i / nu) * width) / 1.5, ((j / nv) * height) / 1.5]);
  if (detail === 2) return;
  b.use('wood', TINT.driftwood);
  for (let k = 0; k <= battens; k++) {
    const rod = Array.from({ length: 6 }, (_, i) => at(i / 5, k / battens)).map(([x, y, z]) => [x, y, z + 0.06]);
    b.sweep(rod, boxProfile(width * 0.012, width * 0.012), { caps: false });
  }
}

/** 长幡：自原点向 -z 飘开。 */
function pennant(b, detail, { length, width, tint }) {
  const n = [12, 6, 3][detail];
  b.use('fabric', tint, { sway: 1 }).surface(
    n, 1,
    (i, j) => {
      const t = i / n;
      return [Math.sin(t * 7) * length * 0.05 * t, (j - 0.5) * width * (1 - t * 0.8) - t * t * length * 0.16, -t * length];
    },
    (i, j) => [((i / n) * length) / 1.5, (j * width) / 1.5],
  );
}

/** 乌篷船。 */
export function sampan(b, detail) {
  hull(b, detail, {
    length: 8.4, beam: 2.1, draft: 0.4, freeboard: 0.42, bulwark: 0.34, fullness: 0.5,
    bow: { width: 0.4, lift: 1.3, rise: 0.6 }, stern: { width: 0.5, lift: 1.2, rise: 0.5 },
  }, { shell: [0.2, 0.15, 0.11], trim: TINT.timber });
  const arc = [14, 8, 5][detail];
  const canopy = (z0, z1, radius, tint) => {
    b.use('fabric', tint).surface(
      arc, 4,
      (i, j) => {
        const a = (i / arc - 0.5) * Math.PI;
        return [Math.sin(a) * radius, 0.36 + Math.cos(a) * radius * 1.12, lerp(z0, z1, j / 4)];
      },
      (i, j) => [(i / arc) * 3, j * 0.5],
      { flip: true },
    );
  };
  canopy(-1.9, 0.5, 0.96, MAT);
  canopy(0.1, 1.9, 1.03, MAT.map((c) => c * 1.5));
  if (detail < 2) {
    b.use('wood', TINT.driftwood);
    b.sweep([[0.4, 1.0, -2.7], [0.9, -0.5, -5.6]], boxProfile(0.07, 0.07));
    b.boxAt(0, 0.1, 2.6, 1.3, 0.12, 0.34).boxAt(0, 0.1, -2.9, 1.2, 0.12, 0.34);
    b.at(0, 0.5, 3.3, () => b.cylinder(0.04, 0.03, 1.7, 5));
  }
  b.at(0, 2.2, 3.3, () => lantern(b, 0.5, detail));
}

/** 断舟：登岛者凿沉的来时之船，只余半截搁在礁上。 */
export function wreck(b, detail) {
  hull(b, detail, {
    length: 15, beam: 3.8, draft: 1.1, freeboard: 0.9, bulwark: 0.6, fullness: 0.55,
    bow: { width: 0.36, lift: 1.1, rise: 1.5 }, stern: { width: 0.6, lift: 0.8, rise: 1 },
  }, { shell: [0.24, 0.21, 0.18], trim: [0.3, 0.27, 0.23], range: [0.46, 1] });
  b.use('wood', [0.26, 0.23, 0.2]).at(0.2, -0.8, 1.6, () => b.turned('Z', 0.22, () => b.cylinder(0.16, 0.12, 3.4, sides(detail, 8))));
}

/** 福船：三桅硬帆，艉楼高耸。 */
export function junk(b, detail) {
  const rows = hull(b, detail, {
    length: 36, beam: 9.4, draft: 3, freeboard: 2.4, bulwark: 1, fullness: 0.46,
    bow: { width: 0.44, lift: 0.95, rise: 2.4 }, stern: { width: 0.74, lift: 0.6, rise: 4 },
  }, { shell: [0.25, 0.16, 0.1], trim: TINT.oxblood });
  for (const [drop, tint, size] of [[0.9, TINT.ivory, 0.5], [1.5, TINT.vermilion, 0.26]]) {
    b.use('plaster', tint);
    for (const s of [1, -1]) b.sweep(rows.map((r) => [s * (r.half + 0.02), r.rail - drop, r.z]), boxProfile(0.14, size), { caps: false });
  }
  // 船首龙目
  for (const s of [1, -1]) {
    b.at(s * 3.2, 2.6, 15.2, () => b.turned('Z', -s * Math.PI * 0.5, () => {
      b.use('plaster', TINT.ivory).lathe([[0.66, 0], [0.62, 0.1], [0, 0.13]], sides(detail, 14));
      b.use('lacquer', TINT.ink).at(0.06, 0.1, 0.08, () => b.lathe([[0.34, 0], [0.3, 0.05], [0, 0.07]], sides(detail, 12)));
    }));
  }
  // 艉楼
  const house = rectPlan(5.6, 5.4);
  b.at(0, 4, -12.6, () => {
    for (const edge of house) {
      b.facing(edge, 0, () => {
        b.use('lacquer', TINT.oxblood).boxAt(0, 0, -0.1, edge.half * 2, 0.8, 0.2, { faces: 'ft' });
        b.use('lattice', TINT.white, { glow: 0.8 }).quad([-edge.half, 0.8, 0], [edge.half, 0.8, 0], [edge.half, 2.6, 0], [-edge.half, 2.6, 0], [0, 0.345, 4, 0.998]);
      });
    }
    gableHipRoof(b, house, { seat: { y: 2.6, reach: 0.1 }, rise: 1.5, overhang: 0.9, style: ROOFS.clay, detail, curve: 1.2, ridgeSize: 0.6 });
  });
  for (const [z, mast, width, yaw, tint] of [[10.5, 15, 6.4, 0.55, SAILCLOTH], [0.5, 23, 10.5, 0.45, SAILCLOTH], [-8.4, 13, 5.2, 0.6, SAILCLOTH]]) {
    const deck = 1.4 + Math.max(0, Math.abs(z) - 6) * 0.12;
    b.at(0, deck, z, () => {
      battenedSail(b, detail, { mast, width, foot: mast * 0.16, height: mast * 0.72, tint });
      b.at(0, mast, 0, () => pennant(b, detail, { length: mast * 0.16, width: 0.5, tint: TINT.crimson }));
    }, yaw);
  }
  for (const s of [1, -1]) b.at(s * 2.6, 8.2, -15.8, () => lantern(b, 1, detail));
}

/** 折扇状羽翼：以原点为轴，在 xy 平面内自 from 展开到 to；outer(t) 给出各向长度。 */
function plume(b, detail, { ribs, from, to, inner, outer, arch, tint }) {
  const per = [4, 2, 1][detail];
  const steps = (ribs - 1) * per;
  const at = (k, r) => {
    const t = k / steps;
    const a = lerp(from, to, t);
    const reach = outer(t) * (1 - 0.12 * Math.sin(((k % per) / per) * Math.PI));
    const d = lerp(inner, reach, r);
    return [Math.cos(a) * d, Math.sin(a) * d, arch * r * r * reach];
  };
  const rows = [6, 4, 2][detail];
  b.use('fabric', tint).surface(steps, rows, (i, j) => at(i, j / rows), (i, j) => [i * 0.4, j * 0.7], { flip: true });
  for (let i = 0; i < ribs; i++) {
    const rod = Array.from({ length: rows + 1 }, (_, j) => at(i * per, j / rows));
    b.use('gold').sweep(rod, boxProfile(0.2, 0.2), { scale: (t) => 1 - 0.65 * t, up: [0, 0, 1] });
    b.use('jade', TINT.white, { glow: 1 }).at(...rod[rows], () => b.lathe([[0, -0.3], [0.2, 0], [0, 0.3]], sides(detail, 8)));
  }
}

/** 凤首：颈项前扬，冠羽后掠。 */
function phoenixProw(b, detail) {
  const neck = [[0, -1.4, -2.6], [0, 0.2, -0.8], [0, 2.2, 0.5], [0, 4.2, 0.7], [0, 5.9, 0.2], [0, 6.9, 0.6], [0, 7.1, 1.4]];
  b.use('gold', [0.95, 0.85, 0.7]).sweep(neck, circleProfile(0.62, sides(detail, 12)), { scale: (t) => 1.25 - 0.8 * t, up: [0, 0, 1] });
  b.at(0, 7.1, 1.4, () => {
    b.turned('X', 1.2, () => b.lathe([[0, -0.6], [0.4, -0.3], [0.44, 0.1], [0.2, 0.6], [0.08, 1.2], [0, 1.5]], sides(detail, 12)));
    b.use('jade', TINT.white, { glow: 1 });
    for (const s of [1, -1]) b.at(s * 0.34, 0.14, 0.2, () => b.lathe([[0, -0.12], [0.12, 0], [0, 0.12]], sides(detail, 8)));
  });
  for (let i = 0; i < 5; i++) {
    const tilt = (i - 2) * 0.28;
    const crest = Array.from({ length: 7 }, (_, k) => {
      const t = k / 6;
      return [Math.sin(tilt) * t * 2.2, 7.3 + Math.sin(t * 2.4) * 1.5, 1.1 - t * 3.2 + Math.sin(t * 3) * 0.2];
    });
    b.use(i % 2 ? 'gold' : 'lacquer', i % 2 ? TINT.white : TINT.vermilion).sweep(crest, circleProfile(0.17, sides(detail, 7)), { scale: (t) => 1 - 0.75 * t });
  }
}

/** 灵舟：凤首扇尾，双翼张于两舷，舱楼悬灯。 */
export function skyship(b, detail) {
  const rows = hull(b, detail, {
    length: 38, beam: 7.6, draft: 3, freeboard: 1.2, bulwark: 0.25, fullness: 0.58,
    bow: { width: 0.1, lift: 1.5, rise: 3.6 }, stern: { width: 0.36, lift: 1.1, rise: 3 },
  }, { shell: [0.3, 0.075, 0.045], trim: TINT.vermilion });
  b.use('gold');
  for (const s of [1, -1]) {
    for (const drop of [0.34, 1.25]) b.sweep(rows.map((r) => [s * (r.half * (1 - drop * 0.035) + 0.05), r.rail - drop, r.z]), boxProfile(0.14, 0.16), { caps: false });
    for (let i = 0; i < rows.length - 1; i++) {
      const [p, q] = [rows[i], rows[i + 1]];
      b.use('railing', TINT.vermilion).quad([s * p.half, p.rail, p.z], [s * q.half, q.rail, q.z], [s * q.half, q.rail + 0.9, q.z], [s * p.half, p.rail + 0.9, p.z], [i, 0, i + 1, 1]);
    }
    b.use('gold');
  }
  b.use('jade', TINT.white, { glow: 1 }).sweep(rows.map((r) => [0, r.keel - 0.04, r.z]), boxProfile(0.4, 0.5));

  b.at(0, 3.2, 18.2, () => phoenixProw(b, detail));
  b.at(0, 2.6, -18, () => b.turned('X', -0.42, () => {
    plume(b, detail, { ribs: 9, from: 0.1, to: Math.PI - 0.1, inner: 0.8, outer: (t) => 6 + Math.sin(t * Math.PI) * 5.5, arch: -0.08, tint: [0.16, 0.5, 0.45] });
    b.at(0, 0, -0.5, () => plume(b, detail, { ribs: 7, from: 0.5, to: Math.PI - 0.5, inner: 0.8, outer: (t) => 4.2 + Math.sin(t * Math.PI) * 3.2, arch: -0.1, tint: [0.66, 0.1, 0.05] }));
  }));
  for (const s of [1, -1]) {
    const spread = s > 0 ? [-0.18, 1.02] : [Math.PI - 1.02, Math.PI + 0.18];
    b.at(s * 3, 0.2, 2.5, () => b.turned('Z', s * 0.3, () => b.turned('X', -Math.PI / 2, () => {
      plume(b, detail, { ribs: 8, from: spread[0], to: spread[1], inner: 0.8, outer: (t) => (s > 0 ? lerp(12.5, 6.5, t) : lerp(6.5, 12.5, t)), arch: 0.06, tint: SILK });
    })));
  }

  const deck = 0.95;
  b.at(0, deck, -5.5, () => pavilion(b, detail, { sides: 6, apothem: 2.1, height: 3, eaves: 2, base: 0.3, footing: 0.2, stairs: 1.2, curve: 1.6, finial: 0.6 }));
  b.at(0, deck, 6, () => {
    battenedSail(b, detail, { mast: 14, width: 8.6, foot: 2.6, height: 10, tint: SILK });
    b.at(0, 14, 0, () => pennant(b, detail, { length: 5.5, width: 0.8, tint: TINT.vermilion }));
  }, 0.8);
  for (const [i, s] of [[4, 1], [4, -1], [12, 1], [12, -1], [20, 1], [20, -1]]) {
    const row = rows[Math.round((i / 24) * (rows.length - 1))];
    b.at(s * (row.half + 0.35), row.rail + 0.1, row.z, () => lantern(b, 0.8, detail));
  }
}
