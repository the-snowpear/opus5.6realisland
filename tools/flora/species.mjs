/**
 * 草木建模。构造函数形如 (b, detail, params)，detail 为 0 精细 / 1 中景 / 2 远景 / 3 剪影（仅乔木），根部在原点。
 * 枝叶由贴有叶簇纹理的面片组成，法线取自树冠体积而非面片本身，使整冠受光柔和连贯。
 * 每团枝叶各用独立随机序列，主干与枝位因而在各级细节间保持一致，换级时树形不跳变。
 */
import { Vector3 } from 'three';
import { createRng, lerp, saturate, smoothstep } from '../lib/math.mjs';

const TAU = Math.PI * 2;
const GOLDEN = 2.39996323;
const UP = new Vector3(0, 1, 0);
const v3 = (p) => new Vector3(...p);
const fork = (rng) => createRng(Math.floor(rng() * 1e9));
const polar = (angle, radius, y) => [Math.cos(angle) * radius, y, Math.sin(angle) * radius];

/** 圆管：沿 path 放样，radius(t) 为沿程半径，法线平滑。 */
function tube(b, path, radius, segments, { tint = [1, 1, 1], open = 1, sway = 0, plain = false } = {}) {
  const points = path.map(v3);
  const rings = points.map((p, i) => {
    const tangent = points[Math.min(i + 1, points.length - 1)].clone().sub(points[Math.max(0, i - 1)]).normalize();
    const side = new Vector3().crossVectors(tangent, Math.abs(tangent.y) > 0.95 ? new Vector3(1, 0, 0) : UP).normalize();
    return { p, side, up: new Vector3().crossVectors(side, tangent), r: radius(i / (points.length - 1)) };
  });
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + points[i].distanceTo(points[i - 1]));
  b.use('bark', tint, { open, sway });
  const [sw, sh] = b.layers.bark.size;
  const around = Math.max(1, Math.round((radius(0) * TAU) / sw));
  b.surface(
    segments, points.length - 1,
    (i, j) => {
      const { p, side, up, r } = rings[j];
      const a = (i / segments) * TAU;
      return p.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).toArray();
    },
    (i, j) => (plain ? [0.31, 0.42] : [(i / segments) * around, lengths[j] / sh]),
    { closed: true },
  );
}

/**
 * 一片枝叶：自 root 沿 direction 伸展，叶面朝向 face，末端按 droop 下垂。
 * shade(p) 返回 { normal, open }；steps 为长度方向分段。
 */
function spray(b, { root, direction, face, length, width, shade, steps = 1, droop = 0, sway = 1 }) {
  const along = v3(direction).normalize();
  const side = new Vector3().crossVectors(along, v3(face)).normalize().multiplyScalar(width / 2);
  const base = b.count;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const center = v3(root).addScaledVector(along, length * t);
    center.y -= droop * length * t * t;
    for (const s of [-1, 1]) {
      const p = center.clone().addScaledVector(side, s).toArray();
      const { normal, open } = shade(p);
      b.vertex(p, normal, [s < 0 ? 0 : 1, t], { sway: sway * (0.25 + 0.75 * t), open });
    }
    if (i) {
      const o = base + (i - 1) * 2;
      b.triangle(o, o + 1, o + 3);
      b.triangle(o, o + 3, o + 2);
    }
  }
}

/** 折线按比例 t 取点。 */
function pointAt(path, t) {
  const x = saturate(t) * (path.length - 1);
  const i = Math.min(path.length - 2, Math.floor(x));
  return path[i].map((c, a) => lerp(c, path[i + 1][a], x - i));
}

const NEEDLES = [1, 1, 1];

