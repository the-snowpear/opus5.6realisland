/** 工作线程：构造单个构件的某级细节，并以射线投射烘焙顶点环境遮蔽（按几何内容缓存）。 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parentPort } from 'node:worker_threads';
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { saturate } from '../lib/math.mjs';
import { MeshBuilder } from './builder.mjs';
import { KINDS } from './kinds.mjs';

const RAYS = 48;
const REACH = 9;
const BIAS = 0.03;
const INSET = 0.3;
const MAX_INSET = 1.6;
const CACHE = new URL('../../.cache/occlusion/', import.meta.url);
mkdirSync(CACHE, { recursive: true });

/** 余弦加权半球方向（切线空间，z 为法线）。 */
const DIRECTIONS = Array.from({ length: RAYS }, (_, i) => {
  const u = (i + 0.5) / RAYS;
  const a = i * 2.39996323;
  const r = Math.sqrt(u);
  return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)];
});

/** 顶点所邻三角形的平均质心。大面片的角点常埋在邻件里，向内取样才代表整片明暗。 */
function inwardTargets(position, indices) {
  const sum = new Float64Array(position.length);
  const weight = new Float64Array(position.length / 3);
  for (let t = 0; t < indices.length; t += 3) {
    for (const i of [indices[t], indices[t + 1], indices[t + 2]]) {
      for (let a = 0; a < 3; a++) sum[i * 3 + a] += (position[indices[t] * 3 + a] + position[indices[t + 1] * 3 + a] + position[indices[t + 2] * 3 + a]) / 3;
      weight[i]++;
    }
  }
  return sum.map((c, i) => c / (weight[Math.floor(i / 3)] || 1));
}

/** 返回逐顶点的开阔度 0..255。 */
function bakeOcclusion({ indices, attributes }) {
  const position = attributes.POSITION.array;
  const normal = attributes.NORMAL.array;
  const result = new Uint8Array(position.length / 3);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setIndex(new BufferAttribute(Uint32Array.from(indices), 1));
  const bvh = new MeshBVH(geometry, { indirect: true });
  const ray = new Ray();
  const [n, t, s] = [new Vector3(), new Vector3(), new Vector3()];
  const cache = new Map();
  const inward = inwardTargets(position, indices);
  const point = new Vector3();
  const shift = new Vector3();

  for (let i = 0; i < result.length; i++) {
    point.fromArray(position, i * 3);
    shift.fromArray(inward, i * 3).sub(point).multiplyScalar(INSET).clampLength(0, MAX_INSET);
    point.add(shift);
    const key = point.toArray().map((c) => Math.round(c * 40)).join() + [0, 1, 2].map((a) => Math.round(normal[i * 3 + a] * 4)).join();
    let open = cache.get(key);
    if (open === undefined) {
      n.fromArray(normal, i * 3).normalize();
      t.set(Math.abs(n.y) < 0.9 ? 0 : 1, Math.abs(n.y) < 0.9 ? 1 : 0, 0).cross(n).normalize();
      s.crossVectors(n, t);
      ray.origin.copy(point).addScaledVector(n, BIAS);
      let blocked = 0;
      for (const [x, y, z] of DIRECTIONS) {
        ray.direction.set(0, 0, 0).addScaledVector(t, x).addScaledVector(s, y).addScaledVector(n, z);
        const hit = bvh.raycastFirst(ray, DoubleSide, 0, REACH);
        if (hit) blocked += 1 - (hit.distance / REACH) ** 2;
      }
      open = saturate(1 - blocked / RAYS);
      cache.set(key, open);
    }
    result[i] = Math.round(255 * open);
  }
  return result;
}

function occlusionOf(primitive) {
  const { POSITION, NORMAL } = primitive.attributes;
  const hash = createHash('sha1').update(`${RAYS}/${REACH}/${INSET}`);
  for (const { array } of [POSITION, NORMAL, { array: primitive.indices }]) hash.update(new Uint8Array(array.buffer));
  const file = new URL(`${hash.digest('hex')}.bin`, CACHE);
  if (existsSync(file)) return readFileSync(file);
  const result = bakeOcclusion(primitive);
  writeFileSync(file, result);
  return result;
}

parentPort.on('message', ({ id, task: { kind, params, detail } }) => {
  const builder = new MeshBuilder();
  KINDS[kind](builder, detail, params ?? {});
  const primitive = builder.toPrimitive();
  const color = primitive.attributes.COLOR_0.array;
  occlusionOf(primitive).forEach((open, i) => (color[i * 4 + 3] = open));
  parentPort.postMessage({ id, result: primitive });
});
