import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Mesh, Vector3 } from 'three';
import fragmentShader from '../shaders/trail.frag.glsl?raw';
import vertexShader from '../shaders/trail.vert.glsl?raw';
import { createEffectMaterial } from './material.js';

const SEGMENTS = 72;
const LENGTH = 150;   // 流光长度（米）
const COLORS = { cyan: [0.25, 1, 0.82], gold: [1, 0.62, 0.2], violet: [0.5, 0.55, 1] };

/** 御剑者身后的流光：沿航线回溯取点，缀成始终朝向镜头的光带。 */
export class Trails {
  constructor(riders) {
    this.riders = riders;
    const vertices = this.riders.length * (SEGMENTS + 1) * 2;
    const geometry = new BufferGeometry();
    this.position = new BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(DynamicDrawUsage);
    this.tangent = new BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(DynamicDrawUsage);
    const along = new Float32Array(vertices * 2);
    const tint = new Float32Array(vertices * 3);
    const indices = [];
    this.riders.forEach(({ trail }, r) => {
      const color = new Color(...COLORS[trail]);
      for (let i = 0; i <= SEGMENTS; i++) {
        for (const side of [0, 1]) {
          const v = this.vertex(r, i) + side;
          along.set([i / SEGMENTS, side * 2 - 1], v * 2);
          color.toArray(tint, v * 3);
        }
        const v = this.vertex(r, i);
        if (i < SEGMENTS) indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
      }
    });
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('heading', this.tangent);
    geometry.setAttribute('along', new BufferAttribute(along, 2));
    geometry.setAttribute('tint', new BufferAttribute(tint, 3));
    geometry.setIndex(indices);
    this.mesh = new Mesh(geometry, createEffectMaterial({ vertexShader, fragmentShader }));
    this.mesh.frustumCulled = false;
  }

  vertex(rider, i) {
    return (rider * (SEGMENTS + 1) + i) * 2;
  }

  update(time) {
    const point = new Vector3();
    const ahead = new Vector3();
    this.riders.forEach(({ route, speed, offset }, r) => {
      const head = offset + time * speed;
      route.at(head + LENGTH / SEGMENTS, ahead);
      for (let i = 0; i <= SEGMENTS; i++) {
        route.at(head - (i / SEGMENTS) * LENGTH, point);
        ahead.sub(point);
        for (const side of [0, 1]) {
          const v = this.vertex(r, i) + side;
          point.toArray(this.position.array, v * 3);
          ahead.toArray(this.tangent.array, v * 3);
        }
        ahead.copy(point);
      }
    });
    this.position.needsUpdate = true;
    this.tangent.needsUpdate = true;
  }
}
