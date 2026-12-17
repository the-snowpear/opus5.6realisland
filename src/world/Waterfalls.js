import { Group, Mesh } from 'three';
import { createEffectMaterial } from '../effects/material.js';
import { globals } from '../render/globals.js';
import { shadingDefines } from '../render/materials.js';
import fragmentShader from '../shaders/waterfall.frag.glsl?raw';
import vertexShader from '../shaders/waterfall.vert.glsl?raw';

/** 水帘材质；skyUniforms 供远处的大气透视取色。 */
export const createWaterMaterial = (skyUniforms, defines = {}) =>
  createEffectMaterial({ vertexShader, fragmentShader, uniforms: skyUniforms, defines: { ...shadingDefines, BLOCKER_TAPS: 3, SHADOW_TAPS: 4, ...defines } });

/** 瀑布水帘；落点水雾登记到全局 uSprays，由体积云雾与海面浪沫共同表现。 */
export class Waterfalls {
  constructor(gltf, sprays, skyUniforms) {
    this.group = new Group();
    const material = createWaterMaterial(skyUniforms);
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((node) => {
      if (!node.isMesh) return;
      const mesh = new Mesh(node.geometry, material);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(node.matrixWorld);
      mesh.renderOrder = -1;   // 先于流光、烟气
      this.group.add(mesh);
    });
    const slots = globals.uSprays.value;
    const largest = [...sprays].sort((a, b) => b.radius - a.radius).slice(0, slots.length);
    largest.forEach(({ position, radius }, i) => slots[i].set(...position, radius));
  }

  /** 到最近瀑布落点的距离，供水声随远近消长。 */
  distanceTo({ x, y, z }) {
    return Math.min(...globals.uSprays.value.map((s) => Math.hypot(s.x - x, s.y - y, s.z - z)));
  }
}