/** 松的一盘枝叶：扁平如云，枝簇自盘心向四周平展、微微上扬。 */
function cloudPad(b, detail, { rng, center, radius, shadeScale, tint }) {
  const thickness = radius * 0.34;
  const shade = ([x, y, z]) => {
    const [dx, dy, dz] = [x - center[0], y - center[1], z - center[2]];
    const n = new Vector3((dx / radius) * 0.75, 0.9, (dz / radius) * 0.75).normalize();
    return { normal: n.toArray(), open: shadeScale * lerp(0.42, 1, smoothstep(-thickness * 0.5, thickness, dy)) };
  };
  b.use('pine', tint);
  const rosette = (count, { inner, length, width, tilt, steps = 1 }) => {
    const phase = rng.range(0, TAU);
    for (let i = 0; i < count; i++) {
      const a = phase + (i / count) * TAU + rng.range(-0.3, 0.3);
      const rise = rng.range(...tilt);
      const root = [center[0] + Math.cos(a) * radius * inner, center[1] + rng.range(-0.1, 0.12) * radius, center[2] + Math.sin(a) * radius * inner];
      const direction = [Math.cos(a) * Math.cos(rise), Math.sin(rise), Math.sin(a) * Math.cos(rise)];
      const roll = rng.range(-0.5, 0.5);
      const face = [-Math.cos(a) * Math.sin(rise) - Math.sin(a) * roll, Math.cos(rise), -Math.sin(a) * Math.sin(rise) + Math.cos(a) * roll];
      spray(b, { root, direction, face, length: radius * length * rng.range(0.85, 1.15), width: radius * width, shade, steps, droop: 0.12, sway: 0.5 });
    }
  };
  if (detail === 0) {
    rosette(7, { inner: 0.3, length: 0.86, width: 0.82, tilt: [0.02, 0.34], steps: 2 });
    rosette(5, { inner: 0.08, length: 0.72, width: 0.74, tilt: [0.3, 0.75] });
    rosette(3, { inner: 0.04, length: 0.62, width: 0.8, tilt: [0.9, 1.35] });
  } else if (detail === 1) {
    rosette(4, { inner: 0.12, length: 1.05, width: 1.2, tilt: [0.08, 0.36] });
    rosette(2, { inner: 0.02, length: 0.66, width: 1.2, tilt: [0.85, 1.3] });
  } else if (detail === 2) {
    rosette(3, { inner: 0, length: 1.15, width: 1.5, tilt: [0.16, 0.42] });
  } else {
    rosette(1, { inner: -0.95, length: 2, width: 1.75, tilt: [0.2, 0.42] });
  }
}

/** 干形：自根部起，按 heading 倾斜并来回扭转。 */
function twistedTrunk(rng, { height, lean, twist, heading, steps }) {
  const phase = rng.range(0, TAU);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const drift = lean * height * t ** 1.35;
    const sway = twist * height * 0.07 * Math.sin(t * 6.2 + phase) * smoothstep(0, 0.25, t);
    const turn = heading + 1.2;
    return [Math.cos(heading) * drift + Math.cos(turn) * sway, height * t - (t === 0 ? 0.5 : 0), Math.sin(heading) * drift + Math.sin(turn) * sway];
  });
}

/**
 * 黄山松。平顶层盘，枝干虬曲。
 * greeting 为迎客长枝的长度倍率；cliff 为真时自崖壁横出（外法线为 +z），再折而向上。
 */
