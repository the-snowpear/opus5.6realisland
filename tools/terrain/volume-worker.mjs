import { parentPort, workerData } from 'node:worker_threads';
import { createSculpture } from './sculpture.mjs';

const { grid, shared } = workerData;
const { nx, ny, nz, step, origin } = grid;
const field = new Float32Array(shared.field);
const sky = new Float32Array(shared.sky);

const sculpture = createSculpture();

/** 第一遍：逐层求宏观距离。 */
function fillDistance(k) {
  for (let i = 0; i < nx; i++) {
    sculpture.setColumn(origin[0] + (i + 0.5) * step, origin[2] + (k + 0.5) * step);
    for (let j = 0; j < ny; j++) field[(k * ny + j) * nx + i] = sculpture.macro(origin[1] + (j + 0.5) * step);
  }
}

function sampleField(x, y, z) {
  if (x < 0 || y < 0 || z < 0 || x >= nx - 1 || y >= ny - 1 || z >= nz - 1) return 99;
  const i = x | 0;
  const j = y | 0;
  const k = z | 0;
  const u = x - i;
  const v = y - j;
  const w = z - k;
  const o = (k * ny + j) * nx + i;
  const row = nx;
  const layer = nx * ny;
  const near = (field[o] * (1 - u) + field[o + 1] * u) * (1 - v) + (field[o + row] * (1 - u) + field[o + row + 1] * u) * v;
  const p = o + layer;
  const far = (field[p] * (1 - u) + field[p + 1] * u) * (1 - v) + (field[p + row] * (1 - u) + field[p + row + 1] * u) * v;
  return near * (1 - w) + far * w;
}

const DIRECTIONS = Array.from({ length: 40 }, (_, n) => {
  // 余弦加权的上半球采样
  const r = Math.sqrt((n + 0.5) / 40);
  const phi = n * 2.39996;
  return [r * Math.cos(phi), Math.sqrt(1 - r * r), r * Math.sin(phi)];
});

/** 第二遍：在距离场中做锥形步进，求每个体素能看见多少天空。 */
function fillSky(k) {
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const o = (k * ny + j) * nx + i;
      if (field[o] < -step * 2.5) continue;
      let visible = 0;
      for (const [dx, dy, dz] of DIRECTIONS) {
        let t = Math.max(step, -field[o] + step * 0.8);
        let open = 1;
        while (t < 520 && open > 0.02) {
          const d = sampleField(i + (dx * t) / step, j + (dy * t) / step, k + (dz * t) / step);
          open = Math.min(open, Math.max(0, 0.5 + (d * 4.5) / t));
          t += Math.max(d * 0.8, step * 0.6);
        }
        visible += Math.min(1, open);
      }
      sky[o] = visible / DIRECTIONS.length;
    }
  }
}

/** 海岸图的一行：海平面处到岩体的距离与水深。 */
function coastRow({ row, size, extent }) {
  const distance = new Float32Array(size);
  const depth = new Float32Array(size);
  const texel = extent / size;
  for (let i = 0; i < size; i++) {
    const x = (i + 0.5) * texel - extent / 2;
    const z = (row + 0.5) * texel - extent / 2;
    sculpture.setColumn(x, z);
    distance[i] = sculpture.distance(0.4);
    let y = 0;
    while (y > -24 && sculpture.macro(y) > 0.4) y -= 1;
    depth[i] = -y;
  }
  return { distance, depth };
}

const STAGES = { distance: fillDistance, sky: fillSky, coast: coastRow };
parentPort.on('message', ({ id, task }) => {
  const result = STAGES[task.stage](task.slice ?? task);
  parentPort.postMessage({ id, result });
});
