/**
 * 鲲的躯体：以有符号距离场雕刻，背上驮着一片峰林。
 * 局部坐标（米）：z 朝前、y 朝上、x 为左，脊柱沿 z 轴。求值接口与 terrain/sculpture.mjs 相同。
 */
import { clamp, createRng, lerp, saturate, smax, smin, smoothstep } from '../lib/math.mjs';
import { fbm3, noise3 } from '../lib/noise.mjs';
import { createColumn, readColumn, rockRelief } from '../terrain/geology.mjs';
import { createPillar } from '../terrain/solids.mjs';
import { createCurve } from './profile.mjs';

const SNOUT = 92;
const RUMP = -98;

/** 体廓各站 [z, 半宽, 背高, 腹深, 中线高]。 */
const hullAt = createCurve([
  [RUMP, 1.2, 1.2, 1.1, 3.5],
  [-92, 3.6, 3.6, 3.0, 3.4],
  [-78, 5.0, 4.9, 4.2, 3.2],
  [-66, 7.2, 6.6, 5.6, 2.9],
  [-54, 9.9, 8.6, 7.6, 2.4],
  [-40, 13.0, 11.0, 10.2, 1.8],
  [-24, 16.3, 13.4, 13.4, 1.1],
  [-8, 18.8, 15.0, 16.2, 0.5],
  [8, 20.0, 15.4, 18.0, 0.1],
  [24, 20.2, 14.6, 18.8, 0],
  [40, 19.2, 12.8, 18.2, 0],
  [54, 17.6, 10.6, 16.8, -0.2],
  [66, 15.6, 8.6, 14.6, -0.6],
  [76, 13.0, 6.8, 11.8, -1.2],
  [84, 9.8, 5.0, 8.6, -1.8],
  [89, 6.2, 3.2, 5.4, -2.3],
  [SNOUT, 1.8, 1.0, 1.6, -2.6],
]);

/** 口裂的高度：自吻端缓缓后扬，至眼前垂下。 */
const lipAt = createCurve([[43, -12], [47, -8.6], [53, -6.4], [64, -5], [78, -4.2], [SNOUT, -3.6]]);

export const EYE = { y: -4.6, z: 41, radius: 2.1 };
const PLEATS = 15;               // 腹褶条数
const PLEAT_REACH = 1.22;        // 腹褶自腹中线向两侧铺开的角度（弧度）

/** 背上峰林：x z 为位置，r 为半径，rise 为高出背脊的米数；岩性沿用全岛地质，按比例缩小。 */
const ROCK_SCALE = 2.6;
const PEAKS = [
  { x: 1.5, z: -10, r: 5.4, rise: 39, style: 'tower' },
  { x: -6, z: 1, r: 3.9, rise: 26, style: 'cap' },
  { x: 7, z: -1, r: 3.3, rise: 15, style: 'tower' },
  { x: -5, z: -20, r: 3.7, rise: 31, style: 'tower' },
  { x: 5.5, z: -25, r: 3.5, rise: 20, style: 'cap' },
  { x: 0, z: -36, r: 3.2, rise: 12, style: 'tower' },
  { x: 4.5, z: 11, r: 3.2, rise: 10, style: 'cap' },
  { x: -3.5, z: 36, r: 2.8, rise: 6, style: 'tower' },
];
export const TERRACE = { x: 0, z: 23, r: 5.6, rise: 4.6 };
const MOUND = { z: -1, radii: [13.2, 9.5, 45] };

const backbone = (z) => {
  const [, back, , mid] = hullAt(z);
  return mid + back;
};
const ellipsoid = (x, y, z, [a, b, c]) => {
  const k = Math.hypot(x / a, y / b, z / c);
  return (k * (k - 1)) / Math.max(Math.hypot(x / (a * a), y / (b * b), z / (c * c)), 1e-6);
};

/** 背脊两侧某一方位角处的体表位置，angle 自背中线量起。 */
export function flankAt(z, angle) {
  const [half, back, , mid] = hullAt(z);
  return [Math.sin(angle) * half, mid + Math.cos(angle) * back, z];
}

