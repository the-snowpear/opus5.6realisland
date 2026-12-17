/**
 * 网格构建器：在变换栈中累积图元，建筑与草木共用一套顶点格式：
 * 位置 / 法线 / uv（以纹理幅数计）/ 着色 tint + 开阔度 / 部件信息（图层、发光、风摆、翼展位置）。
 */
import { Matrix4, ShapeUtils, Vector2, Vector3 } from 'three';
import { ARCHITECTURE_LAYERS } from '../../src/config/architecture-layers.js';

const encode = (c) => Math.round(255 * Math.pow(Math.min(1, Math.max(0, c)), 1 / 2.2));
const UP = new Vector3(0, 1, 0);

export class MeshBuilder {
  /** layers 为图层表：名称 → { size }，次序即图层下标。 */
  constructor(layers = ARCHITECTURE_LAYERS) {
    this.layers = layers;
    this.layerNames = Object.keys(layers);
    this.positions = [];
    this.normals = [];
    this.uvs = [];
    this.colors = [];
    this.parts = [];
    this.indices = [];
    this.stack = [new Matrix4()];
    this.use(this.layerNames[0]);
    this.scratch = new Vector3();
  }

  get matrix() {
    return this.stack.at(-1);
  }
  get count() {
    return this.positions.length / 3;
  }

  /** 以给定局部变换执行 fn。 */
  within(local, fn) {
    this.stack.push(this.matrix.clone().multiply(local));
    fn(this);
    this.stack.pop();
    return this;
  }
  at(x, y, z, fn, yaw = 0, scale = 1) {
    return this.within(new Matrix4().makeRotationY(yaw).scale(new Vector3(scale, scale, scale)).setPosition(x, y, z), fn);
  }
  /** 绕局部坐标轴（'X' | 'Y' | 'Z'）旋转后执行 fn。 */
  turned(axis, angle, fn) {
    return this.within(new Matrix4()[`makeRotation${axis}`](angle), fn);
  }
  /** 进入以 along 为 x、outward 为 z 的立面坐标系。 */
  facing({ origin, along, outward }, y, fn) {
    const basis = new Matrix4().makeBasis(new Vector3(along[0], 0, along[1]), UP, new Vector3(outward[0], 0, outward[1]));
    return this.within(basis.setPosition(origin[0], y, origin[1]), fn);
  }

  /** 切换材质；tint 为线性反照率乘数，glow 自发光、sway 风摆、open 开阔度均为 0..1。 */
  use(layer, tint = [1, 1, 1], { glow = 0, sway = 0, open = 1 } = {}) {
    this.material = { layer: this.layerNames.indexOf(layer), size: this.layers[layer].size, tint, glow, sway, open };
    return this;
  }

  /** span 为翅膀上的顶点到肩的距离占翼展的比例，供振翅使用。 */
  vertex(p, n, uv, { sway = this.material.sway, open = this.material.open, span = 0 } = {}) {
    const { layer, tint, glow } = this.material;
    const v = this.scratch.set(p[0], p[1], p[2]).applyMatrix4(this.matrix);
    this.positions.push(v.x, v.y, v.z);
    v.set(n[0], n[1], n[2]).transformDirection(this.matrix);
    this.normals.push(v.x, v.y, v.z);
    this.uvs.push(uv[0], uv[1]);
    this.colors.push(encode(tint[0]), encode(tint[1]), encode(tint[2]), Math.round(open * 255));
    this.parts.push(layer, Math.round(glow * 255), Math.round(sway * 255), Math.round(span * 255));
    return this.count - 1;
  }

  triangle(a, b, c) {
    this.indices.push(a, b, c);
  }

  /** 平面四边形，逆时针为正面。uv 缺省按实际尺寸铺贴，也可传 [u0, v0, u1, v1]。 */
  quad(a, b, c, d, uv) {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const ad = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    if (Math.hypot(...n) < 1e-9) n = [ac[1] * ad[2] - ac[2] * ad[1], ac[2] * ad[0] - ac[0] * ad[2], ac[0] * ad[1] - ac[1] * ad[0]];
    const l = Math.hypot(...n) || 1;
    n = [n[0] / l, n[1] / l, n[2] / l];
    const [u0, v0, u1, v1] = uv ?? this.tiling(a, Math.hypot(...ab), Math.hypot(...ad));
    const i = this.vertex(a, n, [u0, v0]);
    this.vertex(b, n, [u1, v0]);
    this.vertex(c, n, [u1, v1]);
    this.vertex(d, n, [u0, v1]);
    this.triangle(i, i + 1, i + 2);
    this.triangle(i, i + 2, i + 3);
  }

