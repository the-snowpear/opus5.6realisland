import { parentPort, workerData } from 'node:worker_threads';
import { pack, simplify } from '../lib/lod.mjs';
import { clamp, saturate, smoothstep } from '../lib/math.mjs';
import { fbm3 } from '../lib/noise.mjs';
import { strataRelief } from './geology.mjs';
import { meshChunk } from './mesher.mjs';
import { ambientOcclusion, convexity } from './probe.mjs';
import { createSculpture } from './sculpture.mjs';

const { cell, cellsPerChunk, yMin, yMax, lods } = workerData;
const sculpture = createSculpture();

const STRATA_RANGE = 80;
const STREAMS = { positions: 3, normals: 3, surface: 4, aux: 2 };

/** 草木覆盖：岩阶与台顶最盛，崖壁仅零星苔斑，浪溅带裸露。 */
function greenery(x, y, z, ny) {
  const patch = fbm3(x * 0.032, y * 0.032, z * 0.032, 3);
  const slope = smoothstep(0.4, 0.76, ny);
  const onLedge = slope * saturate(0.72 + patch * 0.9);
  const onCliff = (1 - slope) * smoothstep(0.1, 0.45, patch) * 0.42;
  return saturate(onLedge + onCliff) * smoothstep(2.5, 6, y);
}

function describeVertices({ positions, normals }) {
  const count = positions.length / 3;
  const surface = new Uint8Array(count * 4);
  const aux = new Int16Array(count * 2);
  for (let v = 0; v < count; v++) {
    const [x, y, z] = positions.subarray(v * 3, v * 3 + 3);
    const [nx, ny, nz] = normals.subarray(v * 3, v * 3 + 3);
    surface[v * 4] = 255 * ambientOcclusion(sculpture, x, y, z, nx, ny, nz);
    surface[v * 4 + 1] = 255 * convexity(sculpture, x, y, z, nx, ny, nz);
    surface[v * 4 + 2] = 255 * greenery(x, y, z, ny);
    surface[v * 4 + 3] = 255 * sculpture.jadeAt(x, y, z);
    sculpture.setColumn(x, z);
    const warp = sculpture.strataWarp();
    aux[v * 2] = (32767 * warp) / STRATA_RANGE;
    aux[v * 2 + 1] = 32767 * clamp(strataRelief(y + warp) / 1.5, -1, 1);
  }
  return { surface, aux };
}

parentPort.on('message', ({ id, task }) => {
  const mesh = meshChunk(sculpture, { ...task, cellsPerChunk, cell, yMin, yMax });
  if (mesh.indices.length === 0) {
    parentPort.postMessage({ id, result: null });
    return;
  }
  Object.assign(mesh, describeVertices(mesh));
  const levels = lods.map((lod) => pack(mesh, simplify(mesh, lod), STREAMS));
  const transfer = levels.flatMap((l) => Object.values(l).map((a) => a.buffer));
  parentPort.postMessage({ id, result: { levels } }, transfer);
});
