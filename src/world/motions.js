import { Euler, Matrix4, Quaternion, Vector3 } from 'three';

const UP = new Vector3(0, 1, 0);
const GRAVITY = 9.8;

const frame = { position: new Vector3(), forward: new Vector3(), pull: new Vector3() };
const [side, lift] = [new Vector3(), new Vector3()];

/** 沿航线飞行的姿态：+z 朝前，按向心加速度协调侧倾。 */
export function alignToRoute(route, distance, speed, out) {
  route.frame(distance, speed, frame);
  lift.copy(UP).multiplyScalar(GRAVITY).add(frame.pull);
  side.crossVectors(lift, frame.forward).normalize();
  lift.crossVectors(frame.forward, side);
  return out.makeBasis(side, lift, frame.forward).setPosition(frame.position);
}

/**
 * 活动构件的运动方式：以布局参数创建，返回 (time, out) => 世界变换。
 */
export const MOTIONS = {
  /** 原地自转：先倾斜 tilt，再绕竖直轴匀速旋转。 */
  spin({ position, tilt = 0, yaw = 0, speed }) {
    const tilted = new Matrix4().makeRotationX(tilt);
    return (time, out) => out.makeRotationY(yaw + speed * time).multiply(tilted).setPosition(...position);
  },

  /** 随波（或随风）起伏：heave 升沉幅度，rock 摇摆弧度，period 周期（秒）。 */
  moor({ position: [x, y, z], yaw, heave, rock, period, scale = 1 }) {
    const phase = x * 0.31 + z * 0.17;
    const euler = new Euler();
    const turn = new Quaternion();
    const place = new Vector3();
    const size = new Vector3(scale, scale, scale);
    return (time, out) => {
      const t = (time / period) * Math.PI * 2 + phase;
      euler.set(Math.sin(t * 0.83 + 1) * rock * 0.6, yaw + Math.sin(t * 0.21) * rock, Math.sin(t) * rock, 'YXZ');
      return out.compose(place.set(x, y + Math.sin(t * 0.9 + 2) * heave, z), turn.setFromEuler(euler), size);
    };
  },

  /** 沿航线巡行。 */
  voyage({ route, speed, offset = 0, scale = 1 }, routes) {
    const size = new Vector3(scale, scale, scale);
    return (time, out) => alignToRoute(routes[route], offset + time * speed, speed, out).scale(size);
  },
};