  /** 以角点位置散列出贴图偏移，避免相邻构件纹理雷同。 */
  tiling(p, w, h) {
    const [sw, sh] = this.material.size;
    const s = Math.sin(p[0] * 12.9898 + p[1] * 78.233 + p[2] * 37.719) * 43758.5453;
    const u = s - Math.floor(s);
    const v = (u * 57.31) % 1;
    return [u, v, u + w / sw, v + h / sh];
  }

  /** 长方体：底面中心在原点。faces 可指定要生成的面（默认全部，字母 f b l r t d）。 */
  box(w, h, d, { faces = 'fblrt', uv } = {}) {
    const x = w / 2;
    const z = d / 2;
    const list = {
      f: [[-x, 0, z], [x, 0, z], [x, h, z], [-x, h, z]],
      b: [[x, 0, -z], [-x, 0, -z], [-x, h, -z], [x, h, -z]],
      l: [[-x, 0, -z], [-x, 0, z], [-x, h, z], [-x, h, -z]],
      r: [[x, 0, z], [x, 0, -z], [x, h, -z], [x, h, z]],
      t: [[-x, h, z], [x, h, z], [x, h, -z], [-x, h, -z]],
      d: [[-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z]],
    };
    for (const f of faces) this.quad(...list[f], uv);
    return this;
  }
  boxAt(x, y, z, w, h, d, options) {
    return this.at(x, y, z, () => this.box(w, h, d, options));
  }

