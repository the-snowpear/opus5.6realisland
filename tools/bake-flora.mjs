/**
 * 烘焙草木：node tools/bake-flora.mjs（需先烘焙山体与建筑）
 * 在山体网格上按生境撒种，输出：
 * - models/flora.glb   各树种、各变体的多级细节网格「种类-变体_lod级别」
 * - models/flora.bin   实例变换 Float32 [x y z qx qy qz qw s]，按变体、空间簇连续排列
 * - models/flora.json  各变体的切换与隐去距离、空间簇 [起点, 株数, 球心 x y z, 半径]
 */
import { readFile, stat, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Euler, Quaternion, Sphere, Vector3 } from 'three';
import { FOLIAGE_LAYERS } from '../src/config/foliage-layers.js';
import { INSCRIPTIONS } from '../src/config/inscriptions.js';
import { MeshBuilder } from './architecture/builder.mjs';
import { SPECIES_KINDS } from './flora/species.mjs';
import { writeGlb } from './lib/glb.mjs';
import { createRng } from './lib/math.mjs';
import { FLORA } from './world/flora.mjs';
import { ARCHES, PADS, RIDGES } from './world/layout.mjs';
import { createSurface } from './world/surface.mjs';
import { createTerrainSampler } from './world/terrain-sampler.mjs';

const models = new URL('../public/assets/models/', import.meta.url);
const settlement = JSON.parse(await readFile(new URL('../.cache/settlement.json', import.meta.url), 'utf8'));
const started = performance.now();
const rng = createRng(101);
const surface = createSurface();
const terrain = await createTerrainSampler(fileURLToPath(new URL('terrain.glb', models)));
console.log(`载入山体 ${((performance.now() - started) / 1000).toFixed(1)}s`);

/** 球形占位的空间索引。 */
class Occupancy {
  constructor(cell) {
    this.cell = cell;
    this.cells = new Map();
  }
  key(x, y, z) {
    return `${Math.floor(x / this.cell)},${Math.floor(y / this.cell)},${Math.floor(z / this.cell)}`;
  }
  add(p, radius) {
    const key = this.key(...p);
    if (!this.cells.has(key)) this.cells.set(key, []);
    this.cells.get(key).push([...p, radius]);
  }
  blocked([x, y, z], radius) {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      const list = this.cells.get(this.key(x + i * this.cell, y + j * this.cell, z + k * this.cell));
      if (list?.some(([a, b, c, r]) => Math.hypot(a - x, (b - y) * 0.7, c - z) < radius + r)) return true;
    }
    return false;
  }
}

const clearings = new Occupancy(32);
for (const [x, y, z, r] of settlement.clearings) clearings.add([x, y, z], r);
for (const { text, center: [x, y, z], size } of INSCRIPTIONS) {
  // 题刻竖排，逐字留白
  [...text].forEach((_, i) => clearings.add([x, y + ((text.length - 1) / 2 - i) * size, z], size * 0.8));
}

/** 台地铺装、桥面与石阶之上不生草木。 */
function onPavement([x, y, z]) {
  const onPad = PADS.some((pad) => {
    const [dx, dz] = [x - pad.x, z - pad.z];
    const [c, s] = [Math.cos(pad.yaw), Math.sin(pad.yaw)];
    const natural = pad.id === 'sword' || pad.id === 'crane';
    return !natural && Math.abs(y - pad.y) < 3 && Math.abs(dx * c - dz * s) < pad.hx + 0.4 && Math.abs(dx * s + dz * c) < pad.hz + 0.4;
  });
  return onPad || [...ARCHES, ...RIDGES].some(({ a, b, rise = 0, deck }) => {
    if (!deck) return false;
    const [ux, uz] = [b[0] - a[0], b[2] - a[2]];
    const t = ((x - a[0]) * ux + (z - a[2]) * uz) / (ux * ux + uz * uz);
    if (t < -0.02 || t > 1.02) return false;
    const top = a[1] + (b[1] - a[1]) * t + rise * (1 - (2 * t - 1) ** 2);
    return Math.hypot(x - a[0] - ux * t, z - a[2] - uz * t) < deck + 0.6 && Math.abs(y - top) < 6;
  });
}

const occupied = new Occupancy(6);
const instances = new Map();
const turn = new Quaternion();
const record = (name, position, quaternion, scale) => instances.get(name).push([...position, ...quaternion.toArray(), scale]);
const variantNames = (species) => FLORA[species].variants.map((_, i) => `${species}-${i}`);

