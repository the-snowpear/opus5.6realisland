import { InstancedMesh, Matrix4, Sphere } from 'three';
import { isVisible } from './culling.js';

const sphere = new Sphere();
const product = new Matrix4();

/** 实例网格不随场景图更新矩阵，也不做整体剔除。 */
function createBatch(geometry, material, capacity) {
  const mesh = new InstancedMesh(geometry, material, capacity);
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

/**
 * 成批静态实例：逐个按视锥剔除、按视距分级，每级合为一次绘制。
 * levels: [{ geometry, matrix }]，由精到粗，matrix 为网格自身的解量化变换；
 * transforms: Matrix4[]；reach: 各级切换距离，比级数多出的一项为隐去距离。
 */
export class InstancedLod {
  constructor({ levels, transforms, reach, material }) {
    this.levels = levels;
    this.reach = levels.map((_, i) => reach[i] ?? Infinity);
    this.count = transforms.length;
    this.matrices = levels.map(({ matrix }) => {
      const packed = new Float32Array(this.count * 16);
      transforms.forEach((t, i) => new Matrix4().multiplyMatrices(t, matrix).toArray(packed, i * 16));
      return packed;
    });
    this.bounds = this.measure();
    this.spheres = new Float32Array(this.count * 4);
    transforms.forEach((t, i) => this.locate(i, t));
    this.radius = this.spheres[3];
    this.batches = levels.map(({ geometry }) => createBatch(geometry, material, this.count));
    this.assignment = new Int8Array(this.count).fill(-2);
  }

  /** 构件自身坐标下的包围球。 */
  measure() {
    const { geometry, matrix } = this.levels[0];
    geometry.computeBoundingSphere();
    return geometry.boundingSphere.clone().applyMatrix4(matrix);
  }

  /** 记下实例的世界包围球 [x, y, z, r]。 */
  locate(index, transform) {
    const { center, radius } = sphere.copy(this.bounds).applyMatrix4(transform);
    this.spheres.set([center.x, center.y, center.z, radius], index * 4);
  }

  /** 固定级别、包含全部实例的批次，供阴影与倒影使用。 */
  createStatic(level, material) {
    const index = Math.min(level, this.levels.length - 1);
    const mesh = createBatch(this.levels[index].geometry, material, this.count);
    mesh.instanceMatrix.array.set(this.matrices[index]);
    return mesh;
  }

  /** 改写单个实例的变换，供运动构件逐帧调用。 */
  move(index, transform) {
    this.levels.forEach(({ matrix }, level) => product.multiplyMatrices(transform, matrix).toArray(this.matrices[level], index * 16));
    this.locate(index, transform);
    this.assignment[index] = -2;
  }

  update(eye, detail) {
    const { spheres, reach, assignment, batches, matrices } = this;
    let changed = false;
    for (let i = 0; i < this.count; i++) {
      const o = i * 4;
      const r = spheres[o + 3];
      let level = -1;
      if (isVisible(spheres[o], spheres[o + 1], spheres[o + 2], r)) {
        const distance = Math.max(0, Math.hypot(spheres[o] - eye.x, spheres[o + 1] - eye.y, spheres[o + 2] - eye.z) - r) / detail;
        level = reach.findIndex((limit) => distance < limit);
      }
      if (assignment[i] !== level) {
        assignment[i] = level;
        changed = true;
      }
    }
    if (!changed) return;
    const counts = batches.map(() => 0);
    for (let i = 0; i < this.count; i++) {
      const level = assignment[i];
      if (level < 0) continue;
      batches[level].instanceMatrix.array.set(matrices[level].subarray(i * 16, i * 16 + 16), counts[level]++ * 16);
    }
    batches.forEach((mesh, level) => {
      mesh.count = counts[level];
      mesh.visible = counts[level] > 0;
      mesh.instanceMatrix.needsUpdate = mesh.visible;
    });
  }
}