export function pine(b, detail, { seed, height = 9, spread = 4, tiers = 7, lean = 0.12, twist = 1, greeting = 0, cliff = false, bare = 0.36, tint = NEEDLES }) {
  const rng = createRng(seed);
  const steps = [12, 7, 3, 2][detail];
  const heading = cliff ? Math.PI / 2 : rng.range(0, TAU);
  const trunk = cliff
    ? Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      const bow = Math.sin(t * 4.4 + seed) * 0.35 * t;
      return [bow, -0.16 * height * Math.sin(t * Math.PI * 0.9) + height * 0.62 * t ** 2.1, -0.8 + (height * 0.72 + 0.8) * (1 - (1 - t) ** 1.7)];
    })
    : twistedTrunk(rng, { height, lean, twist, heading, steps });
  const girth = 0.03 * height + 0.06;
  tube(b, trunk, (t) => girth * (1.25 - 1.02 * t ** 0.85), [9, 5, 3, 3][detail], { open: 0.75 });

  const branches = [];
  for (let i = 0; i < tiers; i++) {
    const t = lerp(bare, 0.98, i / (tiers - 1));
    const span = spread * (0.62 + 0.5 * Math.sin(Math.PI * Math.min(1, (i + 1.2) / tiers)) - 0.22 * (i === tiers - 1));
    const count = i === tiers - 1 ? 1 : 2;
    for (let k = 0; k < count; k++) {
      branches.push({ t: t - k * 0.04, angle: i * GOLDEN + k * Math.PI + rng.range(-0.4, 0.4), length: span * rng.range(0.78, 1.15), top: i === tiers - 1 });
    }
  }
  if (greeting) branches.push({ t: bare + 0.02, angle: heading, length: spread * greeting, top: false });

  for (const { t, angle, length, top } of branches) {
    const from = pointAt(trunk, t);
    const shadeScale = 0.62 + 0.38 * t;
    if (top) {
      cloudPad(b, detail, { rng: fork(rng), center: [from[0], from[1] + 0.25, from[2]], radius: length * 0.52, shadeScale: 1, tint });
      continue;
    }
    // 枝先平出微降，梢端上扬
    const path = [0, 0.3, 0.65, 1].map((u) => {
      const [x, , z] = polar(angle + 0.25 * Math.sin(u * 3 + seed), length * u, 0);
      return [from[0] + x, from[1] + length * (0.1 * u - 0.16 * Math.sin(u * Math.PI)) + length * 0.12 * u * u, from[2] + z];
    });
    if (detail < 2) tube(b, path, (u) => girth * lerp(0.42, 0.1, u), detail === 0 ? 6 : 3, { open: 0.5 * shadeScale });
    const size = 0.75 + length * 0.2;
    const pads = detail >= 2 ? [[0.74, 1.5]] : length > spread * 1.25 ? [[0.4, 0.75], [0.62, 0.95], [0.82, 1.05], [1, 0.9]] : [[0.5, 0.85], [0.78, 1.05], [1, 0.85]];
    const own = fork(rng);
    for (const [u, k] of pads) {
      const p = pointAt(path, u);
      const offset = own.range(-0.4, 0.4) * size * (u < 1 && detail < 2 ? 1 : 0);
      cloudPad(b, detail, {
        rng: fork(own), center: [p[0] - Math.sin(angle) * offset, p[1] + 0.12, p[2] + Math.cos(angle) * offset], radius: size * k * own.range(0.85, 1.12), shadeScale, tint,
      });
    }
  }
}

/** 阔叶树冠的一团枝叶。 */
function leafClump(b, detail, { rng, center, radius, crown, layer, tint }) {
  const shade = (p) => {
    const local = v3(p).sub(v3(center)).divideScalar(radius);
    const whole = v3(p).sub(v3(crown.center)).divide(new Vector3(crown.radius, crown.height, crown.radius));
    const n = local.multiplyScalar(0.55).add(whole.clone().multiplyScalar(0.8)).add(new Vector3(0, 0.3, 0)).normalize();
    const open = lerp(0.3, 1, smoothstep(0.35, 1.05, whole.length())) * lerp(0.62, 1, saturate(whole.y * 0.6 + 0.6));
    return { normal: n.toArray(), open };
  };
  b.use(layer, tint);
  if (detail === 3) {
    // 单张面片斜向外伸，梢端参差，免得远树圆如绒球
    const any = () => new Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1));
    const along = v3(center).sub(v3(crown.center)).normalize().add(any().multiplyScalar(0.7)).normalize();
    const size = radius * 2.3;
    spray(b, { root: v3(center).addScaledVector(along, -size * 0.45).toArray(), direction: along.toArray(), face: any().toArray(), length: size, width: size * 0.95, shade, droop: 0.1 });
    return;
  }
  const count = [17, 7, 3][detail];
  const grow = [1, 1.22, 1.5][detail];
  const phase = rng.range(0, TAU);
  for (let i = 0; i < count; i++) {
    const y = lerp(0.96, -0.5, (i + 0.5) / count);
    const ring = Math.sqrt(1 - y * y);
    const a = phase + i * GOLDEN;
    const out = new Vector3(Math.cos(a) * ring, y, Math.sin(a) * ring);
    const face = new Vector3(rng.range(-1, 1), rng.range(0.2, 1.4), rng.range(-1, 1));
    spray(b, {
      root: v3(center).addScaledVector(out, radius * 0.12).toArray(), direction: out.clone().add(new Vector3(0, 0.12, 0)).toArray(), face: face.toArray(),
      length: radius * grow * rng.range(0.9, 1.12), width: radius * grow * 1.05, shade, steps: detail === 0 ? 2 : 1, droop: 0.14, sway: 0.8,
    });
  }
}

