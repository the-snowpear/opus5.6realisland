/**
 * 枝叶图层的烘焙。输出与营造材质同构的两张图：
 * <name>_albedo = 固有色 sRGB + 不透明度；<name>_normal = 法线 XY + 遮蔽 + 不透明度。
 */
import { parentPort } from 'node:worker_threads';
import sharp from 'sharp';
import { lerp, saturate } from '../lib/math.mjs';
import { BARK_RECIPE, FOLIAGE_RECIPES } from './foliage.mjs';

const CANVAS = 1024;

async function drawLayer(elements, size, view) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${view.join(' ')}" preserveAspectRatio="none">${elements.join('')}</svg>`;
  return sharp(Buffer.from(svg), { unlimited: true }).ensureAlpha().raw().toBuffer();
}

/** 取景：以茎干所在的竖直中线左右对称，恰好容下全部枝叶；茎端紧贴画幅下缘（hanging 为上缘）。 */
async function fitView({ color, hanging }) {
  const size = 256;
  const margin = CANVAS / 2;
  const data = await drawLayer(color, size, [-margin, -margin, CANVAS * 2, CANVAS * 2]);
  let [half, top, bottom] = [0, size, 0];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (data[(y * size + x) * 4 + 3] < 40) continue;
      half = Math.max(half, Math.abs(x + 0.5 - size / 2));
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
    }
  }
  const scale = (CANVAS * 2) / size;
  const halfWidth = (half + 1) * scale;
  const [y0, y1] = hanging ? [0, (bottom + 1) * scale - margin] : [(top - 1) * scale - margin, CANVAS];
  return [CANVAS / 2 - halfWidth, y0, halfWidth * 2, y1 - y0];
}
/** 把叶缘颜色向镂空处外扩，避免多级纹理混入黑边。 */
async function bleed(data, size) {
  const raw = { raw: { width: size, height: size, channels: 4 } };
  const blurred = await Promise.all([3, 20, 100].map((radius) => sharp(data, raw).blur(radius).raw().toBuffer()));
  for (let o = 0; o < data.length; o += 4) {
    const own = data[o + 3] / 255;
    if (own > 0.98) continue;
    const source = blurred.find((b) => b[o + 3] > 6) ?? blurred.at(-1);
    for (let c = 0; c < 3; c++) data[o + c] = lerp(source[o + c], data[o + c], own);
  }
  return data;
}
function bakeBark(size) {
  const sample = BARK_RECIPE();
  const color = Buffer.alloc(size * size * 4);
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const o = y * size + x;
      const [r, g, b, h] = sample((x + 0.5) / size, 1 - (y + 0.5) / size);
      color.set([r, g, b, 1].map((c) => 255 * saturate(c)), o * 4);
      height[o] = h;
    }
  }
  const normal = Buffer.alloc(size * size * 4);
  const relief = size * 0.016;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = (i, j) => height[((y + j + size) % size) * size + ((x + i + size) % size)];
      const dx = (at(1, 0) - at(-1, 0)) * relief;
      const dy = (at(0, -1) - at(0, 1)) * relief;
      const inv = 1 / Math.hypot(dx, dy, 1);
      normal.set([127.5 - 127.5 * dx * inv, 127.5 - 127.5 * dy * inv, 255 * saturate(0.35 + at(0, 0) * 0.8), 255], (y * size + x) * 4);
    }
  }
  return [color, normal];
}

async function bakeCluster(name, size) {
  const canvas = FOLIAGE_RECIPES[name]();
  const view = await fitView(canvas);
  const layers = await Promise.all([canvas.color, canvas.normal].map((elements) => drawLayer(elements, size, view)));
  return Promise.all(layers.map((layer) => bleed(layer, size)));
}

async function bake({ name, size, outDir, quality }) {
  const [color, normal] = name === 'bark' ? bakeBark(size) : await bakeCluster(name, size);
  const write = (data, suffix) =>
    sharp(data, { raw: { width: size, height: size, channels: 4 } })
      .avif({ quality, chromaSubsampling: '4:4:4', effort: 4 })
      .toFile(`${outDir}/${name}_${suffix}.avif`);
  const files = await Promise.all([write(color, 'albedo'), write(normal, 'normal')]);
  return files.reduce((sum, file) => sum + file.size, 0);
}

parentPort.on('message', async ({ id, task }) => {
  parentPort.postMessage({ id, result: await bake(task) });
});
