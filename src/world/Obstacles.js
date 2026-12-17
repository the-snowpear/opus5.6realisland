import { Vector3 } from 'three';

const SPAN = 4;              // 求梯度时的差分步长（米）
const SEA_CLEARANCE = 1.6;
const PASSES = 3;
const probe = new Vector3();
const normal = new Vector3();

/** 一座建筑：局部坐标下的一组包围盒 [x0, x1, y0, y1, z0, z1]，只绕竖直轴旋转。 */
class Solid {
  constructor([x, y, z, , qy, , qw, scale], boxes) {
    Object.assign(this, { x, y, z, scale });
    this.cos = 1 - 2 * qy * qy;
    this.sin = 2 * qy * qw;
    this.boxes = Float32Array.from(boxes.flat());
    this.reach = scale * Math.max(...boxes.map(([x0, x1, y0, y1, z0, z1]) => Math.hypot(Math.max(-x0, x1), Math.max(-y0, y1), Math.max(-z0, z1))));
  }

  /** 到建筑的有向距离；不比已知的 limit 更近时返回 limit。寻径时每次飞渡要查询数千次，故全用标量运算。 */
  distance(p, limit) {
    const dx = p.x - this.x;
    const dy = p.y - this.y;
    const dz = p.z - this.z;
    const range = Math.max(limit, 0) + this.reach;
    if (dx * dx + dy * dy + dz * dz > range * range) return limit;
    const { boxes, scale } = this;
    const x = (this.cos * dx - this.sin * dz) / scale;
    const y = dy / scale;
    const z = (this.sin * dx + this.cos * dz) / scale;
    let nearest = limit / scale;
    for (let i = 0; i < boxes.length; i += 6) {
      const a = Math.max(boxes[i] - x, x - boxes[i + 1]);
      const b = Math.max(boxes[i + 2] - y, y - boxes[i + 3]);
      const c = Math.max(boxes[i + 4] - z, z - boxes[i + 5]);
      const separation = Math.max(a, b, c);
      if (separation >= nearest) continue;
      const u = Math.max(a, 0);
      const v = Math.max(b, 0);
      const w = Math.max(c, 0);
      nearest = Math.min(nearest, separation < 0 ? separation : Math.sqrt(u * u + v * v + w * w));
    }
    return nearest * scale;
  }
}
/** 镜头避让：岩体距离场与建筑包围盒的联合查询。 */
export class Obstacles {
  constructor(volumes, { prefabs }) {
    this.volumes = volumes;
    this.solids = Object.values(prefabs).flatMap(({ solid, instances }) => (solid ? instances.map((instance) => new Solid(instance, solid)) : []));
  }

  distance(p) {
    let nearest = this.volumes.distance(p);
    for (const solid of this.solids) nearest = solid.distance(p, nearest);
    return nearest;
  }

  /** 把离障碍不足 clearance 米的点推到外面，并保持在海面之上；直接改写 p。 */
  resolve(p, clearance) {
    for (let pass = 0; pass < PASSES; pass++) {
      const gap = clearance - this.distance(p);
      if (gap <= 0) break;
      for (const axis of ['x', 'y', 'z']) {
        probe.copy(p)[axis] += SPAN;
        const ahead = this.distance(probe);
        probe[axis] -= SPAN * 2;
        normal[axis] = ahead - this.distance(probe);
      }
      if (normal.lengthSq() === 0) normal.set(0, 1, 0);
      p.addScaledVector(normal.normalize(), gap);
    }
    p.y = Math.max(p.y, SEA_CLEARANCE);
    return p;
  }
}
