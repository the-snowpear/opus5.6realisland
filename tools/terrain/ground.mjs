/** 岛基地势：断崖海岸、阶地丘陵，以及中轴两侧直抵台地脚下的峡湾。 */
import { clamp, lerp, smoothstep } from '../lib/math.mjs';
import { fbm2, noise2, ridged3 } from '../lib/noise.mjs';
import { BOUNDS } from '../world/layout.mjs';

const SEABED = -30;
const TERRACE = 10;

/** 到海岸线的归一化距离，岛内为正。 */
function inland(x, z) {
  const r = Math.hypot(x, z * 1.04);
  const theta = Math.atan2(z, x);
  const lobes = 50 * noise2(Math.cos(theta) * 2.1 + 4, Math.sin(theta) * 2.1);
  const coves = 44 * (ridged3(x * 0.011, 2.5, z * 0.011, 2) - 0.55);
  return 1 - r / (470 + lobes + coves + 12 * noise2(x * 0.04, z * 0.04 + 9));
}

export function groundHeight(x, z) {
  const shore = inland(x, z);
  const steep = 0.5 + 0.5 * smoothstep(-0.3, 0.25, noise2(x * 0.008 + 40, z * 0.008));
  const cliff = smoothstep(lerp(-0.12, -0.03, steep), 0.02, shore);
  const hill = 9 + 11 * steep + 30 * smoothstep(0.04, 0.45, shore) + fbm2(x * 0.012, z * 0.012, 4) * 34;
  const level = hill / TERRACE;
  const stepped = (Math.floor(level) + smoothstep(0.55, 1, level - Math.floor(level))) * TERRACE;
  const land = lerp(SEABED, Math.max(3, lerp(hill, stepped, 0.75)), cliff);

  const fjordHalf = 106 + 40 * noise2(z * 0.011, 3.1) + 12 * noise2(z * 0.04, x * 0.01) + smoothstep(190, 420, z) * 52;
  const fjord = smoothstep(fjordHalf + 22, fjordHalf - 8, Math.abs(x)) * smoothstep(62, 92, z);
  return lerp(land, Math.min(land, -14 + 6 * noise2(x * 0.03, z * 0.03)), fjord);
}

const STEP = 2.5;

/** 预采样的高度场；sample 写出高度、坡度修正系数与陡峭度。 */
export function createGround() {
  const [x0, , z0] = BOUNDS.min;
  const nx = Math.ceil((BOUNDS.max[0] - x0) / STEP) + 2;
  const nz = Math.ceil((BOUNDS.max[2] - z0) / STEP) + 2;
  const heights = new Float32Array(nx * nz);
  for (let k = 0; k < nz; k++) {
    for (let i = 0; i < nx; i++) heights[k * nx + i] = groundHeight(x0 + i * STEP, z0 + k * STEP);
  }
  return function sample(x, z, out) {
    const fx = clamp((x - x0) / STEP, 0, nx - 1.001);
    const fz = clamp((z - z0) / STEP, 0, nz - 1.001);
    const i = fx | 0;
    const k = fz | 0;
    const u = fx - i;
    const v = fz - k;
    const o = k * nx + i;
    const h00 = heights[o];
    const h10 = heights[o + 1];
    const h01 = heights[o + nx];
    const h11 = heights[o + nx + 1];
    const slopeX = lerp(h10 - h00, h11 - h01, v) / STEP;
    const slopeZ = lerp(h01 - h00, h11 - h10, u) / STEP;
    const slope = Math.hypot(slopeX, slopeZ);
    out.ground = lerp(lerp(h00, h10, u), lerp(h01, h11, u), v);
    out.groundScale = 1 / Math.sqrt(1 + slope * slope);
    out.groundCliff = smoothstep(0.45, 1.3, slope);
  };
}
