/** 布局登记簿：汇集构件定义、实例、灯火、草木避让区，以及会动的一切。 */
import { Euler, Quaternion, Vector3 } from 'three';

const round = (v, digits = 3) => Number(v.toFixed(digits));

export class Registry {
  constructor() {
    this.prefabs = new Map();
    this.instances = new Map();
    this.lights = [];
    this.clearings = [];
    this.plantings = [];
    this.life = { routes: {}, movers: [], flocks: [], plumes: [], motes: [] };
  }

  /**
   * 登记一种构件。
   * params.title 为匾额或碑刻文字，烘焙时换成字形轮廓 params.glyphs；
   * reach: [LOD0, LOD1, 隐去] 的切换距离；light: 暖光 { y, reach, power }；clear: 草木避让半径。
   */
  define(name, kind, params = {}, { reach = [110, 420], light, clear = 0 } = {}) {
    this.prefabs.set(name, { kind, params, reach, light, clear });
    this.instances.set(name, []);
    return name;
  }

  place(name, position, { yaw = 0, pitch = 0, roll = 0, scale = 1, quaternion } = {}) {
    const { light, clear } = this.prefabs.get(name);
    const q = quaternion ?? new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, 'YXZ'));
    this.instances.get(name).push([...position.map((c) => round(c)), ...q.toArray().map((c) => round(c, 5)), round(scale)]);
    if (light) {
      const lift = new Vector3(0, light.y * scale, 0).applyQuaternion(q);
      this.lights.push({ position: [position[0] + lift.x, position[1] + lift.y, position[2] + lift.z], reach: light.reach * scale, power: light.power });
    }
    if (clear) this.clear(position, clear * scale);
    return this;
  }

  /** 以世界坐标折线建模的独有构件：坐标改写为相对原点后登记并就位。 */
  layOut(name, kind, { points, ...params }, options) {
    const origin = points[points.length >> 1].map((c) => round(c, 2));
    const local = points.map((p) => p.map((c, a) => round(c - origin[a])));
    this.define(name, kind, { ...params, points: local }, options);
    return this.place(name, origin);
  }

  /** 庭院中指定栽种的一株，species 与 variant 见 world/flora.mjs。 */
  plant(species, position, { variant = 0, scale = 1, yaw = 0 } = {}) {
    this.plantings.push({ name: `${species}-${variant}`, position: position.map((c) => round(c, 2)), scale: round(scale), yaw: round(yaw) });
    return this;
  }

  /** 登记草木避让的球形区域。 */
  clear([x, y, z], radius) {
    this.clearings.push([round(x, 1), round(y, 1), round(z, 1), round(radius, 1)]);
  }

  /** 会动的构件：motion 为运动方式，参数见 src/world/motions.js。 */
  animate(prefab, motion, params) {
    this.life.movers.push({ prefab, motion, ...params });
    return this;
  }
}

/** 场地局部坐标：u 向右、w 向前（正门方向），返回世界坐标与朝向。 */
export function anchor({ x, y, z, yaw }) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { yaw, at: (u, w, dy = 0) => [x + u * c + w * s, y + dy, z - u * s + w * c] };
}
