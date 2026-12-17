/**
 * 单张材质的烘焙：执行配方得到高度与颜色，再由高度推导法线与遮蔽。
 * 输出两张图：<name>_albedo = 反照率 sRGB + 高度；<name>_normal = 法线 XY + 粗糙度 + AO。
 */
import { parentPort } from 'node:worker_threads';
import sharp from 'sharp';
import { saturate } from '../lib/math.mjs';
import { RECIPES } from './recipes.mjs';

const toSrgb = (c) => 255 * Math.pow(saturate(c), 1 / 2.2);

/** 环绕边界的可分离盒式模糊。 */
function blurWrapped(source, size, radius) {
  const pass = (input, stride, lineStride) => {
    const out = new Float32Array(input.length);
    const norm = 1 / (2 * radius + 1);
    for (let line = 0; line < size; line++) {
      const base = line * lineStride;
      let sum = 0;
      for (let k = -radius; k <= radius; k++) sum += input[base + ((k + size) % size) * stride];
      for (let i = 0; i < size; i++) {
        out[base + i * stride] = sum * norm;
        sum += input[base + ((i + radius + 1) % size) * stride] - input[base + ((i - radius + size) % size) * stride];
      }
    }
    return out;
  };
  return pass(pass(source, 1, size), size, 1);
}

async function bake({ name, size, outDir }) {
  const { relief, cavity = 0, quality = 72, create } = RECIPES[name];
  const shade = await create();
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const color = new Float32Array(size * size * 3);
  const albedo = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const o = y * size + x;
      const [h, r, g, b, k] = shade((x + 0.5) / size, 1 - (y + 0.5) / size);
      height[o] = saturate(h);
      rough[o] = k;
      color.set([r, g, b], o * 3);
    }
  }

  const tight = blurWrapped(height, size, Math.round(size / 256));
  const wide = blurWrapped(height, size, Math.round(size / 48));
  const normal = Buffer.alloc(size * size * 4);
  const scale = (relief * size) / 2;
  for (let y = 0; y < size; y++) {
    const up = ((y - 1 + size) % size) * size;
    const down = ((y + 1) % size) * size;
    for (let x = 0; x < size; x++) {
      const o = y * size + x;
      const dx = (height[y * size + ((x + 1) % size)] - height[y * size + ((x - 1 + size) % size)]) * scale;
      const dy = (height[up + x] - height[down + x]) * scale;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const occlusion = saturate(1 - Math.max(0, tight[o] - height[o]) * 3 - Math.max(0, wide[o] - height[o]) * 1.8);
      normal[o * 4] = 127.5 + 127.5 * -dx * inv;
      normal[o * 4 + 1] = 127.5 + 127.5 * -dy * inv;
      normal[o * 4 + 2] = 255 * rough[o];
      normal[o * 4 + 3] = 255 * occlusion;
      // 棱角受磨泛白、凹处积尘发暗
      const wear = 1 + cavity * ((height[o] - tight[o]) * 1.6 + (height[o] - wide[o]) * 0.9);
      for (let c = 0; c < 3; c++) albedo[o * 4 + c] = toSrgb(color[o * 3 + c] * saturate(wear * 0.5) * 2);
      albedo[o * 4 + 3] = 255 * height[o];
    }
  }

  const write = (data, suffix, q) =>
    sharp(data, { raw: { width: size, height: size, channels: 4 } })
      .avif({ quality: q, chromaSubsampling: '4:4:4', effort: 4 })
      .toFile(`${outDir}/${name}_${suffix}.avif`);
  const files = await Promise.all([write(albedo, 'albedo', quality), write(normal, 'normal', quality + 6)]);
  return files.reduce((sum, f) => sum + f.size, 0);
}

parentPort.on('message', async ({ id, task }) => {
  parentPort.postMessage({ id, result: await bake(task) });
});
