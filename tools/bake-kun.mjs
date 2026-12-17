/**
 * 烘焙鲲：node tools/bake-kun.mjs [--cell 0.5]
 * - models/kun.glb   躯体 body_lod0..2、鳍幅 fins_lod0..1 与飞泉 fall_*，坐标为鲲身局部坐标
 * - models/kun.json  背上草木 { 变体: [[x y z qx qy qz qw s]] } 与亭台人物 { 构件: [[...]] }
 */
import { stat, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Quaternion, Vector3 } from 'three';
import { createKunBody } from './kun/body.mjs';
import { buildCrystals } from './kun/crystals.mjs';
import { buildFins } from './kun/fins.mjs';
import { writeGlb } from './lib/glb.mjs';
import { pack, simplify } from './lib/lod.mjs';
import { createRng, saturate, smoothstep } from './lib/math.mjs';
import { fbm3 } from './lib/noise.mjs';
import { createCascade } from './terrain/cascade.mjs';
import { meshChunk } from './terrain/mesher.mjs';
import { ambientOcclusion, convexity } from './terrain/probe.mjs';

const { values: args } = parseArgs({ options: { cell: { type: 'string', default: '0.5' } } });
const cell = Number(args.cell);
const HALF = 104;                 // 网格化范围的半边长（米）
const HEIGHT = [-30, 70];
const BODY_LODS = [{ ratio: 1, error: 0 }, { ratio: 0.22, error: 0.35 }, { ratio: 0.05, error: 1.4 }];
const FIN_DETAIL = [1, 0.45];
const UP = new Vector3(0, 1, 0);
const HEADWIND = [0, 0, -7];      // 巡游时迎面的风，飞泉随之后掠
/** 峰林间的飞泉，自两侧山壁流出，沿鲲身滑落，于腹侧散作雨雾；参数同 world/waterfalls.mjs。 */
const FALLS = [
  { from: [-26, 33, 1], toward: [1, 0, 0], width: 3.2, speed: 2.6, volume: 0.7, lifetime: 6 },
  { from: [-26, 38, -20], toward: [1, 0, 0], width: 2.6, speed: 2.8, volume: 0.62, lifetime: 6 },
  { from: [26, 25, -1], toward: [-1, 0, 0], width: 2.6, speed: 2.6, volume: 0.66, lifetime: 6 },
  { from: [26, 29, -25], toward: [-1, 0, 0], width: 2.8, speed: 2.8, volume: 0.62, lifetime: 6 },
  { from: [24, 19, 14], toward: [-1, 0, 0], width: 2.4, speed: 2.2, volume: 0.58, lifetime: 5 },
  { from: [-24, 19, 18], toward: [1, 0, 0], width: 2.4, speed: 2.2, volume: 0.58, lifetime: 5 },
];

const started = performance.now();
const seconds = () => `${((performance.now() - started) / 1000).toFixed(1)}s`;
const body = createKunBody();

/** 网格器以区块左下角为原点，此处把鲲平移到单一区块之内。 */
const shifted = {
  ...body,
  setColumn: (x, z) => body.setColumn(x - HALF, z - HALF),
  sample: (x, y, z) => body.sample(x - HALF, y, z - HALF),
};
const mesh = meshChunk(shifted, { chunkX: 0, chunkZ: 0, cellsPerChunk: Math.round((2 * HALF) / cell), cell, yMin: HEIGHT[0], yMax: HEIGHT[1] });
for (let v = 0; v < mesh.positions.length; v += 3) {
  mesh.positions[v] -= HALF;
  mesh.positions[v + 2] -= HALF;
}
const count = mesh.positions.length / 3;
console.log(`躯体 ${count} 顶点，${mesh.indices.length / 3} 三角形  ${seconds()}`);

/** 苔草：台顶与岩阶最盛。 */
const greenery = (x, y, z, ny) => saturate(smoothstep(0.38, 0.75, ny) * (0.8 + fbm3(x * 0.09, y * 0.09, z * 0.09, 3) * 0.9));

mesh.surface = new Uint8Array(count * 4);
mesh.traits = new Uint8Array(count * 4);
for (let v = 0; v < count; v++) {
  const p = mesh.positions.subarray(v * 3, v * 3 + 3);
  const n = mesh.normals.subarray(v * 3, v * 3 + 3);
  const { rock, jade, eye } = body.describe(...p);
  mesh.surface.set([ambientOcclusion(body, ...p, ...n), convexity(body, ...p, ...n, 0.9), greenery(...p, n[1]) * rock].map((c) => c * 255), v * 4);
  mesh.traits.set([rock, jade, eye].map((c) => c * 255), v * 4);
}
console.log(`明暗与材质 ${seconds()}`);

