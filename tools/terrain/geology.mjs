/** 地质细节：层理（水平岩层）与节理（正交竖向裂隙）。 */
import { clamp, createRng, lerp, smoothstep } from '../lib/math.mjs';
import { fbm2, fbm3, hash3, noise2, noise3 } from '../lib/noise.mjs';

// ───────────────────────── 层理 ─────────────────────────

const STRATA_MIN = -80;
const STRATA_STEP = 0.125;

/** 预计算的一维岩层剖面：硬层外凸、软层内凹，层间有细缝。 */
const STRATA = (() => {
  const count = Math.ceil(760 / STRATA_STEP);
  const raw = new Float32Array(count);
  const rng = createRng(99);
  const fill = (from, to, value) => {
    const end = Math.min(count, Math.round((to - STRATA_MIN) / STRATA_STEP));
    for (let i = Math.round((from - STRATA_MIN) / STRATA_STEP); i < end; i++) raw[i] = value;
  };
  for (let h = STRATA_MIN; h < 680; ) {
    const bedTop = h + rng.range(3, 11);
    const hardness = rng.range(-1, 1);
    while (h < bedTop) {
      const layer = rng.range(0.7, 2.6);
      fill(h, h + layer, hardness * 0.8 + rng.range(-0.35, 0.35));
      fill(h, h + 0.3, -1.35);
      h += layer;
    }
  }
  const radius = 2;
  return raw.map((_, i) => {
    let sum = 0;
    for (let k = -radius; k <= radius; k++) sum += raw[clamp(i + k, 0, count - 1)];
    return sum / (2 * radius + 1);
  });
})();

export function strataRelief(h) {
  const f = clamp((h - STRATA_MIN) / STRATA_STEP, 0, STRATA.length - 2);
  const i = f | 0;
  return lerp(STRATA[i], STRATA[i + 1], f - i);
}

// ───────────────────────── 节理 ─────────────────────────

export const JOINT_ANGLE = (24 * Math.PI) / 180;
const JC = Math.cos(JOINT_ANGLE);
const JS = Math.sin(JOINT_ANGLE);

/** 世界水平坐标 → 节理坐标系。 */
export const toJointFrame = (x, z) => [x * JC + z * JS, -x * JS + z * JC];

/** 错缝砌块式的正交节理：写出所在岩块编号、随机值与到最近裂隙的距离。 */
export function locateBlock(a, b, sizeA, sizeB, salt, out) {
  const edgeB = (j) => (j + (hash3(j, salt, 5) - 0.5) * 0.6) * sizeB;
  let j = Math.floor(b / sizeB);
  if (b < edgeB(j)) j--;
  else if (b >= edgeB(j + 1)) j++;
  const shifted = a + hash3(j, salt, 1) * sizeA;
  const edgeA = (i) => (i + (hash3(i, j, salt) - 0.5) * 0.6) * sizeA;
  let i = Math.floor(shifted / sizeA);
  if (shifted < edgeA(i)) i--;
  else if (shifted >= edgeA(i + 1)) i++;
  out.i = i;
  out.j = j;
  out.hash = hash3(i, j, salt + 17);
  out.edge = Math.min(shifted - edgeA(i), edgeA(i + 1) - shifted, b - edgeB(j), edgeB(j + 1) - b);
}

/** 每个岩块沿高度分段内缩，分段边界落在层理上，形成岩阶与悬挑。 */
export function blockInset(block, h, baseHeight, amplitude, salt) {
  const height = baseHeight * (0.7 + 0.8 * block.hash);
  const f = (h + hash3(block.i, block.j, salt) * 90) / height;
  const seg = Math.floor(f);
  const value = (s) => {
    const r = hash3(block.i * 7 + s, block.j, salt + s);
    return r * Math.sqrt(r) * amplitude;
  };
  const chamfer = 1.3 / height;
  const t = smoothstep(1 - chamfer, 1, f - seg);
  return t > 0 ? lerp(value(seg), value(seg + 1), t) : value(seg);
}

// ───────────────────────── 岩体 ─────────────────────────

/** 一条竖直列的岩体信息，由 readColumn 填写。 */
export const createColumn = () => ({ large: {}, small: {}, topNoise: 0, strataWarp: 0 });

/** 读取水平位置 (x, z) 处的大小岩块、峰顶起伏与层理偏移。 */
export function readColumn(x, z, col) {
  const wx = x + noise2(x * 0.016, z * 0.016) * 9 + noise2(x * 0.05 + 8, z * 0.05) * 2.4;
  const wz = z + noise2(x * 0.016 + 41, z * 0.016) * 9 + noise2(x * 0.05, z * 0.05 + 23) * 2.4;
  const [a, b] = toJointFrame(wx, wz);
  locateBlock(a, b, 15, 19, 3, col.large);
  locateBlock(a, b, 5.2, 6.8, 8, col.small);
  col.topNoise = fbm2(x * 0.045, z * 0.045, 3);
  col.strataWarp = x * 0.045 - z * 0.032 + noise2(x * 0.01, z * 0.01) * 7;
}

/** 节理、层理与风化作用于岩体表面的法向位移（米），越大越内凹。 */
export function rockRelief(x, y, z, col) {
  const h = y + col.strataWarp;
  const weather = 0.5 + 0.5 * noise3(x * 0.017 + 7, y * 0.021, z * 0.017);
  const crackFade = 0.35 + 0.65 * smoothstep(-0.25, 0.3, noise3(x * 0.03, y * 0.018, z * 0.03 + 5));
  let d = noise3(x * 0.022, y * 0.013, z * 0.022) * 1.8;
  d += blockInset(col.large, h, 30, 4.8, 31) + blockInset(col.small, h, 10, 2.1, 57);
  d -= strataRelief(h) * (0.75 + 1.15 * weather);
  d += 3.2 * crackFade * Math.exp(-((col.large.edge / 0.95) ** 2));
  d += 1.5 * crackFade * Math.exp(-((col.small.edge / 0.6) ** 2));
  return d + fbm3(x * 0.19, y * 0.16, z * 0.19, 3) * 0.5;
}