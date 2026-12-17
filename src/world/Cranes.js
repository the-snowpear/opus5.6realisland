import { InstancedBufferAttribute, InstancedMesh, Matrix4, Vector3 } from 'three';
import { alignToRoute } from './motions.js';

const SPACING = 4.6;    // 前后间距（米）
const SPREAD = 3.4;     // 左右间距
const place = new Matrix4();
const shift = new Vector3();

const hash = (i) => {
  const s = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

/** 鹤群：各队沿航线列成松散的人字阵，振翅在顶点着色器中完成。 */
export class Cranes {
  constructor(material, [{ geometry, matrix }], flocks, routes) {
    this.model = matrix;
    this.birds = flocks.flatMap(({ route, count, speed }) =>
      Array.from({ length: count }, (_, i) => {
        const rank = Math.ceil(i / 2);
        const seed = hash(i + count * 13 + speed * 7);
        return {
          route: routes[route], speed, seed, scale: 1.45 + seed * 0.4,
          lag: rank * SPACING + seed * 2.5,
          side: rank * SPREAD * (i % 2 ? 1 : -1) + (seed - 0.5) * 2,
          lift: (hash(i + 40) - 0.5) * 3,
        };
      }));
    this.mesh = new InstancedMesh(geometry, material, this.birds.length);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    geometry.setAttribute('wing', new InstancedBufferAttribute(Float32Array.from(this.birds.flatMap(({ seed, scale }) => [seed, scale])), 2));
  }

  update(time) {
    const { mesh, birds, model } = this;
    birds.forEach(({ route, speed, seed, scale, lag, side, lift }, i) => {
      const wander = Math.sin(time * 0.31 + seed * 20) * 1.6;
      alignToRoute(route, time * speed - lag + wander, speed, place);
      shift.set(side + wander, lift + Math.sin(time * 0.47 + seed * 9) * 0.9, 0);
      place.multiply(new Matrix4().makeTranslation(shift)).scale(shift.setScalar(scale)).multiply(model);
      mesh.setMatrixAt(i, place);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
}
