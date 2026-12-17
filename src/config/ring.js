import { Vector3 } from 'three';
import { RING } from '../../tools/world/layout.mjs';

/**
 * 天玦的缺口：frame 为环心与朝向，arc 为缺口中线所在圆（环面坐标中的圆心、半径）与环带半宽，span 为两端的角度。
 * 晨昏时有云弥合缺口，晴昼时则是一道飞虹。
 */
export const RING_GAP = {
  frame: [...RING.center, RING.yaw],
  arc: [RING.innerOffset[0] / 2, RING.innerOffset[1] / 2, (RING.outer + RING.inner) / 2, (RING.outer - RING.inner) / 2],
  span: RING.gap,
};

/** 环面坐标 (u 横向, v 纵向, w 法向) → 世界坐标。 */
export function ringToWorld(u, v, w, out) {
  const [cx, cy, cz, yaw] = RING_GAP.frame;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return out.set(cx + u * c + w * s, cy + v, cz - u * s + w * c);
}

/** 环心：内圆的圆心与环面的法向（朝南），天灯由此穿环。 */
export const RING_HOLE = {
  center: ringToWorld(...RING.innerOffset, 0, new Vector3()),
  normal: ringToWorld(0, 0, 1, new Vector3()).sub(ringToWorld(0, 0, 0, new Vector3())),
};