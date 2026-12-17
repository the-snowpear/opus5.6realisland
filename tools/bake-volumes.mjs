/**
 * 烘焙体数据：
 * - world.bin   RGBA8 三维场（gzip）：R 距离、G 天空可见度、B 暖光、A 玉光
 * - coast.webp  海岸图：R 离岸距离、G 水深
 * 元信息写入 volumes.json。
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import sharp from 'sharp';
import { runPool } from './lib/pool.mjs';
import { saturate } from './lib/math.mjs';
import { BOUNDS } from './world/layout.mjs';
import { gatherLights, illuminate } from './world/lights.mjs';

const STEP = 6;
const DISTANCE_RANGE = [-32, 96];
const COAST = { size: 1024, extent: 1280, shoreRange: 48, depthRange: 24 };
const outDir = new URL('../public/assets/volumes/', import.meta.url);
const worker = new URL('./terrain/volume-worker.mjs', import.meta.url);

const started = performance.now();
const [nx, ny, nz] = BOUNDS.min.map((lo, a) => Math.ceil((BOUNDS.max[a] - lo) / STEP));
const grid = { nx, ny, nz, step: STEP, origin: BOUNDS.min };
const count = nx * ny * nz;
const shared = { field: new SharedArrayBuffer(count * 4), sky: new SharedArrayBuffer(count * 4) };
const slices = (stage) => Array.from({ length: nz }, (_, slice) => ({ stage, slice }));

await runPool(worker, slices('distance'), { workerData: { grid, shared }, onResult() {} });
await runPool(worker, slices('sky'), { workerData: { grid, shared }, onResult() {} });

const field = new Float32Array(shared.field);
const sky = new Float32Array(shared.sky);
const { warm, jade } = illuminate(grid, field, await gatherLights());
const texels = new Uint8Array(count * 4);
for (let o = 0; o < count; o++) {
  texels[o * 4] = 255 * saturate((field[o] - DISTANCE_RANGE[0]) / (DISTANCE_RANGE[1] - DISTANCE_RANGE[0]));
  texels[o * 4 + 1] = 255 * sky[o];
  texels[o * 4 + 2] = 255 * Math.sqrt(saturate(warm[o]));
  texels[o * 4 + 3] = 255 * Math.sqrt(saturate(jade[o]));
}

const coast = Buffer.alloc(COAST.size * COAST.size * 3);
const rows = Array.from({ length: COAST.size }, (_, row) => ({ stage: 'coast', row, size: COAST.size, extent: COAST.extent }));
await runPool(worker, rows, {
  workerData: { grid, shared },
  onResult({ distance, depth }, { row }) {
    for (let i = 0; i < COAST.size; i++) {
      const o = (row * COAST.size + i) * 3;
      coast[o] = 255 * saturate(distance[i] / COAST.shoreRange);
      coast[o + 1] = 255 * saturate(depth[i] / COAST.depthRange);
    }
  },
});

await mkdir(outDir, { recursive: true });
const packed = await promisify(gzip)(texels, { level: 9 });
await writeFile(new URL('world.bin', outDir), packed);
await sharp(coast, { raw: { width: COAST.size, height: COAST.size, channels: 3 } })
  .webp({ lossless: true })
  .toFile(fileURLToPath(new URL('coast.webp', outDir)));
await writeFile(
  new URL('volumes.json', outDir),
  JSON.stringify({
    world: { size: [nx, ny, nz], min: BOUNDS.min, max: BOUNDS.min.map((lo, a) => lo + [nx, ny, nz][a] * STEP), distanceRange: DISTANCE_RANGE },
    coast: COAST,
  }, null, 2),
);
console.log(`体数据 ${nx}×${ny}×${nz}，${(packed.length / 1048576).toFixed(1)} MB，${((performance.now() - started) / 1000).toFixed(1)}s`);
