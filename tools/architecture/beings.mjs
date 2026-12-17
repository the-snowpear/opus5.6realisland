/** 生灵：宗门弟子、御剑者与丹顶鹤。面朝 +z，足底在 y = 0。 */
import { Vector3 } from 'three';
import { lerp } from '../lib/math.mjs';
import { sword } from './ornaments.mjs';
import { TINT } from './plan.mjs';
import { boxProfile, circleProfile, sides } from './profiles.mjs';

const SKIN = [0.66, 0.43, 0.31];
const HAIR = [0.022, 0.02, 0.02];
const PLUMAGE = [0.93, 0.93, 0.9];
const DARK = [0.03, 0.03, 0.035];

const ellipsoid = (b, [x, y, z], [rx, ry, rz], n) => {
  const rows = Math.max(4, Math.round(n * 0.6));
  b.surface(
    n, rows,
    (i, j) => {
      const a = (i / n) * Math.PI * 2;
      const e = (j / rows - 0.5) * Math.PI;
      return [x + Math.sin(a) * Math.cos(e) * rx, y + Math.sin(e) * ry, z + Math.cos(a) * Math.cos(e) * rz];
    },
    (i, j) => [(i / n) * 0.4, (j / rows) * 0.3],
    { closed: true },
  );
};

/** 衣袍各高度的截面 [高, 半宽, 半厚]，自下摆至领口。 */
const ROBE = [
  [0.03, 0.31, 0.25], [0.2, 0.275, 0.215], [0.45, 0.24, 0.18], [0.7, 0.2, 0.15], [0.92, 0.163, 0.122], [1.04, 0.158, 0.118],
  [1.2, 0.188, 0.128], [1.35, 0.205, 0.115], [1.44, 0.14, 0.09], [1.5, 0.056, 0.056],
];

/** 臂的走向：肩 → 肘 → 腕（右侧，左侧镜像）。 */
const POSES = {
  stand: [[0.17, 1.37, 0], [0.275, 1.13, 0.05], [0.045, 1.12, 0.27]],
  ride: [[0.17, 1.37, 0], [0.36, 1.2, -0.14], [0.5, 1.16, -0.46]],
  sweep: [[0.17, 1.37, 0.02], [0.26, 1.15, 0.16], [0.07, 1.06, 0.36]],
};

/**
 * 人物：robe 外袍、trim 领缘与束带的配色；pose 见 POSES；long 为披发。
 * 御剑时衣摆与大袖向后飞扬。
 */
