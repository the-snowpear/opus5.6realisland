import { Vector3 } from 'three';

/** 镜头姿态：位置、注视点、视角（度）与侧倾（弧度）。 */
export class Pose {
  constructor({ position = [0, 0, 1], target = [0, 0, 0], fov = 40 } = {}) {
    this.position = new Vector3(...position);
    this.target = new Vector3(...target);
    this.fov = fov;
    this.roll = 0;
  }

  copy({ position, target, fov, roll }) {
    this.position.copy(position);
    this.target.copy(target);
    this.fov = fov;
    this.roll = roll;
    return this;
  }

  clone() {
    return new Pose().copy(this);
  }

  apply(camera) {
    camera.position.copy(this.position);
    camera.lookAt(this.target);
    camera.rotateZ(this.roll);
    camera.fov = this.fov;
  }
}

/** 与帧率无关的指数趋近系数。 */
export const damping = (rate, delta) => 1 - Math.exp(-rate * delta);