/** 玉晶棱角分明，不经简化，原样并入各级躯体。 */
const crystals = buildCrystals();
const crystalCount = crystals.positions.length / 3;
const join = (a, b) => {
  const out = new a.constructor(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
};
function withCrystals({ indices, positions, normals, surface, traits }) {
  const base = positions.length / 3;
  const fill = (...quad) => Array.from({ length: crystalCount }, () => quad).flat();
  return {
    indices: join(indices, crystals.indices.map((i) => i + base)),
    positions: join(positions, crystals.positions), normals: join(normals, crystals.normals),
    surface: join(surface, fill(235, 128, 0, 0)), traits: join(traits, fill(0, 255, 0, 0)),
  };
}

const bodyLevels = BODY_LODS.map((lod) => withCrystals(pack(mesh, simplify(mesh, lod), { positions: 3, normals: 3, surface: 4, traits: 4 })));
const finLevels = FIN_DETAIL.map(buildFins);
const floats = (array, size) => ({ array: Float32Array.from(array), size });
const meshes = [
  ...bodyLevels.map(({ indices, positions, normals, surface, traits }, lod) => ({
    name: `body_lod${lod}`,
    primitives: [{
      indices,
      attributes: {
        POSITION: { array: positions, size: 3 }, NORMAL: { array: normals, size: 3 },
        COLOR_0: { array: surface, size: 4, normalized: true }, _TRAITS: { array: traits, size: 4, normalized: true },
      },
    }],
  })),
  ...finLevels.map(({ indices, positions, normals, fin, sway, hinge }, lod) => ({
    name: `fins_lod${lod}`,
    primitives: [{
      indices: Uint32Array.from(indices),
      attributes: { POSITION: floats(positions, 3), NORMAL: floats(normals, 3), _FIN: floats(fin, 3), _SWAY: floats(sway, 3), _HINGE: floats(hinge, 4) },
    }],
  })),
];
const pour = createCascade(body, { wind: HEADWIND, floor: -Infinity });
const spring = createRng(23);
meshes.push(...FALLS.map((fall, i) => ({ name: `fall_${i}`, primitives: [pour(fall, i * 37, spring).primitive] })));
for (const { name, primitives: [{ indices }] } of meshes) console.log(`  ${name.padEnd(12)} ${indices.length / 3} 三角形`);

/** 在背上峰林间撒种：names 为轮流取用的变体，spacing 为株距，scale 为大小范围。 */
const rng = createRng(909);
const planted = [];
const flora = {};
function sow({ names, count: wanted, spacing, scale, slope, sink = 0.1 }) {
  for (let attempt = 0, placed = 0; placed < wanted && attempt < wanted * 400; attempt++) {
    const v = Math.floor(rng() * count);
    const [nx, ny, nz] = mesh.normals.subarray(v * 3, v * 3 + 3);
    if (mesh.traits[v * 4] < 230 || mesh.traits[v * 4 + 1] > 20 || mesh.surface[v * 4 + 2] < 90 || ny < slope) continue;
    const [x, y, z] = mesh.positions.subarray(v * 3, v * 3 + 3);
    const [tx, ty, tz] = body.terrace;
    if (Math.hypot(x - tx, z - tz) < 6.2 && Math.abs(y - ty) < 3) continue;
    const size = rng.range(...scale);
    if (planted.some((p) => Math.hypot(p.x - x, p.y - y, p.z - z) < (p.spacing + spacing * size) / 2)) continue;
    planted.push({ x, y, z, spacing: spacing * size });
    const turn = new Quaternion().setFromUnitVectors(UP, new Vector3(nx * 0.15, 1, nz * 0.15).normalize())
      .multiply(new Quaternion().setFromAxisAngle(UP, rng.range(0, Math.PI * 2)));
    const name = names[placed++ % names.length];
    (flora[name] ??= []).push([x, y - sink, z, ...turn.toArray(), size].map((c) => Number(c.toFixed(3))));
  }
}
// 株形取小，反衬鲲躯之巨
sow({ names: ['pine-0', 'pine-1', 'pine-2', 'pine-3'], count: 150, spacing: 4.4, scale: [0.24, 0.5], slope: 0.55 });
sow({ names: ['blossom-0', 'maple-0', 'blossom-1'], count: 26, spacing: 4.6, scale: [0.26, 0.46], slope: 0.7 });
sow({ names: ['broadleaf-0', 'broadleaf-1'], count: 44, spacing: 4.2, scale: [0.22, 0.4], slope: 0.7 });
sow({ names: ['shrub-0', 'shrub-1', 'shrub-2', 'azalea-0', 'shrub-0', 'shrub-1'], count: 150, spacing: 1.7, scale: [0.4, 0.75], slope: 0.6, sink: 0.05 });

/** 峰下一亭，有人倚栏望海。 */
const [tx, ty, tz] = body.terrace;
const standing = (dx, dy, dz, yaw, scale = 1) => [tx + dx, ty + dy, tz + dz, 0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2), scale].map((c) => Number(c.toFixed(3)));
const structures = {
  'pavilion-hex': [standing(0, 0, 0, 0.52, 0.8)],
  'stone-lantern': [standing(-3.2, 0, 2.6, 0, 0.8), standing(3.2, 0, 2.6, 0, 0.8)],
  elder: [standing(0.3, 0.36, 0.9, 0, 0.8)],
  'crane-alert': [standing(-1.8, 0, 3.8, 0.6)],
};

const output = (name) => fileURLToPath(new URL(`../public/assets/models/${name}`, import.meta.url));
await writeGlb(output('kun.glb'), meshes, { quantizePosition: 0 });
await writeFile(output('kun.json'), JSON.stringify({ flora, structures }));
console.log(`背上草木 ${planted.length} 株，网格 ${((await stat(output('kun.glb'))).size / 1048576).toFixed(1)} MB，总计 ${seconds()}`);
