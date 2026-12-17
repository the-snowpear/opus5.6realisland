/**
 * 烘焙宗门建筑：node tools/bake-architecture.mjs
 * 依布局生成全部构件的三级细节（含顶点环境遮蔽），输出：
 * - models/architecture.glb  构件网格，命名为「构件_lod级别」
 * - models/settlement.json   实例变换、切换距离与供镜头避让的包围盒
 * - models/life.json         航线、活动构件、鹤群与烟火
 * - .cache/settlement.json   灯火与草木避让区，供体数据与植被烘焙使用
 */
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { summarizeSolid } from './architecture/solids.mjs';
import { loadCalligraphy } from './lib/calligraphy.mjs';
import { writeGlb } from './lib/glb.mjs';
import { createRng } from './lib/math.mjs';
import { runPool } from './lib/pool.mjs';
import { buildLife } from './world/life.mjs';
import { buildPrecincts } from './world/precincts.mjs';
import { Registry } from './world/registry.mjs';
import { createSurface } from './world/surface.mjs';
import { buildWilds } from './world/wilds.mjs';

const LEVELS = [0, 1, 2];
const SOLID_REACH = 80;   // 细节切换距离不小于此值（米）的静态构件视为实体，镜头须避让
const models = new URL('../public/assets/models/', import.meta.url);
const cache = new URL('../.cache/', import.meta.url);

const started = performance.now();
const elapsed = () => `${((performance.now() - started) / 1000).toFixed(1)}s`;
const town = new Registry();
const rng = createRng(17);
buildPrecincts(town, rng);
const surface = createSurface();
buildWilds(town, surface, rng);
buildLife(town, surface, rng);
console.log(`布局完成 ${elapsed()}：构件 ${town.prefabs.size} 种，实例 ${[...town.instances.values()].reduce((n, list) => n + list.length, 0)} 个`);

const titled = [...town.prefabs.values()].filter(({ params }) => params.title);
const trace = await loadCalligraphy(titled.map(({ params }) => params.title).join(''));
for (const { params } of titled) params.glyphs = trace(params.title);

const tasks = [...town.prefabs].flatMap(([name, { kind, params }]) => LEVELS.map((detail) => ({ name, kind, params, detail })));
const meshes = [];
const triangles = new Map([...town.prefabs.keys()].map((name) => [name, []]));
const solids = {};
await runPool(new URL('./architecture/worker.mjs', import.meta.url), tasks, {
  onResult(primitive, { name, detail }) {
    triangles.get(name)[detail] = primitive.indices.length / 3;
    meshes.push({ name: `${name}_lod${detail}`, primitives: [primitive] });
    if (detail === LEVELS.at(-1) && town.instances.get(name).length && town.prefabs.get(name).reach[0] >= SOLID_REACH) solids[name] = summarizeSolid(primitive);
  },
});
meshes.sort((a, b) => a.name.localeCompare(b.name));
for (const [name, counts] of triangles) console.log(`  ${name.padEnd(28)} ${counts.map((c) => String(c).padStart(7)).join(' ')}  ×${town.instances.get(name).length}`);

const output = new URL('architecture.glb', models);
await writeGlb(fileURLToPath(output), meshes);
await writeFile(new URL('settlement.json', models), JSON.stringify({
  prefabs: Object.fromEntries([...town.prefabs].map(([name, { reach }]) => [name, { reach, solid: solids[name], instances: town.instances.get(name) }])),
}));
await writeFile(new URL('life.json', models), JSON.stringify(town.life));
await mkdir(cache, { recursive: true });
await writeFile(new URL('settlement.json', cache), JSON.stringify({ lights: town.lights, clearings: town.clearings, plantings: town.plantings }));
console.log(`写出 ${((await stat(output)).size / 1048576).toFixed(1)} MB，灯火 ${town.lights.length} 处，避让盒 ${Object.values(solids).flat().length} 个，总计 ${elapsed()}`);