export function figure(b, detail, { robe, trim, pose = 'stand', long = false, broom = false }) {
  const n = [40, 15, 6][detail];
  const pleats = [8, 5, 0][detail];
  const riding = pose === 'ride';
  const rows = detail === 0 ? ROBE : ROBE.filter((_, i) => (detail === 1 ? i % 2 === 0 || i === 9 : [0, 4, 7, 9].includes(i)));
  const trail = (y) => (riding ? -0.5 * Math.max(0, 1 - y / 0.95) ** 1.6 : 0);
  const body = (inflate) => (i, j) => {
    const [y, rx, rz] = rows[j];
    const a = (i / n) * Math.PI * 2;
    const fold = 1 + (pleats ? 0.1 : 0) * Math.max(0, 1 - y / 0.95) ** 0.7 * (Math.sin(a * pleats + y * 2) + 0.45 * Math.sin(a * 3 + 1));
    return [Math.sin(a) * rx * fold * inflate, y + (riding ? Math.max(0, -Math.cos(a)) * 0.12 * Math.max(0, 1 - y / 0.9) : 0), Math.cos(a) * rz * fold * inflate + trail(y)];
  };
  const drift = (i, j) => ({ sway: Math.max(0, 1 - rows[j][0] / 0.8) * (riding ? 1 : 0.3) });
  b.use('fabric', robe).surface(n, rows.length - 1, body(1), (i, j) => [(i / n) * 1.2, rows[j][0] / 1.5], { closed: true, traits: drift });
  // 下摆镶边：紧贴衣袍最低的一圈
  if (detail < 2) {
    const hem = (i, j) => body(1.02)(i, 0).map((c, k) => lerp(c, body(1.02)(i, 1)[k], j * 0.5));
    b.use('fabric', trim).surface(n, 1, hem, (i, j) => [(i / n) * 1.2, j * 0.06], { closed: true, traits: (i) => drift(i, 0) });
  }

  // 大袖：袖口宽垂
  const arm = POSES[pose];
  const along = [8, 4, 2][detail];
  const around = [10, 6, 4][detail];
  for (const s of [1, -1]) {
    const [p0, p1, p2] = arm.map(([x, y, z]) => new Vector3(x * s, y, z));
    const at = (t) => p0.clone().multiplyScalar((1 - t) ** 2).addScaledVector(p1, 2 * t * (1 - t)).addScaledVector(p2, t * t);
    b.use('fabric', robe).surface(
      around, along,
      (i, j) => {
        const t = j / along;
        const tangent = at(Math.min(1, t + 0.02)).sub(at(Math.max(0, t - 0.02))).normalize();
        const side = new Vector3().crossVectors(tangent, new Vector3(0, 1, 0)).normalize();
        const a = -(i / around) * Math.PI * 2;
        const r = lerp(0.085, 0.06, t);
        const drop = Math.max(0, -Math.sin(a)) * (0.04 + 0.42 * t * t);
        const p = at(t).addScaledVector(side, Math.cos(a) * r);
        return [p.x, p.y + Math.sin(a) * r - drop * (riding ? 0.6 : 1), p.z - (riding ? drop * 0.7 : 0)];
      },
      (i, j) => [(i / around) * 0.7, (j / along) * 0.5],
      { closed: true, traits: (i, j) => ({ sway: (j / along) * (riding ? 0.8 : 0.25) }) },
    );
    if (detail < 2) {
      b.use('plaster', SKIN);
      ellipsoid(b, [p2.x, p2.y - 0.01, p2.z], [0.028, 0.026, 0.045], 6);
    }
  }

  // 束带、交领与垂绦
  const waist = Math.min(n, 18);
  const sash = [[0.95, 0.175, 0.134], [1.05, 0.17, 0.13]];
  b.use('fabric', trim).surface(waist, 1, (i, j) => { const a = (i / waist) * Math.PI * 2; return [Math.sin(a) * sash[j][1], sash[j][0], Math.cos(a) * sash[j][2]]; }, (i, j) => [(i / waist) * 0.7, j * 0.1], { closed: true });
  if (detail < 2) {
    for (const s of [1, -1]) b.sweep([[s * 0.06, 1.475, 0.045], [s * 0.035, 1.36, 0.118], [-s * 0.03, 1.2, 0.135], [-s * 0.08, 1.04, 0.112]], boxProfile(0.034, 0.014), { caps: false, up: [0, 0, 1] });
    const ribbon = [5, 3][detail];
    for (const s of [1, -1]) {
      b.surface(
        1, ribbon,
        (i, j) => { const t = j / ribbon; const y = 0.96 - t * 0.6; return [s * 0.035 + (i - 0.5) * 0.045, y, 0.135 + t * 0.09 + trail(y) * 0.9]; },
        (i, j) => [i * 0.05, (j / ribbon) * 0.4],
        { flip: true, traits: (i, j) => ({ sway: j / ribbon }) },
      );
    }
  }

  // 头、发与束冠
  const round = [14, 8, 6][detail];
  b.use('plaster', SKIN);
  ellipsoid(b, [0, 1.615, 0.018], [0.074, 0.104, 0.088], round);
  b.use('fabric', HAIR);
  ellipsoid(b, [0, 1.648, -0.018], [0.083, 0.096, 0.09], round);
  ellipsoid(b, [0, 1.772, -0.025], [0.034, 0.042, 0.034], Math.max(5, round >> 1));
  if (detail < 2) b.use('gold').at(0, 1.755, -0.025, () => b.turned('Z', Math.PI / 2, () => b.at(0, -0.08, 0, () => b.cylinder(0.007, 0.007, 0.16, 5))));
  if (long || riding) {
    const strands = [6, 4, 2][detail];
    b.use('fabric', HAIR).surface(
      2, strands,
      (i, j) => {
        const t = j / strands;
        const back = riding ? t * 0.42 : 0.05 + t * 0.06;
        return [(i - 1) * 0.065 * (1 - t * 0.4), 1.68 - t * (riding ? 0.22 : 0.52), -0.09 - back];
      },
      (i, j) => [i * 0.1, (j / strands) * 0.4],
      { traits: (i, j) => ({ sway: (j / strands) * 0.9 }) },
    );
  }
  if (broom) {
    b.use('wood', TINT.driftwood).sweep([[0.12, 1.45, 0.2], [-0.12, 0.28, 0.62]], circleProfile(0.014, 5));
    b.use('wood', [0.5, 0.38, 0.2]).sweep([[-0.1, 0.36, 0.59], [-0.18, 0.0, 0.73]], circleProfile(0.09, [8, 6, 4][detail]), { scale: (t) => 0.35 + t });
  }
}

