import { CatmullRomCurve3, MathUtils, Vector3 } from 'three';

const SAMPLES = 40;
const PASSES = 16;
const MARGIN = 14;

/** 两点间绕开岩体的飞行曲线：先取一条上拱的弧线，再反复推离岩壁并抹平。 */
function chart(obstacles, from, to) {
  const span = from.distanceTo(to);
  const lift = Math.min(110, span * 0.16);
  const points = Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const t = i / SAMPLES;
    const p = from.clone().lerp(to, t);
    p.y += lift * 4 * t * (1 - t);
    return p;
  });
  for (let pass = 0; pass < PASSES; pass++) {
    for (let i = 1; i < SAMPLES; i++) {
      // 越近端点，所需净空越小，以便自狭处起落
      const margin = MARGIN * Math.min(1, Math.min(i, SAMPLES - i) / 8);
      obstacles.resolve(points[i], margin);
    }
    const previous = points.map((p) => p.clone());
    for (let i = 1; i < SAMPLES; i++) points[i].multiplyScalar(0.5).addScaledVector(previous[i - 1], 0.25).addScaledVector(previous[i + 1], 0.25);
  }
  return new CatmullRomCurve3(points);
}

const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);

/** 飞渡：自当前姿态沿绕行曲线抵达目标姿态。 */
export class Journey {
  constructor(obstacles, from, to, { duration } = {}) {
    this.from = from.clone();
    this.to = to;
    this.curve = chart(obstacles, this.from.position, to.position);
    this.duration = duration ?? MathUtils.clamp(1.8 + this.curve.getLength() / 170, 2.4, 7.5);
    this.elapsed = 0;
    this.gaze = new Vector3();
  }

  get finished() {
    return this.elapsed >= this.duration;
  }

  update(delta, pose) {
    this.elapsed = Math.min(this.duration, this.elapsed + delta);
    const t = this.elapsed / this.duration;
    const s = ease(t);
    this.curve.getPointAt(s, pose.position);
    // 视线先行：未到而先见
    pose.target.lerpVectors(this.from.target, this.to.target, MathUtils.smootherstep(t, 0.05, 0.8));
    pose.fov = MathUtils.lerp(this.from.fov, this.to.fov, s);
    pose.roll = this.from.roll * (1 - s);
  }
}
