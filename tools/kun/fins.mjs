/**
 * 鲲的鳍、尾幅、长绦与须：以「鳍条 × 沿程」参数化的薄片，上下两面闭合。
 * 顶点属性：
 *   _fin   [bone 鳍条序号（小数部分为条间位置）, s 自根到梢 0..1, arc 沿程米数]
 *   _sway  随波飘拂的幅度向量（米）
 *   _hinge [铰点 x y z, 扇动权重]
 */
import { Vector3 } from 'three';
import { lerp } from '../lib/math.mjs';

const RAD = Math.PI / 180;
const EPS = 1e-3;

export class FinMesh {
  constructor() {
    Object.assign(this, { positions: [], normals: [], fin: [], sway: [], hinge: [], indices: [] });
  }

  /**
   * 一张薄片。point(t, s) 为中面位置，thickness(t, s) 为厚度，边缘处收薄为零；
   * arc(t, s) 为沿程米数，bones 为鳍条数，sway(s) 为飘拂幅度，hinge 为 [x, y, z, 权重]；
   * along(s) 为着色所用的根梢位置，缺省即 s。
   */
  sheet({ point, thickness, arc, bones, sway, hinge, along: stretch = (s) => s }, [rays, segments]) {
    const across = new Vector3();
    const along = new Vector3();
    const normal = new Vector3();
    const base = this.positions.length / 3;
    const stride = segments + 1;
    for (const face of [1, -1]) {
      for (let i = 0; i <= rays; i++) {
        for (let j = 0; j <= segments; j++) {
          const [t, s] = [i / rays, j / segments];
          const at = point(t, s);
          across.subVectors(point(Math.min(1, t + EPS), s), point(Math.max(0, t - EPS), s));
          along.subVectors(point(t, Math.min(1, s + EPS)), point(t, Math.max(0, s - EPS)));
          normal.crossVectors(along, across).normalize().multiplyScalar(face);
          const rim = i === 0 || i === rays || j === segments;
          this.positions.push(...at.clone().addScaledVector(normal, rim ? 0 : thickness(t, s) / 2));
          this.normals.push(...normal);
          this.fin.push(t * bones, stretch(s), arc(t, s));
          this.sway.push(...sway(s));
          this.hinge.push(...hinge);
        }
      }
    }
    const back = (rays + 1) * stride;
    for (let i = 0; i < rays; i++) {
      for (let j = 0; j < segments; j++) {
        const a = base + i * stride + j;
        const b = a + stride;
        this.indices.push(a, a + 1, b, a + 1, b + 1, b);
        this.indices.push(a + back, b + back, a + back + 1, a + back + 1, b + back, b + back + 1);
      }
    }
  }
}

/** 羽状的外缘：每片羽瓣中央最长，瓣间内收。 */
const scallop = (t, lobes, notch) => 1 - notch * Math.abs(2 * ((t * lobes) % 1) - 1) ** 2.4;
/** 翼型：前缘浑圆，向后渐薄。 */
const airfoil = (t) => Math.min(1, 2.6 * Math.sqrt(t) * (1 - t) ** 1.15);

/**
 * 扇形鳍：鳍条自根线放射，方位角自侧向朝后量，向梢部渐弯。
 * root(t) 为根线；angle [前, 后]；length(t)；curl 为梢部后弯角；arch 为拱起高度。
 */
function fan(mesh, side, { root, angle, length, curl, lobes, notch, arch, thick, bones, flutter, hinge }, detail) {
  const reach = (t) => length(t) * scallop(t, lobes, notch);
  // 沿鳍条积分方位角，得到侧向与后向的位移
  const STEPS = 24;
  const trace = (t, s) => {
    let [lateral, backward] = [0, 0];
    for (let i = 0; i < STEPS; i++) {
      const at = (s * (i + 0.5)) / STEPS;
      const a = (lerp(...angle, t) + curl * at ** 1.5) * RAD;
      lateral += Math.cos(a);
      backward += Math.sin(a);
    }
    return [lateral, backward].map((v) => (v * s * reach(t)) / STEPS);
  };
  mesh.sheet({
    point(t, s) {
      const [x, y, z] = root(t);
      const [lateral, backward] = trace(t, s);
      return new Vector3(side * (x + lateral), y + arch * Math.sin(Math.PI * t) * Math.sin(Math.PI * Math.min(1, s * 1.15)), z - backward);
    },
    thickness: (t, s) => thick * (1 - s) ** 1.25 * airfoil(t) + 0.14,
    arc: (t, s) => s * reach(t),
    bones,
    sway: (s) => [0, flutter * s ** 2.2, 0],
    hinge: [side * hinge[0], hinge[1], hinge[2], hinge[3]],
  }, detail);
}

