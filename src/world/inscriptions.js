import { LinearMipmapLinearFilter, Matrix4, NoColorSpace, Vector2, Vector3 } from 'three';
import { INSCRIPTIONS, INSCRIPTION_GRID } from '../config/inscriptions.js';

/** 世界坐标 → 题字平面：x 以字宽为单位居中，y 自首字顶端向下计字，z 为 ±1 内的进深。 */
function projection({ text, center, yaw, size, depth }) {
  const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).divideScalar(size);
  const down = new Vector3(0, -1 / size, 0);
  const outward = new Vector3(Math.sin(yaw), 0, Math.cos(yaw)).divideScalar(depth);
  const origin = new Vector3(...center);
  return new Matrix4().set(
    ...right.toArray(), -right.dot(origin),
    ...down.toArray(), [...text].length / 2 - down.dot(origin),
    ...outward.toArray(), -outward.dot(origin),
    0, 0, 0, 1,
  );
}

export const INSCRIPTION_DEFINES = {
  INSCRIPTION_COUNT: INSCRIPTIONS.length,
  INSCRIPTION_GRID: `vec2(${INSCRIPTION_GRID.map((n) => n.toFixed(1)).join(', ')})`,
};

/** 山体着色器所需的石刻 uniform：投影矩阵、各题字在图集中的 [起始字格, 字数] 与字形图集。 */
export async function loadInscriptions(textures) {
  const map = await textures.load('inscriptions.webp', (texture) => {
    texture.flipY = false;
    texture.colorSpace = NoColorSpace;
    texture.minFilter = LinearMipmapLinearFilter;
  });
  let first = 0;
  const spans = INSCRIPTIONS.map(({ text }) => {
    const { length } = [...text];
    first += length;
    return new Vector2(first - length, length);
  });
  return {
    uInscriptions: { value: INSCRIPTIONS.map(projection) },
    uInscriptionSpans: { value: spans },
    uInscriptionMap: { value: map },
  };
}