/** 阔叶乔木：主干分权，枝端各托一团枝叶。layer 与 tint 决定树种。 */
export function broadleaf(b, detail, { seed, height = 9, radius = 3.4, clumps = 11, layer = 'broad', tint = [0.12, 0.2, 0.05], bole = 0.34, twist = 0.6, lean = 0.06, bark = [0.8, 0.8, 0.8] }) {
  const rng = createRng(seed);
  const trunk = twistedTrunk(rng, { height: height * 0.62, lean, twist, heading: rng.range(0, TAU), steps: [8, 5, 2, 1][detail] });
  const girth = 0.026 * height + 0.05;
  tube(b, trunk, (t) => girth * (1.3 - 0.85 * t), [9, 5, 3, 3][detail], { open: 0.7, tint: bark });
  const top = trunk.at(-1);
  const crownHeight = height * (1 - bole) * 0.5;
  const crown = { center: [top[0], height * bole + crownHeight, top[2]], radius, height: crownHeight };
  for (let i = 0; i < clumps; i++) {
    const y = lerp(0.8, -0.62, (i + 0.5) / clumps);
    const ring = Math.sqrt(1 - y * y * 0.9) * (i === 0 ? 0.1 : rng.range(0.56, 0.78));
    const a = i * GOLDEN + seed;
    const center = [crown.center[0] + Math.cos(a) * ring * radius, crown.center[1] + y * crownHeight * 0.78, crown.center[2] + Math.sin(a) * ring * radius];
    if (detail < 2) {
      const crotch = pointAt(trunk, lerp(0.98, 0.5, (i + 0.5) / clumps));
      const elbow = crotch.map((c, k) => lerp(c, center[k], 0.5) + (k === 1 ? -0.25 : 0));
      tube(b, [crotch, elbow, center], (t) => girth * lerp(0.42, 0.1, t), detail === 0 ? 5 : 3, { open: 0.45, tint: bark });
    }
    leafClump(b, detail, { rng: fork(rng), center, radius: radius * rng.range(0.42, 0.56), crown, layer, tint });
  }
}