/** 长绦：自 from 起向后飘展，先侧出 spread 米再顺流而下；两端收尖，生于鳍膜之中而不露接痕。 */
function ribbon(mesh, { from, spread, drop, length, width, flutter, thick = 0.5, hinge = [0, 0, 0, 0] }, detail = [4, 64]) {
  const path = (s) => new Vector3(
    from[0] + spread * (1 - (1 - s) ** 2.2),
    from[1] + drop * s * s,
    from[2] - length * (s * 0.94 + 0.06 * s * s),
  );
  const broad = (s) => width * Math.min(1, s * 7) ** 0.6 * (1 - s ** 1.7) + 0.06;
  const side = spread < 0 ? -1 : 1;   // 左右镜像，保持上下两面的朝向
  mesh.sheet({
    point(t, s) {
      const at = path(s);
      at.x += side * (t - 0.5) * broad(s);
      return at;
    },
    thickness: (t, s) => thick * (1 - s) * Math.sin(Math.PI * t) + 0.08,
    arc: (_, s) => s * length,
    bones: width > 2 ? 4 : 1,
    along: (s) => 0.4 + 0.6 * s,
    sway: (s) => flutter.map((f) => f * s ** 1.3),
    hinge,
  }, detail);
}

export function buildFins(detail) {
  const mesh = new FinMesh();
  const grid = (rays, segments) => [Math.ceil(rays * detail), Math.ceil(segments * detail)];
  for (const side of [1, -1]) {
    // 翼鳍：半鳍半羽，展开如鹏翼
    const wing = [17, -7.6, 28, 1];
    fan(mesh, side, {
      root: (t) => [15.5, -7.6, lerp(42, 12, t)], angle: [22, 76], curl: 30, length: (t) => lerp(86, 31, t ** 0.72),
      lobes: 8, notch: 0.22, arch: 2.8, thick: 3.6, bones: 72, flutter: 2.2, hinge: wing,
    }, grid(112, 44));
    // 腹鳍
    fan(mesh, side, {
      root: (t) => [11.5, -5.8, lerp(-39, -52, t)], angle: [38, 80], curl: 26, length: (t) => lerp(31, 12, t ** 0.8),
      lobes: 4, notch: 0.16, arch: 1, thick: 1.8, bones: 28, flutter: 1.2, hinge: [12, -5.8, -45, 0.6],
    }, grid(48, 20));
    // 尾幅
    fan(mesh, side, {
      root: (t) => [lerp(6, 0.4, t), 3.4, lerp(-82, -98, t)], angle: [30, 88], curl: 32, length: (t) => lerp(72, 36, t ** 0.85),
      lobes: 6, notch: 0.24, arch: 1.4, thick: 1.9, bones: 60, flutter: 4.2, hinge: [0, 0, 0, 0],
    }, grid(88, 40));
    // 长绦：尾三、翼一、须一
    for (const [x, z, spread, length, width, sway] of [[38, -108, 17, 112, 5.6, 8], [23, -116, 10, 140, 5, 10], [8, -118, 5, 100, 4.2, 8]]) {
      ribbon(mesh, { from: [side * x, 3.6, z], spread: side * spread, drop: -5, length, width, flutter: [side * 2.5, sway, 0] }, grid(5, 72));
    }
    ribbon(mesh, { from: [side * 66, -7.4, -16], spread: side * 12, drop: -3, length: 74, width: 3.4, flutter: [side * 1.5, 5, 0], hinge: [side * wing[0], ...wing.slice(1)] }, grid(5, 48));
    ribbon(mesh, { from: [side * 8.2, -2.6, 84.5], spread: side * 23, drop: 3, length: 88, width: 1.1, thick: 0.9, flutter: [side * 3.5, 4.5, 0] }, grid(4, 64));
  }
  // 背鳍：沿尾脊竖起的薄膜，左右摆动
  mesh.sheet({
    point(t, s) {
      const z = lerp(-45, -85, t);
      const back = lerp(13.2, 7.4, t);
      const height = (16 * Math.sin(Math.PI * Math.min(1, t * 1.25 + 0.12)) ** 0.7 + 3) * scallop(t, 7, 0.22);
      return new Vector3(0, back - 1 + height * s * 0.82, z - height * s * 1.05);
    },
    thickness: (t, s) => 1.1 * (1 - s) * airfoil(Math.min(1, t + 0.04)) + 0.12,
    arc: (t, s) => s * 18 + t * 30,
    bones: 42,
    sway: (s) => [2.4 * s ** 1.5, 0, 0],
    hinge: [0, 0, 0, 0],
  }, grid(84, 16));
  return mesh;
}