/** 截面上沿射线方向的近似距离。 */
function section(x, y, z, station, slope) {
  const [half, back, belly, mid] = station;
  const dy = y - mid;
  const tail = smoothstep(-30, -84, z);
  const n = dy > 0 ? lerp(2.15, 1.55, tail) : lerp(2.45, 1.6, tail);
  const h = dy > 0 ? back : belly;
  const k = ((Math.abs(x) / half) ** n + (Math.abs(dy) / h) ** n) ** (1 / n);
  const r = Math.hypot(x, dy);
  return (k < 0.15 ? -Math.min(half, h) : r - r / k) * slope;
}

export function createKunBody() {
  const rng = createRng(77);
  const column = createColumn();
  let x = 0;
  let z = 0;
  let station = hullAt(0);
  let slope = 1;
  let lip = 0;

  function setColumn(px, pz) {
    x = px;
    z = pz;
    const inside = clamp(z, RUMP, SNOUT);
    station = hullAt(inside);
    const [a, b] = [hullAt(inside - 1), hullAt(inside + 1)];
    slope = 1 / Math.hypot(1, (b[0] + b[1] + b[2] - a[0] - a[1] - a[2]) / 6);
    [lip] = lipAt(z);
    readColumn(x * ROCK_SCALE, z * ROCK_SCALE, column);
  }

  /** 光滑的躯干。 */
  function torso(y) {
    const d = section(x, y, clamp(z, RUMP, SNOUT), station, slope);
    const beyond = Math.max(z - SNOUT, RUMP - z, 0);
    return beyond > 0 ? Math.hypot(Math.max(d, 0), beyond) : d;
  }

  const surfaceX = (y, at) => {
    setColumn(0, at);
    let reach = 0;
    while (reach < 40) {
      x = reach;
      if (torso(y) > 0) return reach;
      reach += 0.05;
    }
    return reach;
  };
  const eyeX = surfaceX(EYE.y, EYE.z);

  /** 额与唇缘的玉瘤：成列分布，入夜微光。 */
  const nodules = (() => {
    const list = [];
    const add = (px, py, pz, r) => list.push([px, py, pz, r]);
    const along = (from, to, count, place) => {
      for (let i = 0; i < count; i++) place(lerp(from, to, (i + rng.range(-0.2, 0.2)) / (count - 1)), i);
    };
    along(88, 62, 7, (at) => add(0, backbone(at), at, rng.range(0.62, 0.95)));
    for (const side of [-1, 1]) {
      along(86, 56, 9, (at) => {
        const [half, back, , mid] = hullAt(at);
        add(side * half * 0.5, mid + back * 0.83, at, rng.range(0.5, 0.9));
      });
      along(88, 52, 11, (at) => {
        const y = lipAt(at)[0] + 2;
        add(side * (surfaceX(y, at) + 0.1), y, at, rng.range(0.42, 0.8));
      });
      along(86, 58, 8, (at) => {
        const y = lipAt(at)[0] - 3.4;
        add(side * (surfaceX(y, at) + 0.5), y, at, rng.range(0.42, 0.75));
      });
    }
    return list;
  })();

  const peaks = [
    ...PEAKS.map((peak, i) => ({ ...peak, seed: i + 201 })),
    { ...TERRACE, style: 'massif', seed: 230 },
  ].map(({ x: px, z: pz, r, rise, style, seed }) => createPillar({
    x: px * ROCK_SCALE, z: pz * ROCK_SCALE, r: r * ROCK_SCALE, style, seed,
    base: (backbone(pz) - 9) * ROCK_SCALE, top: (backbone(pz) + rise) * ROCK_SCALE,
  }));
  const terraceY = backbone(TERRACE.z) + TERRACE.rise;

  /** 头部的雕琢：下颌外拓、口裂、眉骨与眼。 */
  function face(d, y) {
    const head = smoothstep(42, 50, z);
    if (head > 0) {
      const above = y - lip;
      d -= 1.15 * head * Math.exp(-(((above + 2.4) / 2.6) ** 2));
      d += 0.5 * head * smoothstep(0, 3, above) * smoothstep(9, 4, above);
      d += 1.5 * head * Math.exp(-((above / 0.5) ** 2));
    }
    // 气孔两侧的隆起
    d = smin(d, ellipsoid(Math.abs(x) - 1.5, y - backbone(56) - 0.1, z - 56, [1.5, 1.5, 4.6]), 1.6);

    const [ex, ey, ez] = [Math.abs(x) - eyeX, y - EYE.y, z - EYE.z];
    if (Math.abs(ex) + Math.abs(ey) + Math.abs(ez) < 22) {
      d = smin(d, ellipsoid(ex + 2.6, ey - 1.5 - ez * 0.12, ez, [4.5, 4.4, 6.4]), 3.4);
      d = smax(d, -ellipsoid(ex - 1.4, ey - 0.15, ez, [2.3, 2.25, 2.9]), 0.8);
      d = Math.min(d, eyeball(y));
    }
    return d;
  }
  const eyeball = (y) => Math.hypot(Math.abs(x) - eyeX - 0.15, y - EYE.y, z - EYE.z) - EYE.radius;

  /** 喉腹的纵褶。 */
  function pleats(y) {
    const angle = Math.atan2(Math.abs(x), -(y - station[3]));
    if (angle > PLEAT_REACH + 0.1) return 0;
    const phase = ((angle / PLEAT_REACH) * PLEATS) / 2;
    const groove = Math.exp(-(((phase - Math.round(phase)) / 0.16) ** 2));
    const throat = z > 44 ? smoothstep(-2, -5, y - lip) : 1;
    return groove * 0.75 * smoothstep(PLEAT_REACH, PLEAT_REACH - 0.14, angle) * smoothstep(-22, 4, z) * smoothstep(91, 80, z) * throat;
  }

  /** 翼鳍与尾幅的根部。 */
  function fins(d, y) {
    const side = Math.abs(x);
    d = smin(d, ellipsoid(side - 18.5, y + 7.6, z - 27, [10.5, 3.2, 17]), 6);
    d = smin(d, ellipsoid(side - 12.6, y + 5.6, z + 45, [6, 1.8, 7.5]), 4);
    return smin(d, ellipsoid(side - 2.8, y - 3.4, z + 83, [9, 1.3, 12]), 7);
  }

  const creature = (y) => fins(torso(y), y);

  /** 背上的山体，未加岩性起伏。 */
  function massif(y) {
    const s = ROCK_SCALE;
    let d = ellipsoid(x, y - backbone(clamp(z, -50, 50)) + 4.6, z - MOUND.z, MOUND.radii) + fbm3(x * 0.11, y * 0.11, z * 0.11, 3) * 1.8;
    for (const peak of peaks) d = smin(d, peak.distance(x * s, y * s, z * s, column) / s, 1.6);
    return d;
  }

  function land(y) {
    let d = massif(y);
    if (d > 4) return d;
    const s = ROCK_SCALE;
    d += ((rockRelief(x * s, y * s, z * s, column) - 1.8) / s) * 0.72;
    // 亭台的平整地面
    const radial = Math.hypot(x - TERRACE.x, z - TERRACE.z);
    const pad = smax(radial - TERRACE.r, Math.abs(y - terraceY + 3) - 3, 0.6);
    const air = smax(radial - TERRACE.r - 0.4, Math.abs(y - terraceY - 4.5) - 4.5, 0.6);
    return smax(Math.min(d, pad), -air, 0.5);
  }

  const macro = (y) => smin(creature(y), massif(y), 2);

  function skin(y) {
    let d = face(creature(y), y) + pleats(y);
    for (const [nx, ny, nz, r] of nodules) {
      const [dx, dy, dz] = [x - nx, y - ny, z - nz];
      if (Math.abs(dz) < 3 && Math.abs(dy) < 3) d = smin(d, Math.hypot(dx, dy, dz) - r, 0.7);
    }
    return d + noise3(x * 0.09, y * 0.09, z * 0.06) * 0.35 + fbm3(x * 0.4, y * 0.4, z * 0.3, 2) * 0.07;
  }

  const distance = (y) => smin(skin(y), land(y), 1.6);

  return {
    margin: 4.5,
    setColumn,
    macro,
    distance,
    sample(px, py, pz) {
      setColumn(px, pz);
      return distance(py);
    },
    /** 表面一点的材质：岩石、玉髓与眼的权重。 */
    describe(px, py, pz) {
      setColumn(px, pz);
      const rock = saturate(0.5 + (skin(py) - land(py)) / 2.2);
      let jade = 0;
      for (const [nx, ny, nz, r] of nodules) jade = Math.max(jade, smoothstep(r + 0.4, r * 0.7, Math.hypot(px - nx, py - ny, pz - nz)));
      return { rock, jade, eye: smoothstep(0.3, 0.05, Math.abs(eyeball(py))) };
    },
    terrace: [TERRACE.x, terraceY, TERRACE.z],
  };
}