  /** 参数曲面：fn(i, j) 返回位置，uv(i, j) 返回贴图坐标，traits(i, j) 返回逐顶点的 sway 等；法线由面积加权求得。 */
  surface(nu, nv, fn, uv, { flip = false, closed = false, traits } = {}) {
    const points = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) points.push(fn(i, j));
    const at = (i, j) => j * (nu + 1) + i;
    const normals = points.map(() => [0, 0, 0]);
    const faces = [];
    const add = (a, b, c) => {
      const [p, q, r] = flip ? [points[a], points[c], points[b]] : [points[a], points[b], points[c]];
      const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2];
      const vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2];
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      if (Math.hypot(...n) < 1e-9) return;
      for (const k of [a, b, c]) for (let x = 0; x < 3; x++) normals[k][x] += n[x];
      faces.push(flip ? [a, c, b] : [a, b, c]);
    };
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        add(at(i, j), at(i + 1, j), at(i + 1, j + 1));
        add(at(i, j), at(i + 1, j + 1), at(i, j + 1));
      }
    }
    if (closed) {
      for (let j = 0; j <= nv; j++) {
        const a = normals[at(0, j)];
        const b = normals[at(nu, j)];
        for (let x = 0; x < 3; x++) a[x] = b[x] = a[x] + b[x];
      }
    }
    const base = this.count;
    points.forEach((p, k) => {
      const n = normals[k];
      const l = Math.hypot(...n);
      const [i, j] = [k % (nu + 1), Math.floor(k / (nu + 1))];
      this.vertex(p, l ? n.map((c) => c / l) : [0, 1, 0], uv(i, j), traits?.(i, j));
    });
    for (const [a, b, c] of faces) this.triangle(base + a, base + b, base + c);
    return this;
  }

  /** 旋转体：profile 为自下而上的 [半径, 高度]；相邻点重复则形成硬边。 */
  lathe(profile, segments, { phase = 0 } = {}) {
    const [sw, sh] = this.material.size;
    const runs = [[profile[0]]];
    for (let k = 1; k < profile.length; k++) {
      const [r, y] = profile[k];
      const [pr, py] = profile[k - 1];
      if (r === pr && y === py) runs.push([profile[k]]);
      else runs.at(-1).push(profile[k]);
    }
    for (const run of runs) {
      if (run.length < 2) continue;
      const widest = Math.max(...run.map(([r]) => r));
      const around = Math.max(1, Math.round((widest * Math.PI * 2) / sw));
      const lengths = [0];
      for (let k = 1; k < run.length; k++) lengths.push(lengths[k - 1] + Math.hypot(run[k][0] - run[k - 1][0], run[k][1] - run[k - 1][1]));
      this.surface(
        segments, run.length - 1,
        (i, j) => {
          const a = (i / segments) * Math.PI * 2 + phase;
          return [Math.sin(a) * run[j][0], run[j][1], Math.cos(a) * run[j][0]];
        },
        (i, j) => [(i / segments) * around, lengths[j] / sh],
        { closed: true },
      );
    }
    return this;
  }
  cylinder(r0, r1, h, segments) {
    return this.lathe([[r0, 0], [r1, h]], segments);
  }

  /**
   * 沿路径放样：profile 为截面多边形 [[侧向, 向上]…]（逆时针），各边硬折；
   * scale(t) 可让截面沿程收分。closed 为真时首尾相接。
   */
  sweep(path, profile, { scale = () => 1, caps = true, closed = false, up = [0, 1, 0] } = {}) {
    const [sw, sh] = this.material.size;
    const n = path.length;
    const upVector = new Vector3(...up);
    const lengths = [0];
    for (let i = 1; i < n; i++) lengths.push(lengths[i - 1] + Math.hypot(...path[i].map((c, a) => c - path[i - 1][a])));
    const rings = path.map((p, i) => {
      const a = path[closed ? (i - 1 + n - 1) % (n - 1) : Math.max(0, i - 1)];
      const b = path[closed ? (i + 1) % (n - 1) : Math.min(n - 1, i + 1)];
      const tangent = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      const side = new Vector3().crossVectors(tangent, upVector).normalize();
      const top = new Vector3().crossVectors(side, tangent);
      const k = scale(n > 1 ? i / (n - 1) : 0);
      return profile.map(([s, t]) => [
        p[0] + (side.x * s + top.x * t) * k,
        p[1] + (side.y * s + top.y * t) * k,
        p[2] + (side.z * s + top.z * t) * k,
      ]);
    });
    let girth = 0;
    for (let e = 0; e < profile.length; e++) {
      const f = (e + 1) % profile.length;
      const width = Math.hypot(profile[f][0] - profile[e][0], profile[f][1] - profile[e][1]);
      this.surface(
        1, n - 1,
        (i, j) => rings[j][i ? f : e],
        (i, j) => [(girth + i * width) / sw, lengths[j] / sh],
        { flip: true },
      );
      girth += width;
    }
    if (caps && !closed) {
      this.polygon(rings[0]);
      this.polygon([...rings[n - 1]].reverse());
    }
    return this;
  }

  /** 凸多边形面，逆时针为正面。 */
  polygon(points) {
    const [sw, sh] = this.material.size;
    const normal = new Vector3();
    const [p0] = points;
    for (let i = 1; i < points.length - 1; i++) {
      const a = new Vector3(...points[i].map((c, k) => c - p0[k]));
      const b = new Vector3(...points[i + 1].map((c, k) => c - p0[k]));
      normal.add(a.cross(b));
    }
    normal.normalize();
    const tangent = new Vector3().crossVectors(Math.abs(normal.y) > 0.9 ? new Vector3(0, 0, -1) : UP, normal).normalize();
    const bitangent = new Vector3().crossVectors(normal, tangent);
    const base = this.count;
    for (const p of points) {
      const q = new Vector3(...p);
      this.vertex(p, normal.toArray(), [q.dot(tangent) / sw, q.dot(bitangent) / sh]);
    }
    for (let i = 1; i < points.length - 1; i++) this.triangle(base, base + i, base + i + 1);
    return this;
  }

  /** 将 xy 平面上的轮廓（逆时针，可为凹多边形；holes 为顺时针孔洞）沿 z 挤出，居中。 */
  extrude(outline, depth, holes = []) {
    const z = depth / 2;
    const [sw, sh] = this.material.size;
    const vectors = (loop) => loop.map(([x, y]) => new Vector2(x, y));
    const faces = ShapeUtils.triangulateShape(vectors(outline), holes.map(vectors));
    const loops = [outline, ...holes];
    for (const side of [1, -1]) {
      const base = this.count;
      for (const [x, y] of loops.flat()) this.vertex([x, y, z * side], [0, 0, side], [(x * side) / sw, y / sh]);
      for (const [p, q, r] of faces) this.triangle(base + p, base + (side > 0 ? q : r), base + (side > 0 ? r : q));
    }
    for (const loop of loops) {
      loop.forEach(([x0, y0], i) => {
        const [x1, y1] = loop[(i + 1) % loop.length];
        this.quad([x0, y0, z], [x0, y0, -z], [x1, y1, -z], [x1, y1, z]);
      });
    }
    return this;
  }
  /** 输出可写入 GLB 的图元。 */
  toPrimitive(material = 'architecture') {
    return {
      material,
      indices: Uint32Array.from(this.indices),
      attributes: {
        POSITION: { array: Float32Array.from(this.positions), size: 3 },
        NORMAL: { array: Float32Array.from(this.normals), size: 3 },
        _UV: { array: Float32Array.from(this.uvs), size: 2 },
        COLOR_0: { array: Uint8Array.from(this.colors), size: 4, normalized: true },
        _PART: { array: Uint8Array.from(this.parts), size: 4, normalized: true },
      },
    };
  }
}
