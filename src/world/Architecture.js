import { DoubleSide, Group, Matrix4, Quaternion, Vector3 } from 'three';
import { ARCHITECTURE_LAYERS, LAYER_NAMES } from '../config/architecture-layers.js';
import { createDepthMaterial, createMirrorMaterial, createSurfaceMaterial } from '../render/materials.js';
import depthFragment from '../shaders/architecture-depth.frag.glsl?raw';
import fragmentShader from '../shaders/architecture.frag.glsl?raw';
import vertexShader from '../shaders/architecture.vert.glsl?raw';
import { InstancedLod } from './InstancedLod.js';

const SHADOW_LEVEL = 1;
const MIRROR_LEVEL = 2;
const MIRROR_RADIUS = 6;  // 倒影中略去半径小于此值（米）的零碎构件

/** 图层下标与金属度以宏的形式交给着色器。 */
const LAYER_DEFINES = {
  LAYER_COUNT: LAYER_NAMES.length,
  LAYER_METALNESS: `float[](${LAYER_NAMES.map((n) => (ARCHITECTURE_LAYERS[n].metal ?? 0).toFixed(2)).join(', ')})`,
  ...Object.fromEntries(LAYER_NAMES.map((name, i) => [`LAYER_${name.toUpperCase()}`, i])),
};

/** 宗门建筑：构件库 × 布局实例；活动构件另行申请批次，由 Life 逐帧驱动。 */
export class Architecture {
  constructor(gltf, { prefabs }, maps) {
    this.group = new Group();
    this.shadowGroups = { shared: new Group() };
    this.mirrorGroup = new Group();
    this.batches = [];
    this.prefabs = prefabs;
    const uniforms = { uAlbedoMaps: { value: maps.albedo }, uNormalMaps: { value: maps.normal } };
    this.createVariant = (defines) => createSurfaceMaterial({ vertexShader, fragmentShader, uniforms, defines: { ...LAYER_DEFINES, ...defines }, side: DoubleSide });
    this.material = this.createVariant();
    this.movingMaterial = this.createVariant({ MOVING: 1 });
    this.mirrorMaterial = createMirrorMaterial(this.material);
    this.depthMaterial = createDepthMaterial({ vertexShader, fragmentShader: depthFragment, uniforms, defines: { ...LAYER_DEFINES, DEPTH_PASS: 1 } });

    this.library = this.indexLevels(gltf);
    for (const [name, { reach, instances }] of Object.entries(prefabs)) {
      const transforms = instances.map(([x, y, z, qx, qy, qz, qw, s]) =>
        new Matrix4().compose(new Vector3(x, y, z), new Quaternion(qx, qy, qz, qw), new Vector3(s, s, s)));
      if (transforms.length) this.addBatch(this.library.get(name), transforms, reach);
    }
  }

  /** 构件名 → [{ geometry, matrix }]，按细节级别排列。 */
  indexLevels(gltf) {
    const library = new Map();
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((node) => {
      if (!node.isMesh) return;
      const [, name, level] = node.userData.name.match(/^(.+)_lod(\d)$/);
      if (!library.has(name)) library.set(name, []);
      library.get(name)[level] = { geometry: node.geometry, matrix: node.matrixWorld.clone() };
    });
    return library;
  }

  addBatch(levels, transforms, reach) {
    const batch = new InstancedLod({ levels, transforms, reach, material: this.material });
    this.batches.push(batch);
    this.group.add(...batch.batches);
    this.shadowGroups.shared.add(batch.createStatic(SHADOW_LEVEL, this.depthMaterial));
    if (batch.radius > MIRROR_RADIUS) this.mirrorGroup.add(batch.createStatic(MIRROR_LEVEL, this.mirrorMaterial));
    return batch;
  }

  /** 申请一批活动构件，返回可逐帧改写变换的批次。 */
  createMovers(name, count) {
    const transforms = Array.from({ length: count }, () => new Matrix4());
    const batch = new InstancedLod({ levels: this.library.get(name), transforms, reach: this.prefabs[name].reach, material: this.movingMaterial });
    this.group.add(...batch.batches);
    return batch;
  }

  update(eye, detail) {
    for (const batch of this.batches) batch.update(eye, detail);
  }
}