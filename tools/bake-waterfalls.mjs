/**
 * 烘焙瀑布：node tools/bake-waterfalls.mjs
 * 输出 models/waterfalls.glb，落点水雾写入 models/sprays.json。
 */
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { writeGlb } from './lib/glb.mjs';
import { createRng } from './lib/math.mjs';
import { createCascade } from './terrain/cascade.mjs';
import { createSculpture } from './terrain/sculpture.mjs';
import { WATERFALLS } from './world/waterfalls.mjs';

const models = new URL('../public/assets/models/', import.meta.url);

/** 落点水雾：取落地水束的质心与散布半径。 */
function describeSpray(strands, width) {
  const ends = strands.filter((s) => s.landed).map((s) => s.rows.at(-1).p);
  if (ends.length < strands.length * 0.4) return null;
  const center = [0, 1, 2].map((k) => ends.reduce((sum, p) => sum + p[k], 0) / ends.length);
  return { position: center.map((c) => Number(c.toFixed(2))), radius: Number((width * 0.75 + 5).toFixed(2)) };
}

const pour = createCascade(createSculpture());
const rng = createRng(5);
const sprays = [];
const meshes = WATERFALLS.map((fall, index) => {
  const { strands, primitive } = pour(fall, index * 37, rng);
  const spray = describeSpray(strands, fall.width);
  if (spray) sprays.push({ id: fall.id, ...spray });
  const end = strands[strands.length >> 1].rows;
  console.log(`${fall.id.padEnd(12)} ${end[0].p.map((c) => c.toFixed(0))} → ${end.at(-1).p.map((c) => c.toFixed(0))}  ${spray ? '落地' : '散作雾'}`);
  return { name: fall.id, primitives: [primitive] };
});
await writeGlb(fileURLToPath(new URL('waterfalls.glb', models)), meshes);
await writeFile(new URL('sprays.json', models), JSON.stringify(sprays, null, 2));