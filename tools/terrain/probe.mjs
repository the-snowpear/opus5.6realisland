/** 由距离场探测表面的明暗：环境遮蔽与凹凸。 */
import { saturate } from '../lib/math.mjs';

const AO_TAPS = [[1.2, 0.8], [3, 1], [7, 1], [16, 0.9], [36, 0.7]];

/** 0 为全遮蔽，1 为开阔。 */
export function ambientOcclusion(sculpture, x, y, z, nx, ny, nz) {
  let occlusion = 0;
  let total = 0;
  for (const [reach, weight] of AO_TAPS) {
    const d = sculpture.sample(x + nx * reach, y + ny * reach, z + nz * reach);
    occlusion += weight * saturate(1 - d / reach);
    total += weight;
  }
  return 1 - occlusion / total;
}

/** 0.5 为平坦，越大越凸（棱角），越小越凹（缝隙）。r 为探测半径（米）。 */
export function convexity(sculpture, x, y, z, nx, ny, nz, r = 1.4) {
  const outside = sculpture.sample(x + nx * r, y + ny * r, z + nz * r);
  const inside = sculpture.sample(x - nx * r, y - ny * r, z - nz * r);
  return saturate(0.5 + (outside + inside) / (2 * r));
}