/** 杉：塔形，层层轮生下垂的羽枝。 */
export function conifer(b, detail, { seed, height = 13, spread = 2.7, tint = [1, 1, 1] }) {
  const rng = createRng(seed);
  const trunk = twistedTrunk(rng, { height, lean: 0.02, twist: 0.2, heading: 0, steps: [6, 3, 1, 1][detail] });
  const girth = 0.018 * height + 0.05;
  tube(b, trunk, (t) => girth * (1.2 - 1.12 * t), [8, 5, 3, 3][detail], { open: 0.6 });
  const whorls = [14, 8, 5, 5][detail];
  const perWhorl = [6, 5, 4, 3][detail];
  for (let i = 0; i < whorls; i++) {
    const t = lerp(0.14, 0.95, i / (whorls - 1));
    const length = spread * (1 - t) ** 0.8 + 0.5;
    const from = pointAt(trunk, t);
    const shade = ([x, y, z]) => {
      const out = Math.hypot(x - from[0], z - from[2]) / (spread + 0.01);
      const n = new Vector3(x - from[0], length * 0.75, z - from[2]).normalize();
      return { normal: n.toArray(), open: lerp(0.34, 1, saturate(out * 1.5 + t * 0.35)) };
    };
    b.use('cedar', tint);
    const phase = i * 1.1 + rng.range(0, 0.5);
    for (let k = 0; k < perWhorl; k++) {
      const a = phase + (k / perWhorl) * TAU + rng.range(-0.2, 0.2);
      for (const roll of detail === 0 ? [-0.5, 0.45] : [rng.range(-0.4, 0.4)]) {
        spray(b, {
          root: from, direction: [Math.cos(a), 0.12 - 0.3 * (1 - t), Math.sin(a)], face: [-Math.sin(a) * roll, 1, Math.cos(a) * roll],
          length: length * rng.range(0.88, 1.12), width: length * [0.72, 0.95, 1.35, 1.8][detail], shade, steps: detail === 0 ? 2 : 1, droop: 0.22, sway: 0.5,
        });
      }
    }
  }
  b.use('cedar', tint);
  for (const a of [0, Math.PI / 2]) {
    spray(b, { root: pointAt(trunk, 0.9), direction: [0, 1, 0], face: [Math.cos(a), 0, Math.sin(a)], length: height * 0.14, width: 0.8, shade: () => ({ normal: [0, 1, 0], open: 1 }), sway: 0.6 });
  }
}

/** 竹丛：十余竿修竹，梢头弯垂。 */
export function bambooClump(b, detail, { seed, height = 9, culms = 12, radius = 1.7, tint = [0.2, 0.3, 0.07] }) {
  const rng = createRng(seed);
  const count = Math.ceil(culms * [1, 1, 0.6, 0.35][detail]);
  const steps = [6, 3, 2, 1][detail];
  for (let i = 0; i < count; i++) {
    const a = i * GOLDEN;
    const r = radius * Math.sqrt((i + 0.4) / count);
    const tall = height * rng.range(0.72, 1.1);
    const bow = rng.range(0.1, 0.26);
    const path = Array.from({ length: steps + 1 }, (_, k) => {
      const t = k / steps;
      return [Math.cos(a) * (r + bow * tall * t * t), tall * (t - 0.1 * t ** 4) - (k ? 0 : 0.4), Math.sin(a) * (r + bow * tall * t * t)];
    });
    tube(b, path, (t) => 0.055 * (1 - 0.75 * t), detail ? 3 : 5, { tint: [0.5, 0.95, 0.28], open: 0.8, sway: 0.2, plain: true });
    const shade = ([x, y, z]) => ({ normal: new Vector3(x * 0.5, 1.2, z * 0.5).normalize().toArray(), open: lerp(0.45, 1, smoothstep(0.2, 0.95, y / height)) });
    b.use('bamboo', tint);
    const sprays = [9, 4, 2, 2][detail];
    for (let k = 0; k < sprays; k++) {
      const t = lerp(0.34, 0.98, (k + rng()) / sprays);
      const turn = k * GOLDEN + a;
      const size = [1.5, 2.2, 3.4, 4.4][detail] * lerp(1.1, 0.8, t);
      spray(b, {
        root: pointAt(path, t), direction: [Math.cos(turn), 0.35, Math.sin(turn)], face: [rng.range(-0.6, 0.6), 1, rng.range(-0.6, 0.6)],
        length: size, width: size * 0.9, shade, steps: detail === 0 ? 2 : 1, droop: 0.42, sway: 1,
      });
    }
  }
}

