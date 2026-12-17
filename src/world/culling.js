import { Frustum, Matrix4 } from 'three';

const frustum = new Frustum();
const viewProjection = new Matrix4();
const previous = new Matrix4();
const planes = new Float32Array(24);

/** 每帧开始时更新一次全场景共用的视锥，返回镜头较上一帧是否有变。 */
export function setCullingCamera(camera) {
  viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  if (viewProjection.equals(previous)) return false;
  previous.copy(viewProjection);
  frustum.setFromProjectionMatrix(viewProjection);
  frustum.planes.forEach(({ normal, constant }, i) => planes.set([normal.x, normal.y, normal.z, constant], i * 4));
  return true;
}

/** 球体是否触及视锥。 */
export function isVisible(x, y, z, r) {
  for (let i = 0; i < 24; i += 4) {
    if (planes[i] * x + planes[i + 1] * y + planes[i + 2] * z + planes[i + 3] < -r) return false;
  }
  return true;
}