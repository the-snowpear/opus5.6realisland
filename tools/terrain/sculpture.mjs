/**
 * 数字雕刻：以有符号距离场（SDF）描述整座仙山，内部为负。
 *
 * 求值按竖直列组织：setColumn(x, z) 缓存只与水平位置有关的量，随后沿 y 多次采样。
 * 流程：形体并集 → 场地粗凿 → 地质细节 → 与地面融合 → 台面修平。
 */
import { clamp, smin, smoothstep } from '../lib/math.mjs';
import { fbm3, noise3 } from '../lib/noise.mjs';
import { ARCHES, BOUNDS, FLOATERS, PADS, RIDGES, SEA_GATE, SHARDS, buildPillars } from '../world/layout.mjs';
import { createColumn, readColumn, rockRelief } from './geology.mjs';
import { createGround } from './ground.mjs';
import { createDeck, createPad } from './sites.mjs';
import { createArch, createFloater, createPillar, createRidge, createRing, createSeaGate, createShard, createSpires } from './solids.mjs';

const FAR = 1e3;
/** 地质细节能把表面推移的最大距离，粗采样剔除时用作余量。 */
const DETAIL_MARGIN = 9;

/** 按水平位置索引附近的形体。 */
function createGrid(items, cell = 16) {
  const [x0, , z0] = BOUNDS.min;
  const nx = Math.ceil((BOUNDS.max[0] - x0) / cell);
  const nz = Math.ceil((BOUNDS.max[2] - z0) / cell);
  const cells = Array.from({ length: nx * nz }, () => []);
  const index = (v, origin, n) => clamp(Math.floor((v - origin) / cell), 0, n - 1);
  const reach = DETAIL_MARGIN + 14;
  for (const item of items) {
    const [ax, az, bx, bz] = item.bounds;
    for (let k = index(az - reach, z0, nz); k <= index(bz + reach, z0, nz); k++) {
      for (let i = index(ax - reach, x0, nx); i <= index(bx + reach, x0, nx); i++) cells[k * nx + i].push(item);
    }
  }
  return (x, z) => cells[index(z, z0, nz) * nx + index(x, x0, nx)];
}

export function createSculpture() {
  const ring = createRing();
  const shards = SHARDS.map(createShard);
  const floaters = FLOATERS.map(createFloater);
  const solidsAt = createGrid([
    ...buildPillars().map(createPillar),
    ...ARCHES.map(createArch),
    ...RIDGES.map(createRidge),
    ...floaters,
    ...FLOATERS.flatMap(createSpires),
    ...shards,
    createSeaGate(SEA_GATE),
    ring,
  ]);
  const sitesAt = createGrid([...PADS.map(createPad), ...[...ARCHES, ...RIDGES].filter((s) => s.deck).map(createDeck)]);
  const sampleGround = createGround();

  const col = { ...createColumn(), ground: 0, groundScale: 1, groundCliff: 0 };
  let x = 0;
  let z = 0;
  let solids = [];
  let sites = [];

  function setColumn(px, pz) {
    x = px;
    z = pz;
    readColumn(x, z, col);
    sampleGround(x, z, col);
    solids = solidsAt(x, z);
    sites = sitesAt(x, z);
  }

  function shaped(y) {
    let d = FAR;
    for (const solid of solids) d = smin(d, solid.distance(x, y, z, col), solid.blend);
    for (const site of sites) d = site.rough(d, x, y, z, col);
    return d;
  }

  /** 岩体起伏，另加海浪掏蚀出的水线凹槽。 */
  const geology = (y) => rockRelief(x, y, z, col) + 2.4 * Math.exp(-(((y - 1.8) / 2.6) ** 2)) - 1.8;

  /** 忽略地质细节的粗略距离。 */
  const macro = (y) => {
    let d = smin(shaped(y), (y - col.ground) * col.groundScale, 5);
    for (const site of sites) d = site.finish(d, x, y, z);
    return d;
  };

  function distance(y) {
    let rock = shaped(y);
    let ground = (y - col.ground) * col.groundScale;
    const detail = rock < 22 || (col.groundCliff > 0 && Math.abs(ground) < 22) ? geology(y) : 0;
    rock += detail;
    ground += detail * col.groundCliff + fbm3(x * 0.11, y * 0.11, z * 0.11, 3) * 2 * (1 - col.groundCliff * 0.6);
    let d = smin(rock, ground, 5);
    for (const site of sites) d = site.finish(d, x, y, z);
    return d;
  }

  /** 玉髓暴露度：断口截面、自断口蔓延的裂纹、碎片破裂面与悬山根尖。 */
  function jadeAt(px, py, pz) {
    setColumn(px, pz);
    const { solid, gap } = ring.shape(px, py, pz, col);
    const crack = Math.abs(noise3(px * 0.06, py * 0.06, pz * 0.06 + 70));
    const section = smoothstep(-3, -8, solid) * smoothstep(5, 1.5, Math.abs(gap));
    const onRing = solid < 7 && gap < 2;
    let jade = Math.max(section, onRing ? smoothstep(0.05, 0.012, crack) * smoothstep(-110, -6, gap) * 0.8 : 0);
    for (const { center, size } of shards) {
      const dx = px - center[0];
      const dy = py - center[1];
      const dz = pz - center[2];
      if (Math.hypot(dx, dy, dz) > size * 1.7) continue;
      const facing = (-dx * 0.75 - dy * 0.6 + dz * 0.2) / size;
      jade = Math.max(jade, smoothstep(0.58, 0.78, facing), smoothstep(0.06, 0.015, crack) * 0.75);
    }
    for (const { spec, distance: sdf } of floaters) {
      const below = (spec.y - py) / spec.depth;
      if (below < 0.5 || below > 1.3 || Math.hypot(px - spec.x, pz - spec.z) > spec.r) continue;
      if (sdf(px, py, pz, col) > 8) continue;
      jade = Math.max(jade, smoothstep(0.66, 0.98, below + noise3(px * 0.08, py * 0.05, pz * 0.08) * 0.35));
    }
    return jade;
  }

  return {
    margin: DETAIL_MARGIN,
    setColumn,
    macro,
    distance,
    strataWarp: () => col.strataWarp,
    sample(px, py, pz) {
      setColumn(px, pz);
      return distance(py);
    },
    sampleMacro(px, py, pz) {
      setColumn(px, pz);
      return macro(py);
    },
    jadeAt,
  };
}
