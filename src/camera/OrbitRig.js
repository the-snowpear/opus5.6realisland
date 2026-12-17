import { Box3, MathUtils, Vector3 } from 'three';
import { damping } from './Pose.js';

const DISTANCE = [2.2, 2600];
const ELEVATION = [-1.45, 1.5];
const REALM = new Box3(new Vector3(-900, 1, -900), new Vector3(900, 640, 1100));   // 注视点的活动范围
const APPROACH = 0.35;
const right = new Vector3();
const up = new Vector3();
const forward = new Vector3();
const eye = new Vector3();

const createState = () => ({ target: new Vector3(), azimuth: 0, elevation: 0, distance: 100 });

/** 环览：绕注视点旋转、平移、缩放，缩放以光标所指之处为中心。 */
export class OrbitRig {
  constructor() {
    this.goal = createState();
    this.current = createState();
    this.fov = 40;
  }

  adopt({ position, target, fov }) {
    const offset = position.clone().sub(target);
    const distance = Math.max(offset.length(), DISTANCE[0]);
    for (const state of [this.goal, this.current]) {
      state.target.copy(target);
      state.distance = distance;
      state.azimuth = Math.atan2(offset.x, offset.z);
      state.elevation = Math.asin(MathUtils.clamp(offset.y / distance, -1, 1));
    }
    this.fov = fov;
  }

  rotate(dx, dy) {
    const { goal } = this;
    goal.azimuth -= dx * 0.0042;
    goal.elevation = MathUtils.clamp(goal.elevation + dy * 0.0036, ...ELEVATION);
  }

  /** dx、dy 为屏幕像素，viewHeight 为画面高度。 */
  pan(dx, dy, viewHeight) {
    const { goal } = this;
    const scale = (2 * Math.tan(MathUtils.degToRad(this.fov) / 2) * goal.distance) / viewHeight;
    this.axes(goal);
    REALM.clampPoint(goal.target.addScaledVector(right, -dx * scale).addScaledVector(up, dy * scale), goal.target);
  }

  /** 以 anchor（世界坐标）为不动点缩放，并把注视点移到同样的深度；没有 anchor 时只改变距离。 */
  zoom(factor, anchor) {
    const { goal } = this;
    this.axes(goal);
    eye.copy(goal.target).addScaledVector(forward, -goal.distance);
    const pivot = anchor && REALM.containsPoint(anchor) ? anchor : goal.target;
    const depth = Math.max(DISTANCE[0], right.subVectors(pivot, eye).dot(forward));
    goal.distance = MathUtils.clamp(depth * factor, ...DISTANCE);
    eye.lerp(pivot, 1 - goal.distance / depth);
    REALM.clampPoint(goal.target.copy(eye).addScaledVector(forward, goal.distance), goal.target);
  }

  /** 趋近指定之处，使其居于画面中央。 */
  approach(anchor) {
    const { goal } = this;
    this.axes(goal);
    eye.copy(goal.target).addScaledVector(forward, -goal.distance);
    goal.distance = Math.max(DISTANCE[0] * 4, eye.distanceTo(anchor) * APPROACH);
    goal.target.copy(anchor);
  }

  axes({ azimuth, elevation }) {
    forward.set(-Math.sin(azimuth) * Math.cos(elevation), -Math.sin(elevation), -Math.cos(azimuth) * Math.cos(elevation));
    right.set(Math.cos(azimuth), 0, -Math.sin(azimuth));
    up.crossVectors(right, forward);
  }

  update(delta, pose) {
    const { goal, current } = this;
    const k = damping(7.5, delta);
    current.target.lerp(goal.target, k);
    for (const key of ['azimuth', 'elevation', 'distance']) current[key] += (goal[key] - current[key]) * k;
    this.axes(current);
    pose.target.copy(current.target);
    pose.position.copy(current.target).addScaledVector(forward, -current.distance);
    pose.fov = this.fov;
    pose.roll *= 1 - k;
  }
}
