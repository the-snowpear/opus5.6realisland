import { BufferAttribute, BufferGeometry, Points, Vector2 } from 'three';
import fragmentShader from '../shaders/mote.frag.glsl?raw';
import vertexShader from '../shaders/mote.vert.glsl?raw';
import { createEffectMaterial } from './material.js';

/** 灵光的色相；firefly 仅在昏夜出没。 */
const KINDS = {
  jade: { color: [0.2, 1, 0.74], nocturnal: 0 },
  sword: { color: [0.45, 0.8, 1], nocturnal: 0 },
  ember: { color: [1, 0.42, 0.1], nocturnal: 0 },
  firefly: { color: [0.8, 1, 0.28], nocturnal: 1 },
};

/** 游移的灵光：玉髓碎屑、剑气、丹火余烬与萤火。 */
export class Motes {
  constructor(emitters) {
    const position = [];
    const traits = [];
    const tint = [];
    for (const { kind, center, spread, count, size = 1 } of emitters) {
      const { color, nocturnal } = KINDS[kind];
      for (let i = 0; i < count; i++) {
        // 球内近似高斯分布，中心密、外缘疏
        const r = Math.random() ** 0.8;
        const u = Math.random() * 2 - 1;
        const a = Math.random() * Math.PI * 2;
        const s = Math.sqrt(1 - u * u);
        position.push(center[0] + Math.cos(a) * s * r * spread[0], center[1] + u * r * spread[1], center[2] + Math.sin(a) * s * r * spread[2]);
        traits.push(Math.random(), nocturnal, size * (0.6 + Math.random() * 0.8));
        tint.push(...color);
      }
    }
    const geometry = new BufferGeometry();
    const attribute = (list) => new BufferAttribute(Float32Array.from(list), 3);
    geometry.setAttribute('position', attribute(position));
    geometry.setAttribute('traits', attribute(traits));
    geometry.setAttribute('tint', attribute(tint));
    this.resolution = { value: new Vector2() };
    this.mesh = new Points(geometry, createEffectMaterial({ vertexShader, fragmentShader, uniforms: { uResolution: this.resolution } }));
    this.mesh.frustumCulled = false;
  }
}
