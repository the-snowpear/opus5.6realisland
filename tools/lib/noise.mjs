import { createRng } from './math.mjs';

const PERM = new Uint8Array(1024);
const GX = new Float64Array([1, -1, 1, -1, 1, -1, 1, -1, 0, 0, 0, 0, 1, -1, 0, 0]);
const GY = new Float64Array([1, 1, -1, -1, 0, 0, 0, 0, 1, -1, 1, -1, 1, 1, -1, -1]);
const GZ = new Float64Array([0, 0, 0, 0, 1, 1, -1, -1, 1, 1, -1, -1, 0, 0, 1, -1]);

{
  const rng = createRng(20261216);
  const p = Uint8Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 1024; i++) PERM[i] = p[i & 255];
}

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

/** 三维梯度噪声，值域约 [-1, 1]。 */
export function noise3(x, y, z) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const z0 = Math.floor(z);
  const fx = x - x0;
  const fy = y - y0;
  const fz = z - z0;
  const u = fade(fx);
  const v = fade(fy);
  const w = fade(fz);
  const xi = x0 & 255;
  const yi = y0 & 255;
  const zi = z0 & 255;
  const a = PERM[xi] + yi;
  const b = PERM[xi + 1] + yi;
  const aa = PERM[a] + zi;
  const ab = PERM[a + 1] + zi;
  const ba = PERM[b] + zi;
  const bb = PERM[b + 1] + zi;
  const gx = fx - 1;
  const gy = fy - 1;
  const gz = fz - 1;

  let g = PERM[aa] & 15;
  const n000 = GX[g] * fx + GY[g] * fy + GZ[g] * fz;
  g = PERM[ba] & 15;
  const n100 = GX[g] * gx + GY[g] * fy + GZ[g] * fz;
  g = PERM[ab] & 15;
  const n010 = GX[g] * fx + GY[g] * gy + GZ[g] * fz;
  g = PERM[bb] & 15;
  const n110 = GX[g] * gx + GY[g] * gy + GZ[g] * fz;
  g = PERM[aa + 1] & 15;
  const n001 = GX[g] * fx + GY[g] * fy + GZ[g] * gz;
  g = PERM[ba + 1] & 15;
  const n101 = GX[g] * gx + GY[g] * fy + GZ[g] * gz;
  g = PERM[ab + 1] & 15;
  const n011 = GX[g] * fx + GY[g] * gy + GZ[g] * gz;
  g = PERM[bb + 1] & 15;
  const n111 = GX[g] * gx + GY[g] * gy + GZ[g] * gz;

  const nx00 = n000 + u * (n100 - n000);
  const nx10 = n010 + u * (n110 - n010);
  const nx01 = n001 + u * (n101 - n001);
  const nx11 = n011 + u * (n111 - n011);
  const ny0 = nx00 + v * (nx10 - nx00);
  const ny1 = nx01 + v * (nx11 - nx01);
  return ny0 + w * (ny1 - ny0);
}

export const noise2 = (x, y) => noise3(x, y, 17.31);

export function fbm3(x, y, z, octaves, gain = 0.5, lacunarity = 2.03) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(x, y, z);
    norm += amp;
    amp *= gain;
    x = x * lacunarity + 19.7;
    y = y * lacunarity + 7.3;
    z = z * lacunarity + 31.1;
  }
  return sum / norm;
}

export const fbm2 = (x, y, octaves, gain, lacunarity) => fbm3(x, y, 5.5, octaves, gain, lacunarity);

/** 脊状噪声，值域 [0, 1]，山脊处为 1。 */
export function ridged3(x, y, z, octaves, gain = 0.5) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(noise3(x, y, z)) * 1.6;
    sum += amp * n * n;
    norm += amp;
    amp *= gain;
    x = x * 2.07 + 11.3;
    y = y * 2.07 + 3.9;
    z = z * 2.07 + 23.7;
  }
  return sum / norm;
}

/** 整数格点哈希到 [0, 1)。 */
export function hash3(i, j, k) {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(k | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