/** 御剑弟子：长剑平托足下，剑尖朝前。 */
export function swordRider(b, detail, { length = 3.6, ...look }) {
  b.at(0, 0.02, length * 0.44, () => b.turned('X', -Math.PI / 2, () => sword(b, detail, { length, glow: 1 })));
  b.at(0, 0.06, 0, () => figure(b, detail, { ...look, pose: 'ride' }));
}

/** 沿 z 的梭形躯干：stations 为 [z, 高, 半径]。 */
function torso(b, stations, n) {
  b.surface(
    n, stations.length - 1,
    (i, j) => { const a = (i / n) * Math.PI * 2; const [z, y, r] = stations[j]; return [Math.sin(a) * r, y + Math.cos(a) * r, z]; },
    (i, j) => [(i / n) * 0.5, j * 0.12],
    { flip: true, closed: true },
  );
}

/** 鹤首：赤顶、玄颈、长喙。forward 为喙的俯仰。 */
function craneHead(b, [x, y, z], pitch, n) {
  b.at(x, y, z, () => b.turned('X', pitch, () => {
    b.use('fabric', PLUMAGE);
    ellipsoid(b, [0, 0, 0], [0.034, 0.036, 0.06], n);
    b.use('fabric', [0.75, 0.03, 0.02]);
    ellipsoid(b, [0, 0.016, 0.006], [0.026, 0.026, 0.042], Math.max(5, n - 2));
    b.use('plaster', [0.24, 0.22, 0.15]).turned('X', Math.PI / 2, () => b.lathe([[0.016, 0.045], [0.011, 0.12], [0, 0.23]], 5));
  }));
}

