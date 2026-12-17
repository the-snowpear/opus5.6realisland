/**
 * 烘焙地貌网格：node tools/bake-terrain.mjs [--cell 1.25]
 * 按区块并行网格化，每块输出多级 LOD，写入 public/assets/models/terrain.glb。
 */
import { stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { writeGlb } from './lib/glb.mjs';
import { runPool } from './lib/pool.mjs';
import { BOUNDS } from './world/layout.mjs';

const { values: args } = parseArgs({ options: { cell: { type: 'string', default: '1.25' } } });
const CHUNK_SIZE = 130;
const cell = Number(args.cell);
const cellsPerChunk = Math.round(CHUNK_SIZE / cell);
const LODS = [
  { ratio: 0.28, error: 0.3 },
  { ratio: 0.08, error: 1.0 },
  { ratio: 0.02, error: 3.5 },
];
const output = fileURLToPath(new URL('../public/assets/models/terrain.glb', import.meta.url));

const tasks = [];
for (let chunkZ = Math.floor(BOUNDS.min[2] / CHUNK_SIZE); chunkZ * CHUNK_SIZE < BOUNDS.max[2]; chunkZ++) {
  for (let chunkX = Math.floor(BOUNDS.min[0] / CHUNK_SIZE); chunkX * CHUNK_SIZE < BOUNDS.max[0]; chunkX++) {
    tasks.push({ chunkX, chunkZ });
  }
}

const started = performance.now();
const meshes = [];
const triangles = LODS.map(() => 0);
await runPool(new URL('./terrain/chunk-worker.mjs', import.meta.url), tasks, {
  workerData: { cell, cellsPerChunk, yMin: BOUNDS.min[1], yMax: BOUNDS.max[1], lods: LODS },
  onResult(result, { chunkX, chunkZ }) {
    result?.levels.forEach((level, lod) => {
      triangles[lod] += level.indices.length / 3;
      meshes.push({
        name: `chunk_${chunkX}_${chunkZ}_lod${lod}`,
        primitives: [{
          material: 'rock',
          indices: level.indices,
          attributes: {
            POSITION: { array: level.positions, size: 3 },
            NORMAL: { array: level.normals, size: 3 },
            COLOR_0: { array: level.surface, size: 4, normalized: true },
            _AUX: { array: level.aux, size: 2, normalized: true },
          },
        }],
      });
    });
  },
});
meshes.sort((a, b) => a.name.localeCompare(b.name));
console.log(`网格化 ${((performance.now() - started) / 1000).toFixed(1)}s，三角形 ${triangles.map((t) => `${(t / 1e6).toFixed(2)}M`).join(' / ')}`);
await writeGlb(output, meshes, { quantizePosition: 16 });
console.log(`写出 ${output}（${((await stat(output)).size / 1048576).toFixed(1)} MB），总计 ${((performance.now() - started) / 1000).toFixed(1)}s`);
