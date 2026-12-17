/**
 * 夜间局部光照：把灯火与玉髓视作点光源，烘焙进低分辨率三维场，
 * 让岩壁、树木与云雾在夜里被附近的灯光染色。
 */
import { readFile } from 'node:fs/promises';
import { FLOATERS, RING, SHARDS, ringToWorld } from './layout.mjs';

const settlement = new URL('../../.cache/settlement.json', import.meta.url);

/** 玉髓光源：断口两端、悬山根部与每块碎片。 */
function jadeLights() {
  const mid = (RING.outer + RING.inner) / 2 + 10;
  const tips = RING.gap.map((angle, i) => {
    const a = angle + (i ? 0.03 : -0.03);
    return { position: ringToWorld(Math.cos(a) * mid, Math.sin(a) * mid), reach: 46, power: 1 };
  });
  const shards = SHARDS.map(({ deg, dr, dw, size, lift }) => {
    const a = (deg * Math.PI) / 180;
    const r = mid + 2 + dr;
    return { position: ringToWorld(Math.cos(a) * r, Math.sin(a) * r + lift, dw), reach: size * 1.6, power: 0.7 };
  });
  const roots = FLOATERS.map((f) => ({ position: [f.x, f.y - f.depth * 0.8, f.z], reach: f.r * 0.8, power: 0.8 }));
  return [...tips, ...shards, ...roots];
}

/** 暖光取自建筑烘焙登记的全部灯火。 */
export async function gatherLights() {
  const { lights } = JSON.parse(await readFile(settlement, 'utf8'));
  return { warm: lights, jade: jadeLights() };
}

/** 反平方衰减累加；距离场用于判断光源与体素间是否隔着岩体。 */
export function illuminate({ nx, ny, nz, step, origin }, field, lights) {
  const accumulate = (sources) => {
    const out = new Float32Array(nx * ny * nz);
    for (const { position, reach, power } of sources) {
      const extent = reach * 3;
      const lo = position.map((p, a) => Math.max(0, Math.floor((p - extent - origin[a]) / step)));
      const hi = position.map((p, a) => Math.min([nx, ny, nz][a] - 1, Math.ceil((p + extent - origin[a]) / step)));
      for (let k = lo[2]; k <= hi[2]; k++) {
        for (let j = lo[1]; j <= hi[1]; j++) {
          for (let i = lo[0]; i <= hi[0]; i++) {
            const o = (k * ny + j) * nx + i;
            if (field[o] < -step) continue;
            const dx = origin[0] + (i + 0.5) * step - position[0];
            const dy = origin[1] + (j + 0.5) * step - position[1];
            const dz = origin[2] + (k + 0.5) * step - position[2];
            const d2 = (dx * dx + dy * dy + dz * dz) / (reach * reach);
            const window = Math.max(0, 1 - d2 / 9);
            out[o] += (power * window * window) / (1 + d2 * 4);
          }
        }
      }
    }
    return out;
  };
  return { warm: accumulate(lights.warm), jade: accumulate(lights.jade) };
}
