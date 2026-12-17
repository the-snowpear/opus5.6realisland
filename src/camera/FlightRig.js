import { Box3, MathUtils, Vector3 } from 'three';
import { damping } from './Pose.js';

const SPEED = [8, 150];
const BOOST = 3;
const CLEARANCE = 3;
const REALM = new Box3(new Vector3(-3000, 2, -3000), new Vector3(3000, 1400, 3000));
const FOCUS = 45;     // 注视点距机位（米），近景阴影随之落在前方
const KEYS = {
  KeyW: [0, 0, 1], ArrowUp: [0, 0, 1], KeyS: [0, 0, -1], ArrowDown: [0, 0, -1],
  KeyA: [-1, 0, 0], ArrowLeft: [-1, 0, 0], KeyD: [1, 0, 0], ArrowRight: [1, 0, 0],
  KeyE: [0, 1, 0], Space: [0, 1, 0], KeyQ: [0, -1, 0], KeyC: [0, -1, 0],
};

const forward = new Vector3();
const right = new Vector3();
const thrust = new Vector3();

/** 御剑：自由飞行。拖动转向，键盘进退升降，滚轮调速，触岩则沿壁滑行。 */
export class FlightRig {
  constructor(obstacles) {
    this.obstacles = obstacles;
    this.position = new Vector3();
    this.velocity = new Vector3();
    this.cruise = 36;
  }

  adopt({ position, target }) {
    forward.subVectors(target, position).normalize();
    this.position.copy(position);
    this.velocity.set(0, 0, 0);
    this.yaw = this.goalYaw = Math.atan2(-forward.x, -forward.z);
    this.pitch = this.goalPitch = Math.asin(forward.y);
  }

  rotate(dx, dy) {
    this.goalYaw -= dx * 0.0032;
    this.goalPitch = MathUtils.clamp(this.goalPitch - dy * 0.0028, -1.45, 1.45);
  }

  zoom(factor) {
    this.cruise = MathUtils.clamp(this.cruise / factor, ...SPEED);
  }

  update(delta, pose, keys) {
    const turn = damping(9, delta);
    const yawStep = (this.goalYaw - this.yaw) * turn;
    this.yaw += yawStep;
    this.pitch += (this.goalPitch - this.pitch) * turn;
    forward.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    thrust.set(0, 0, 0);
    for (const [code, [x, y, z]] of Object.entries(KEYS)) {
      if (keys.has(code)) thrust.addScaledVector(right, x).addScaledVector(forward, z).y += y;
    }
    const boost = keys.has('ShiftLeft') || keys.has('ShiftRight') ? BOOST : 1;
    if (thrust.lengthSq() > 0) thrust.normalize().multiplyScalar(this.cruise * boost);
    this.velocity.lerp(thrust, damping(thrust.lengthSq() > 0 ? 2.2 : 1.6, delta));
    this.position.addScaledVector(this.velocity, delta);
    this.obstacles.resolve(REALM.clampPoint(this.position, this.position), CLEARANCE);

    const bank = MathUtils.clamp((yawStep / Math.max(delta, 1e-3)) * 0.16 - this.velocity.dot(right) * 0.0016, -0.4, 0.4);
    pose.position.copy(this.position);
    pose.target.copy(this.position).addScaledVector(forward, FOCUS);
    pose.roll += (bank - pose.roll) * damping(3, delta);
    pose.fov += (52 + Math.min(14, this.velocity.length() * 0.11) - pose.fov) * damping(2.5, delta);
  }
}
