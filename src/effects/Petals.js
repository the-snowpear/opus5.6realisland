import { DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, Vector3, Vector4 } from 'three';
import { createSurfaceMaterial } from '../render/materials.js';
import fragmentShader from '../shaders/petal.frag.glsl?raw';
import vertexShader from '../shaders/petal.vert.glsl?raw';

const TREES = 24;           // 同时落花的树
const PER_TREE = 44;
const REACH = 170;          // 超出此距离的树不再落花（米）
const REFRESH = 12;         // 镜头移动多远后重选
const COLORS = { blossom: [0.86, 0.5, 0.56], maple: [0.62, 0.1, 0.02], ginkgo: [0.78, 0.5, 0.05] };

/** 落英：镜头附近的桃花、红枫与银杏树下，花叶打着旋缓缓飘落。 */
export class Petals {
  constructor({ variants }, placements) {
    this.trees = Object.entries(variants).flatMap(([name, { clusters }]) => {
      const color = COLORS[name.split('-')[0]];
      if (!color) return [];
      return clusters.flatMap(([offset, count]) =>
        Array.from({ length: count }, (_, i) => {
          const o = (offset + i) * 8;
          return { position: new Vector3(placements[o], placements[o + 1], placements[o + 2]), scale: placements[o + 7], color };
        }));
    });
    this.uTrees = { value: Array.from({ length: TREES }, () => new Vector4(0, -1e4, 0, 0)) };
    this.uTints = { value: Array.from({ length: TREES }, () => new Vector3()) };
    const petal = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    for (const name of ['position', 'uv']) geometry.setAttribute(name, petal.getAttribute(name));
    geometry.setIndex(petal.getIndex());
    const seeds = Float32Array.from({ length: TREES * PER_TREE * 4 }, (_, i) => (i % 4 ? Math.random() : Math.floor(i / 4) % TREES));
    geometry.setAttribute('seed', new InstancedBufferAttribute(seeds, 4));
    this.mesh = new Mesh(geometry, createSurfaceMaterial({
      vertexShader, fragmentShader, uniforms: { uTrees: this.uTrees, uTints: this.uTints }, defines: { TREE_COUNT: TREES }, side: DoubleSide,
    }));
    this.mesh.frustumCulled = false;
    this.origin = new Vector3(Infinity, 0, 0);
  }

  update(eye) {
    if (this.origin.distanceTo(eye) < REFRESH) return;
    this.origin.copy(eye);
    const near = this.trees
      .map((tree) => ({ tree, distance: tree.position.distanceTo(eye) }))
      .filter(({ distance }) => distance < REACH)
      .sort((a, b) => a.distance - b.distance);
    this.mesh.visible = near.length > 0;
    for (let i = 0; i < TREES; i++) {
      const { tree } = near[i % near.length] ?? {};
      if (!tree) return;
      this.uTrees.value[i].set(...tree.position, tree.scale);
      this.uTints.value[i].fromArray(tree.color);
    }
  }
}