/** 灌木：自根部放射的圆丛。layer 可换成花枝。 */
export function shrub(b, detail, { seed, height = 1.5, radius = 1.3, layer = 'shrub', tint = [0.11, 0.17, 0.05] }) {
  const rng = createRng(seed);
  const shade = ([x, y, z]) => ({
    normal: new Vector3(x / radius, 0.55 + y / height, z / radius).normalize().toArray(),
    open: lerp(0.35, 1, smoothstep(0, 0.8, y / height + Math.hypot(x, z) / radius * 0.25)),
  });
  b.use(layer, tint);
  const count = [11, 5, 2][detail];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU * (detail === 2 ? 0.5 : 1) + rng.range(-0.2, 0.2) + seed;
    const rise = detail === 2 ? 1.5 : lerp(0.5, 1.4, ((i * 5) % count) / count);
    spray(b, {
      root: [Math.cos(a) * radius * 0.1, -0.12, Math.sin(a) * radius * 0.1], direction: [Math.cos(a) * Math.cos(rise), Math.sin(rise), Math.sin(a) * Math.cos(rise)],
      face: [rng.range(-0.5, 0.5) - Math.sin(a), rng.range(0.2, 0.8), rng.range(-0.5, 0.5) + Math.cos(a)],
      length: lerp(radius * 1.2, height * 1.1, Math.sin(rise)) * rng.range(0.9, 1.1), width: radius * [1.25, 1.6, 2][detail], shade, droop: 0.06, sway: 0.5,
    });
  }
}

/** 草丛。 */
export function grassTuft(b, detail, { seed, height = 0.75, radius = 0.6, tint = [0.16, 0.2, 0.05] }) {
  const rng = createRng(seed);
  b.use('grass', tint);
  const count = [4, 3, 2][detail];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI + rng.range(-0.2, 0.2);
    const lean = rng.range(-0.22, 0.22);
    spray(b, {
      root: [rng.range(-0.2, 0.2) * radius, -0.06, rng.range(-0.2, 0.2) * radius], direction: [Math.cos(a + 1.57) * lean, 1, Math.sin(a + 1.57) * lean], face: [-Math.sin(a), 0, Math.cos(a)],
      length: height * rng.range(0.85, 1.15), width: radius * 2, steps: detail === 0 ? 2 : 1, sway: 1,
      shade: ([, y]) => ({ normal: [0, 1, 0], open: lerp(0.35, 1, saturate(y / height)) }),
    });
  }
}

/** 崖畔垂藤：自原点沿崖面（外法线 +z）垂下。 */
export function vine(b, detail, { seed, drop = 4, width = 2.6, tint = [0.12, 0.2, 0.05] }) {
  const rng = createRng(seed);
  b.use('vine', tint);
  for (let i = 0; i < [3, 2, 1][detail]; i++) {
    const x = detail === 2 ? 0 : (i - 1) * width * 0.4;
    const out = 0.35 + i * 0.16;
    const length = drop * rng.range(0.75, 1.1);
    const w = detail === 2 ? width * 1.3 : width * 0.8;
    const base = b.count;
    const rows = [[-0.3, 0.35], [out * 0.8, 0.3], [out, -length * 0.4], [out * 0.8, -length]];
    const marks = [1, 0.94, 0.55, 0];
    rows.forEach(([z, y], r) => {
      for (const s of [-1, 1]) b.vertex([x + s * w * 0.5, y, z], [s * 0.25, 0.45, 0.86], [s < 0 ? 0 : 1, marks[r]], { sway: r < 2 ? 0 : 0.5 * r - 0.5, open: lerp(0.6, 1, marks[r]) });
      if (r) {
        const o = base + (r - 1) * 2;
        b.triangle(o, o + 2, o + 3);
        b.triangle(o, o + 3, o + 1);
      }
    });
  }
}

export const SPECIES_KINDS = { pine, broadleaf, conifer, bambooClump, shrub, grassTuft, vine };
