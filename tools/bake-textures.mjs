/** 烘焙全部纹理：node tools/bake-textures.mjs [名称…]，缺省为全部材质与枝叶图层。 */
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { FOLIAGE_NAMES } from '../src/config/foliage-layers.js';
import { runPool } from './lib/pool.mjs';
import { RECIPES } from './textures/recipes.mjs';

const outDir = fileURLToPath(new URL('../public/assets/textures', import.meta.url));
const requested = process.argv.slice(2);
const wanted = (names) => (requested.length ? names.filter((name) => requested.includes(name)) : names);
await mkdir(outDir, { recursive: true });

const started = performance.now();
const bake = async (worker, tasks) => {
  if (!tasks.length) return;
  await runPool(new URL(worker, import.meta.url), tasks, {
    onResult: (bytes, { name }) => console.log(`${name}  ${(bytes / 1048576).toFixed(2)} MB`),
  });
};
await bake('./textures/worker.mjs', wanted(Object.keys(RECIPES)).map((name) => ({ name, size: RECIPES[name].size ?? 2048, outDir })));
await bake('./textures/foliage-worker.mjs', wanted(FOLIAGE_NAMES).map((name) => ({ name, size: 1024, outDir, quality: 70 })));
console.log(`纹理完成 ${((performance.now() - started) / 1000).toFixed(1)}s`);