/** 翔鹤：翼展约三米，翅上顶点记下到肩的距离供振翅。 */
export const WING_REACH = 1.6;
export function crane(b, detail) {
  const n = [10, 7, 5][detail];
  b.use('fabric', PLUMAGE);
  torso(b, [[-0.5, 0.01, 0.012], [-0.36, 0.0, 0.075], [-0.12, 0, 0.125], [0.12, 0.0, 0.12], [0.28, 0.01, 0.075], [0.4, 0.02, 0.045]], n);
  b.sweep([[0, 0.02, 0.36], [0, 0.03, 0.52]], circleProfile(0.044, n), { caps: false, up: [1, 0, 0] });
  b.use('fabric', DARK).sweep([[0, 0.03, 0.5], [0, 0.055, 0.72], [0, 0.09, 0.9]], circleProfile(0.036, n), { scale: (t) => 1 - 0.25 * t, up: [1, 0, 0] });
  craneHead(b, [0, 0.1, 0.94], 0.06, n + 1);
  for (const s of [1, -1]) b.use('plaster', DARK).sweep([[s * 0.045, -0.06, -0.26], [s * 0.035, -0.05, -0.7], [s * 0.03, -0.05, -1.18]], circleProfile(0.012, 4), { up: [1, 0, 0] });

  const traits = (x) => ({ span: Math.min(1, Math.abs(x) / WING_REACH) });
  const lead = (t) => 0.24 + 0.1 * Math.sin(t * Math.PI * 0.9) - 0.16 * t ** 3;
  const chord = (t) => 0.46 - 0.1 * t + 0.05 * Math.sin(t * Math.PI);
  const across = [8, 5, 3][detail];
  for (const s of [1, -1]) {
    const at = (t, c) => [s * (0.06 + 1.02 * t), 0.05 + 0.07 * Math.sin(t * Math.PI * 0.8) + 0.035 * Math.sin(c * Math.PI), lead(t) - chord(t) * c];
    const panel = (c0, c1, rows, tint) => b.use('fabric', tint).surface(
      across, rows, (i, j) => at(i / across, lerp(c0, c1, j / rows)), (i, j) => [i * 0.14, j * 0.12],
      { flip: s < 0, traits: (i) => traits(at(i / across, 0)[0]) },
    );
    panel(0, 0.55, [3, 2, 1][detail], PLUMAGE);
    panel(0.55, 1, 1, DARK);
    // 初级飞羽：指状散开
    b.use('fabric', PLUMAGE);
    const feathers = [8, 6, 4][detail];
    for (let f = 0; f < feathers; f++) {
      const t = f / (feathers - 1);
      const root = at(lerp(0.78, 1, t), lerp(0.62, 0.08, t));
      const angle = lerp(1.25, 0.1, t);
      const length = 0.5 + 0.12 * Math.sin(t * Math.PI);
      const dir = [s * Math.cos(angle), -Math.sin(angle)];
      const wide = (0.085 * 8) / feathers;
      const rib = (k, e) => {
        const w = wide * (k < 0.5 ? 1 : 1 - (k - 0.5) * 1.6) * e;
        return [root[0] + dir[0] * length * k - dir[1] * w, root[1] + 0.05 * k * k, root[2] + dir[1] * length * k + dir[0] * w];
      };
      b.surface(1, 2, (i, j) => rib(j / 2, i - 0.5), (i, j) => [i * 0.06, j * 0.15], { flip: s > 0, traits: (i, j) => traits(rib(j / 2, 0)[0]) });
    }
  }
}

/** 立鹤：敛翅长颈，独立于台。 */
export function craneStanding(b, detail, { graze = false }) {
  const n = [12, 8, 5][detail];
  b.use('plaster', DARK);
  b.sweep([[0.04, 0, 0.02], [0.045, 0.34, -0.03], [0.05, 0.68, 0.02]], circleProfile(0.013, 5), { up: [0, 0, 1] });
  b.sweep([[-0.04, graze ? 0 : 0.36, graze ? 0.1 : 0.14], [-0.05, 0.38, -0.02], [-0.05, 0.68, 0.02]], circleProfile(0.013, 5), { up: [0, 0, 1] });
  b.at(0, 0.82, 0, () => b.turned('X', graze ? 0.28 : -0.32, () => {
    b.use('fabric', PLUMAGE);
    torso(b, [[-0.42, -0.02, 0.03], [-0.26, 0.0, 0.1], [-0.02, 0, 0.155], [0.16, 0.0, 0.14], [0.3, 0.02, 0.075], [0.36, 0.03, 0.048]], n);
    b.use('fabric', DARK);
    torso(b, [[-0.56, -0.06, 0.015], [-0.44, -0.02, 0.07], [-0.28, 0.02, 0.085], [-0.14, 0.05, 0.05]], n);
  }));
  const neck = graze
    ? [[0, 0.78, 0.3], [0, 0.72, 0.48], [0, 0.46, 0.6], [0, 0.22, 0.66]]
    : [[0, 0.94, 0.3], [0, 1.06, 0.4], [0, 1.24, 0.34], [0, 1.42, 0.32], [0, 1.52, 0.38]];
  b.use('fabric', DARK).sweep(neck, circleProfile(0.042, n), { scale: (t) => 1.15 - 0.4 * t, up: [1, 0, 0] });
  craneHead(b, graze ? [0, 0.19, 0.69] : [0, 1.54, 0.42], graze ? 1.1 : 0.12, n);
}
