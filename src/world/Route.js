import { Vector3 } from 'three';

const PROBE = 10;
const before = new Vector3();
const after = new Vector3();

/** 闭合航线：points 为等距点列，以沿程距离（米）取位。 */
export class Route {
  constructor(points) {
    this.count = points.length;
    this.points = Float32Array.from(points.flat());
    const [a, b] = points;
    this.step = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    this.length = this.step * this.count;
  }

  /** 沿程 distance 处的位置（Catmull-Rom 插值）。 */
  at(distance, out) {
    const { points, count } = this;
    const s = (((distance / this.step) % count) + count) % count;
    const i = Math.floor(s);
    const t = s - i;
    const w0 = t * (-0.5 + t * (1 - 0.5 * t));
    const w1 = 1 + t * t * (-2.5 + 1.5 * t);
    const w2 = t * (0.5 + t * (2 - 1.5 * t));
    const w3 = t * t * (-0.5 + 0.5 * t);
    const [a, b, c, d] = [(i + count - 1) % count, i % count, (i + 1) % count, (i + 2) % count].map((k) => k * 3);
    return out.set(
      points[a] * w0 + points[b] * w1 + points[c] * w2 + points[d] * w3,
      points[a + 1] * w0 + points[b + 1] * w1 + points[c + 1] * w2 + points[d + 1] * w3,
      points[a + 2] * w0 + points[b + 2] * w1 + points[c + 2] * w2 + points[d + 2] * w3,
    );
  }

  /** 位置、前进方向与向心加速度（以 speed 米每秒行进）。 */
  frame(distance, speed, { position, forward, pull }) {
    this.at(distance, position);
    this.at(distance - PROBE, before);
    this.at(distance + PROBE, after);
    forward.subVectors(after, before).normalize();
    pull.addVectors(before, after).addScaledVector(position, -2).multiplyScalar((speed / PROBE) ** 2);
  }
}
