/** 鲲身的玉晶：成丛自峰林脚下破皮而出，主晶高耸、子晶四散。六棱柱，棱面平直。 */
import { Vector3 } from 'three';
import { createRng } from '../lib/math.mjs';
import { flankAt } from './body.mjs';

/** angle 为自背中线向两侧的方位角，size 为主晶长度（米）。 */
const CLUSTERS = [
  { z: 35, angle: 0.8, size: 8 }, { z: 19, angle: -0.86, size: 11 }, { z: -5, angle: 0.9, size: 13.5 }, { z: -15, angle: -0.92, size: 9 },
  { z: -34, angle: 0.84, size: 9 }, { z: -42, angle: -0.76, size: 11 }, { z: 62, angle: 0.1, size: 5 }, { z: 66, angle: -0.2, size: 3.6 },
];
const SHARDS = 9;
const SIDES = 6;

function growCluster({ z, angle, size }, rng) {
  const foot = new Vector3(...flankAt(z, angle));
  const outward = new Vector3(Math.sin(angle), Math.cos(angle), -0.18);
  return Array.from({ length: SHARDS }, (_, i) => {
    const main = i === 0;
    const spread = main ? 0.06 : 0.62;
    const grade = main ? 1 : rng.range(0.26, 0.72);
    const axis = outward.clone().add(new Vector3(rng.range(-spread, spread), rng.range(-0.2, 0.2), rng.range(-spread, spread))).normalize();
    const shift = main ? 0 : size * 0.16;
    return {
      foot: foot.clone().add(new Vector3(rng.range(-shift, shift), 0, rng.range(-shift, shift))).addScaledVector(axis, -2.4),
      axis, length: size * grade + 2.4, radius: size * rng.range(0.085, 0.12) * (0.45 + 0.55 * grade), twist: rng() * 3,
    };
  });
}

/** 返回 { positions, normals, indices }，各面独立法线。 */
export function buildCrystals() {
  const rng = createRng(311);
  const positions = [];
  const normals = [];
  const indices = [];
  const facet = (...corners) => {
    const normal = corners[1].clone().sub(corners[0]).cross(corners[2].clone().sub(corners[0])).normalize();
    const base = positions.length / 3;
    for (const corner of corners) {
      positions.push(...corner);
      normals.push(...normal);
    }
    for (let i = 2; i < corners.length; i++) indices.push(base, base + i - 1, base + i);
  };
  for (const { foot, axis, length, radius, twist } of CLUSTERS.flatMap((cluster) => growCluster(cluster, rng))) {
    const u = new Vector3(0, 0, 1).cross(axis).normalize();
    const w = axis.clone().cross(u);
    const ring = (along, r, skew = 0) => Array.from({ length: SIDES }, (_, k) => {
      const a = twist + (k / SIDES) * Math.PI * 2;
      const uneven = 1 + 0.22 * Math.sin(k * 2.4 + twist * 5);
      return foot.clone().addScaledVector(axis, along + skew * Math.cos(a)).addScaledVector(u, Math.cos(a) * r * uneven).addScaledVector(w, Math.sin(a) * r * uneven);
    });
    const low = ring(0, radius * 1.08);
    const high = ring(length * 0.78, radius * 0.9, radius * 0.7);
    const apex = foot.clone().addScaledVector(axis, length).addScaledVector(u, radius * 0.25);
    for (let k = 0; k < SIDES; k++) {
      const next = (k + 1) % SIDES;
      facet(low[k], low[next], high[next], high[k]);
      facet(high[k], high[next], apex);
    }
  }
  return { positions, normals, indices };
}