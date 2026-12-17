import { MathUtils, Vector3 } from 'three';
import { damping } from './Pose.js';

const ZOOM = [0.45, 4.5];   // 机位远近可调的倍数范围
const CHORD = 20;           // 量取航向的最短弦长（米）
const FOV = 56;
const frame = { position: new Vector3(), forward: new Vector3(), pull: new Vector3() };
const trace = { position: new Vector3(), forward: new Vector3(), pull: new Vector3() };
const seat = new Vector3();
const gaze = new Vector3();
const UP = new Vector3(0, 1, 0);

/**
 * 随行：缀在 rider（见 world/Rider.js）身后、迎在其前，或立于其上；拖动可环顾，松手后渐渐回正。
 * 机位落在航迹上：back 为正时回到来路上 back 米处，为负时先行至去路上，转弯时也不致切入山体。
 */
export class EscortRig {
  constructor() {
    this.look = { yaw: 0, pitch: 0 };
    this.offset = new Vector3();
    this.idle = 0;
  }

  follow(rider) {
    this.rider = rider;
    this.back = rider.back;
    this.look = { yaw: rider.yaw, pitch: rider.pitch };
    this.fresh = true;
  }

  rotate(dx, dy) {
    this.look.yaw -= dx * 0.004;
    this.look.pitch = MathUtils.clamp(this.look.pitch + dy * 0.003, -0.5, 1);
    this.idle = 0;
  }

  zoom(factor) {
    const [near, far] = ZOOM.map((k) => k * this.rider.back).sort((a, b) => a - b);
    this.back = MathUtils.clamp(this.back * factor, near, far);
  }

  update(delta, pose, _keys, time) {
    const { rider, look, back } = this;
    rider.frame(time, frame);
    rider.frame(time - Math.sign(back) * Math.max(Math.abs(back), CHORD) / rider.speed, trace);
    const course = trace.position.sub(frame.position).negate().normalize();   // 自机位所在的航迹指向 rider
    this.idle += delta;
    if (this.idle > 2.5) {
      look.yaw += (rider.yaw - look.yaw) * damping(0.8, delta);
      look.pitch += (rider.pitch - look.pitch) * damping(0.8, delta);
    }
    gaze.copy(course).applyAxisAngle(UP, look.yaw);
    gaze.y = course.y * 0.6 - look.pitch;
    gaze.normalize();
    seat.copy(frame.position).addScaledVector(gaze, -Math.abs(back)).addScaledVector(UP, rider.above);

    const follow = this.fresh ? 1 : damping(5, delta);
    this.fresh = false;
    // 机位随目标匀速推进，只对相对偏移做平滑，避免高速时被甩远
    this.offset.lerp(seat.sub(frame.position), follow);
    pose.position.copy(frame.position).add(this.offset);
    pose.target.copy(frame.position).addScaledVector(gaze, rider.ahead).addScaledVector(UP, rider.above * 0.28);
    pose.roll += (MathUtils.clamp(-frame.pull.dot(seat.crossVectors(frame.forward, UP)) * 0.012, -0.35, 0.35) - pose.roll) * damping(2.5, delta);
    pose.fov += (FOV - pose.fov) * damping(2, delta);
  }
}