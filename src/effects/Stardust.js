import { BufferAttribute, BufferGeometry, Points, Vector3 } from 'three';
import { SPINE, VOYAGE } from '../config/kun.js';
import fragmentShader from '../shaders/stardust.frag.glsl?raw';
import vertexShader from '../shaders/stardust.vert.glsl?raw';
import { createEffectMaterial } from './material.js';

const DENSITY = 5;                          // 沿程每米的星屑数
const SPAN = [88, 20];                      // 散布的半宽与半高（米）
const LIFE = 34;                            // 明灭一世（秒）
const frame = { position: new Vector3(), forward: new Vector3(), pull: new Vector3() };
const UP = new Vector3(0, 1, 0);

/** 鲲身洒落的星屑：静置于航线两侧，鲲身过处次第亮起，随后飘散沉落。 */
export class Stardust {
  constructor(route) {
    const count = Math.round(route.length * DENSITY);
    const position = new Float32Array(count * 3);
    const traits = new Float32Array(count * 3);
    const side = new Vector3();
    for (let i = 0; i < count; i++) {
      const station = (i / count) * route.length;
      route.frame(station, VOYAGE.speed, frame);
      side.crossVectors(UP, frame.forward).normalize();
      const across = Math.random() * 2 - 1;
      frame.position.addScaledVector(side, across * Math.abs(across) ** 0.4 * SPAN[0]);
      frame.position.y += (Math.random() * 2 - 1) * SPAN[1] * (1 - 0.6 * Math.abs(across));
      frame.position.toArray(position, i * 3);
      traits.set([station, Math.random(), 0.5 + Math.random() ** 3 * 1.6], i * 3);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position, 3));
    geometry.setAttribute('traits', new BufferAttribute(traits, 3));
    this.head = { value: 0 };
    this.length = route.length;
    this.mesh = new Points(geometry, createEffectMaterial({
      vertexShader, fragmentShader, uniforms: { uHead: this.head },
      defines: { CIRCUIT: route.length.toFixed(2), SPEED: VOYAGE.speed.toFixed(2), LIFE: LIFE.toFixed(1) },
    }));
    this.mesh.frustumCulled = false;
  }

  /** distance 为鲲身中段的沿程位置；星屑自翼后洒出。 */
  update(distance) {
    const shed = distance - SPINE.scale * 10;
    this.head.value = ((shed % this.length) + this.length) % this.length;
  }
}