function scatter(species) {
  const { count, spacing, scale, crown, suits, cliff = false, sink = 0.05 } = FLORA[species];
  const names = variantNames(species);
  const draw = terrain.weighted(suits);
  let placed = 0;
  for (let attempt = 0; placed < count && attempt < count * 14; attempt++) {
    const { position, normal } = draw(rng);
    const size = rng.range(...scale);
    const half = (spacing * size) / 2;
    if (onPavement(position) || clearings.blocked(position, half * 0.6) || occupied.blocked(position, half)) continue;
    const flat = Math.hypot(normal[0], normal[2]) || 1;
    const outward = [normal[0] / flat, normal[2] / flat];
    if (crown) {
      const reach = cliff ? crown[0] * size : 0;
      const center = [position[0] + outward[0] * reach, position[1] + crown[0] * size * (cliff ? 0.5 : 1), position[2] + outward[1] * reach];
      if (surface.distance(...center) < crown[1] * size) continue;
    }
    if (cliff) turn.setFromEuler(new Euler(rng.range(-0.15, 0.15), Math.atan2(...outward) + rng.range(-0.3, 0.3), rng.range(-0.12, 0.12), 'YXZ'));
    else {
      // 随坡微倾，草丛贴地更甚
      const follow = crown ? 0.12 : 0.55;
      const up = new Vector3(normal[0] * follow, 1, normal[2] * follow).normalize();
      turn.setFromUnitVectors(new Vector3(0, 1, 0), up).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), rng.range(0, Math.PI * 2)));
    }
    record(names[placed % names.length], [position[0], position[1] - sink, position[2]], turn, size);
    occupied.add(position, half);
    placed++;
  }
  console.log(`  ${species.padEnd(12)} ${placed}`);
}

for (const species of Object.keys(FLORA)) for (const name of variantNames(species)) instances.set(name, []);
for (const { name, position, scale, yaw } of settlement.plantings) {
  record(name, position, turn.setFromAxisAngle(new Vector3(0, 1, 0), yaw), scale);
  occupied.add(position, 2);
}
for (const species of Object.keys(FLORA)) scatter(species);

/** 按立方格聚簇，供运行时整簇剔除；簇内保持撒种的随机次序，便于按比例抽稀。 */
function cluster(list, cell, { center, radius }) {
  const cells = new Map();
  for (const item of list) {
    const key = item.slice(0, 3).map((c) => Math.floor(c / cell)).join();
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(item);
  }
  return [...cells.values()].map((items) => {
    const spheres = items.map(([x, y, z, qx, qy, qz, qw, s]) => ({
      center: center.clone().applyQuaternion(turn.set(qx, qy, qz, qw)).multiplyScalar(s).add(new Vector3(x, y, z)), radius: radius * s,
    }));
    const middle = spheres.reduce((sum, sphere) => sum.add(sphere.center), new Vector3()).divideScalar(items.length);
    const reach = Math.max(...spheres.map((sphere) => sphere.center.distanceTo(middle) + sphere.radius));
    return { items, sphere: [...middle.toArray(), reach].map((c) => Number(c.toFixed(1))) };
  });
}

const meshes = [];
const variants = {};
const packed = [];
for (const [species, { variants: list, reach, hide, cell = 100, shadow = true }] of Object.entries(FLORA)) {
  list.forEach(([kind, params], i) => {
    const name = `${species}-${i}`;
    const builders = Array.from({ length: reach.length + 1 }, (_, detail) => {
      const builder = new MeshBuilder(FOLIAGE_LAYERS);
      SPECIES_KINDS[kind](builder, detail, params);
      meshes.push({ name: `${name}_lod${detail}`, primitives: [builder.toPrimitive('foliage')] });
      return builder;
    });
    const bounds = new Sphere().setFromPoints(Array.from({ length: builders[0].count }, (_, k) => new Vector3().fromArray(builders[0].positions, k * 3)));
    const clusters = cluster(instances.get(name), cell, bounds).map(({ items, sphere }) => {
      const offset = packed.length;
      packed.push(...items);
      return [offset, items.length, ...sphere];
    });
    variants[name] = { reach, hide, shadow, clusters };
    console.log(`  ${name.padEnd(14)} ${builders.map((b) => String(b.indices.length / 3).padStart(6)).join(' ')}  ×${instances.get(name).length}（${clusters.length} 簇）`);
  });
}
const glb = fileURLToPath(new URL('flora.glb', models));
await writeGlb(glb, meshes, { quantizePosition: 0 });
await writeFile(new URL('flora.bin', models), Buffer.from(Float32Array.from(packed.flat()).buffer));
await writeFile(new URL('flora.json', models), JSON.stringify({ variants }));
console.log(`草木 ${packed.length} 株，网格 ${((await stat(glb)).size / 1048576).toFixed(1)} MB，总计 ${((performance.now() - started) / 1000).toFixed(1)}s`);