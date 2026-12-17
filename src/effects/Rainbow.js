import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { RING_GAP, ringToWorld } from '../config/ring.js';
import fragmentShader from '../shaders/rainbow.frag.glsl?raw';
import vertexShader from '../shaders/rainbow.vert.glsl?raw';
import { TimedEffect } from './material.js';

const SEGMENTS = 96;
const OVERHANG = 0.08;   // 两端没入断岩的角度（弧度）
/** 主虹与副虹：相对缺口中线的半径偏移与半宽（米）。 */
const BOWS = [
  { offset: 0, half: 15 },
  { offset: 36, half: 11 },
];

/** 飞虹：晴昼时一道彩虹横跨天玦缺口，两端没入断岩，外侧另有一道淡淡的副虹。 */
export class Rainbow extends TimedEffect {
  constructor() {
    const [ax, ay, radius] = RING_GAP.arc;
    const [from, to] = RING_GAP.span;
    const point = new Vector3();
    const positions = [];
    const bows = [];
    const indices = [];
    BOWS.forEach(({ offset, half }, order) => {
      const base = positions.length / 3;
      for (let i = 0; i <= SEGMENTS; i++) {
        const along = i / SEGMENTS;
        const angle = from - OVERHANG + (to - from + OVERHANG * 2) * along;
        for (const side of [0, 1]) {
          const r = radius + offset + (side * 2 - 1) * half;
          positions.push(...ringToWorld(ax + Math.cos(angle) * r, ay + Math.sin(angle) * r, 0, point).toArray());
          bows.push(along, side, order);
        }
        if (i < SEGMENTS) {
          const k = base + i * 2;
          indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        }
      }
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('bow', new Float32BufferAttribute(bows, 3));
    geometry.setIndex(indices);
    super(geometry, { vertexShader, fragmentShader });
  }
}