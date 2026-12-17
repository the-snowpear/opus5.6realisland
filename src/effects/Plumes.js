import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry } from 'three';
import fragmentShader from '../shaders/plume.frag.glsl?raw';
import vertexShader from '../shaders/plume.vert.glsl?raw';
import { createEffectMaterial } from './material.js';

/** 烟火种类：opacity 浓度，heat 自发光比例，rise 上升速率（每秒行过的自身高度）。 */
const STYLES = {
  incense: { opacity: 0.34, heat: 0, rise: 0.11 },
  hearth: { opacity: 0.36, heat: 0, rise: 0.07 },
  ember: { opacity: 0.32, heat: 0.35, rise: 0.09 },
  flame: { opacity: 0, heat: 1, rise: 0.9 },
};

/** 香烟、丹气、炉火与炊烟：绕竖直轴朝向镜头的烟柱，形态由滚动噪声塑造。 */
export class Plumes {
  constructor(plumes) {
    const shape = new PlaneGeometry(2, 1, 1, 14).translate(0, 0.5, 0);
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', shape.getAttribute('position'));
    geometry.setIndex(shape.getIndex());
    const attribute = (size, fn) => new InstancedBufferAttribute(Float32Array.from(plumes.flatMap(fn)), size);
    geometry.setAttribute('root', attribute(3, ({ position }) => position));
    geometry.setAttribute('extent', attribute(2, ({ size }) => size));
    geometry.setAttribute('style', attribute(4, ({ kind, strength }, i) => {
      const { opacity, heat, rise } = STYLES[kind];
      return [opacity * strength, heat, rise, i * 3.71];
    }));
    this.mesh = new Mesh(geometry, createEffectMaterial({ vertexShader, fragmentShader }));
    this.mesh.frustumCulled = false;
  }
}
