/** 石作：须弥座台基、石栏、踏跺、券洞城台、石灯与华表。 */
import { TINT, expand, inradius } from './plan.mjs';

/** 沿轮廓生成一圈立面：profile 为自下而上的 [外扩, 高度, 图层, 着色]。 */
export function sweepPlan(b, plan, profile) {
  for (const edge of plan) {
    b.facing(edge, 0, () => {
      for (let i = 0; i < profile.length - 1; i++) {
        const [e0, y0, layer, tint] = profile[i];
        const [e1, y1] = profile[i + 1];
        const [h0, h1] = [edge.half + edge.cut * e0, edge.half + edge.cut * e1];
        b.use(layer, tint).quad([-h0, y0, e0], [h0, y0, e0], [h1, y1, e1], [-h1, y1, e1]);
      }
    });
  }
}

/** 台面铺装：由外向内的同心环带，边缘一圈压条石。 */
export function pavePlan(b, plan, y, { layer = 'paving', tint = TINT.white, border = 0.7 } = {}) {
  const half = inradius(plan);
  const bands = Math.max(1, Math.ceil(half / 5));
  const rings = [0, border, ...Array.from({ length: bands }, (_, i) => border + ((half - border) * (i + 1)) / bands)];
  for (const edge of plan) {
    b.facing(edge, y, () => {
      for (let i = 0; i < rings.length - 1; i++) {
        const [d0, d1] = [rings[i], rings[i + 1]];
        const [h0, h1] = [Math.max(0, edge.half - edge.cut * d0), Math.max(0, edge.half - edge.cut * d1)];
        b.use(i === 0 ? 'stone' : layer, i === 0 ? TINT.marble : tint);
        const size = i === 0 ? 3 : 4.4;
        const base = b.count;
        for (const [x, d] of [[-h0, d0], [h0, d0], [h1, d1], [-h1, d1]]) {
          const px = edge.origin[0] + edge.along[0] * x - edge.outward[0] * d;
          const pz = edge.origin[1] + edge.along[1] * x - edge.outward[1] * d;
          b.vertex([x, 0, -d], [0, 1, 0], [px / size, -pz / size]);
        }
        b.triangle(base, base + 1, base + 2);
        if (h1 > 0) b.triangle(base, base + 2, base + 3);
      }
    });
  }
}

/** 须弥座式台基，顶面位于 height。detail 0 带束腰雕饰。 */
export function platform(b, plan, height, { detail, tint = TINT.marble, pave = true, footing = 0 }) {
  const h = height;
  const molded = [
    [0.42, 0, 'stone', tint], [0.42, h * 0.14, 'stone', tint], [0.18, h * 0.24, 'stone', tint], [0.06, h * 0.3, 'carved', tint],
    [0.06, h * 0.68, 'stone', tint], [0.2, h * 0.76, 'stone', tint], [0.36, h * 0.86, 'stone', tint], [0.36, h, 'stone', tint], [0.3, h],
  ];
  const plain = [[0.3, 0, 'ashlar', tint], [0.3, h, 'stone', tint]];
  const skirt = footing ? [[0.6 + footing * 0.08, -footing, 'ashlar', TINT.pale]] : [];
  sweepPlan(b, plan, [...skirt, ...(detail === 2 ? plain : molded)]);
  if (pave) pavePlan(b, expand(plan, 0.36), h, {});
}

const postCap = [[0.15, 0], [0.11, 0.06], [0.17, 0.16], [0.18, 0.28], [0.12, 0.4], [0, 0.5]];

/** 沿局部 x 轴的一段石栏；slope 为两端高差，用于垂带栏杆。 */
export function stoneRail(b, from, to, z, { detail, pitch = 1.7, height = 1, slope = 0, tint = TINT.marble }) {
  const length = to - from;
  if (length < 0.4) return;
  const count = Math.max(1, Math.round(length / pitch));
  const y = (x) => (slope * (x - from)) / length;
  for (let i = 0; i <= count; i++) {
    const x = from + (length * i) / count;
    b.at(x, y(x), z, () => {
      b.use('stone', tint).box(0.26, height + 0.08, 0.26, { faces: detail === 2 ? 'fb' : 'fblrt' });
      if (detail === 0) b.at(0, height + 0.08, 0, () => b.lathe(postCap, 8));
    });
    if (i === count) break;
    const next = from + (length * (i + 1)) / count;
    for (const s of [1, -1]) {
      const [a, c] = s > 0 ? [x + 0.13, next - 0.13] : [next - 0.13, x + 0.13];
      const face = (y0, y1, dz) => [[a, y(a) + y0, z + s * dz], [c, y(c) + y0, z + s * dz], [c, y(c) + y1, z + s * dz], [a, y(a) + y1, z + s * dz]];
      b.use('carved', tint).quad(...face(0.02, height * 0.62, 0.07));
      if (detail < 2) b.use('stone', tint).quad(...face(height * 0.74, height * 0.92, 0.09));
    }
    if (detail === 2) continue;
    b.use('stone', tint);
    const top = (h, dz) => b.quad([x, y(x) + h, z + dz], [next, y(next) + h, z + dz], [next, y(next) + h, z - dz], [x, y(x) + h, z - dz]);
    top(height * 0.92, 0.09);
    top(height * 0.62, 0.07);
  }
}

/** 台基四周的石栏，gaps(edgeIndex) 返回该边需要留出的踏跺口 [x0, x1] 或 null。 */
export function balustrade(b, plan, y, { detail, gaps = () => null, inset = 0.1, tint }) {
  plan.forEach((edge, e) => {
    const half = edge.half - edge.cut * inset;
    const gap = gaps(e);
    b.facing(edge, y, () => {
      const spans = gap ? [[-half, gap[0]], [gap[1], half]] : [[-half, half]];
      for (const [a, c] of spans) stoneRail(b, a, c, -inset, { detail, tint });
    });
  });
}

/** 踏跺：自 z = 0 的台沿向外（+z）逐级而下，共降 drop。skirt 为侧墙在踏步下的厚度，缺省一直砌到地面。 */
export function steps(b, width, drop, { detail, rise = 0.18, tread = 0.34, rails = true, tint = TINT.marble, ramp = 0, skirt }) {
  const count = Math.max(1, Math.round(drop / rise));
  const r = drop / count;
  const run = count * tread;
  b.use('stone', tint);
  if (detail === 2) b.quad([-width / 2, -drop, run], [width / 2, -drop, run], [width / 2, 0, 0], [-width / 2, 0, 0]);
  else {
    for (let i = 0; i < count; i++) {
      const y = -i * r;
      const z = (i + 1) * tread;
      b.quad([-width / 2, y - r, z], [width / 2, y - r, z], [width / 2, y, z], [-width / 2, y, z]);
      b.quad([-width / 2, y - r, z + tread], [width / 2, y - r, z + tread], [width / 2, y - r, z], [-width / 2, y - r, z]);
    }
  }
  // 中央御路：雕云石坡
  if (ramp) {
    b.use('carved', tint).quad([-ramp / 2, -drop + 0.12, run + 0.2], [ramp / 2, -drop + 0.12, run + 0.2], [ramp / 2, 0.14, 0], [-ramp / 2, 0.14, 0]);
  }
  const cheek = skirt ? [[0, -skirt], [run + 0.35, -drop - skirt]] : [[0, -drop], [run + 0.35, -drop]];
  for (const s of [-1, 1]) {
    const x = s * (width / 2 + 0.22);
    b.at(x, 0, 0, () => b.use('stone', tint).extrude([[0, 0.12], ...cheek, [run + 0.35, -drop + 0.16]], 0.44), -Math.PI / 2);
    if (rails) b.at(x, 0.1, 0.1, () => stoneRail(b, 0, run, 0, { detail, slope: -drop, tint }), -Math.PI / 2);
  }
  return run;
}

/** 带券洞的城台。arches: [{ x, half, spring }]，门洞贯通 z 向。 */
export function archedBase(b, { width, depth, height, batter = 0.6, arches, detail, tint = TINT.pale }) {
  const segments = detail === 0 ? 14 : 7;
  const wall = (x, y, s) => [x * (1 + (batter / width) * 2 * (1 - y / height)), y, s * (depth / 2 + batter * (1 - y / height))];
  const size = 4.4;
  const uv = (x, y) => [x / size, y / 3.6];
  const tri = (points, s) => {
    const n = [0, 0, s];
    const ids = points.map(([x, y]) => b.vertex(wall(x, y, s), n, uv(x, y)));
    for (let i = 1; i < ids.length - 1; i++) b.triangle(ids[0], ...(s > 0 ? [ids[i], ids[i + 1]] : [ids[i + 1], ids[i]]));
  };
  for (const s of [1, -1]) {
    b.use('ashlar', tint);
    let cursor = -width / 2;
    for (const { x, half, spring } of arches) {
      tri([[cursor, 0], [x - half, 0], [x - half, height], [cursor, height]], s);
      for (let i = 0; i < segments; i++) {
        const [a0, a1] = [Math.PI * (1 - i / segments), Math.PI * (1 - (i + 1) / segments)];
        const p = (a) => [x + Math.cos(a) * half, spring + Math.sin(a) * half];
        tri([p(a0), p(a1), [p(a1)[0], height], [p(a0)[0], height]], s);
      }
      cursor = x + half;
    }
    tri([[cursor, 0], [width / 2, 0], [width / 2, height], [cursor, height]], s);
    b.quad(wall(s * (width / 2), 0, s), wall(s * (width / 2), 0, -s), wall(s * (width / 2), height, -s), wall(s * (width / 2), height, s));
  }
  // 券洞内壁与券脸石
  for (const { x, half, spring } of arches) {
    const ring = [[x - half, 0], ...Array.from({ length: segments + 1 }, (_, i) => {
      const a = Math.PI * (1 - i / segments);
      return [x + Math.cos(a) * half, spring + Math.sin(a) * half];
    }), [x + half, 0]];
    b.use('ashlar', TINT.darkstone);
    for (let i = 0; i < ring.length - 1; i++) {
      const [p, q] = [ring[i], ring[i + 1]];
      b.quad(wall(p[0], p[1], 1), wall(p[0], p[1], -1), wall(q[0], q[1], -1), wall(q[0], q[1], 1));
    }
    if (detail < 2) {
      for (const s of [1, -1]) {
        const [lo, hi] = s > 0 ? [-0.1, 0.14] : [-0.14, 0.1];
        b.use('carved', TINT.marble).sweep(ring.map(([px, py]) => wall(px, py, s)), [[-0.5, lo], [0.06, lo], [0.06, hi], [-0.5, hi]], { up: [0, 0, 1] });
      }
    }
  }
}

/** 石灯：须弥座、灯室与攒尖顶，夜里透光。 */
export function stoneLantern(b, detail = 0, tint = TINT.pale) {
  const n = detail === 2 ? 4 : 6;
  b.use('stone', tint).lathe([[0.5, 0], [0.5, 0.18], [0.5, 0.18], [0.34, 0.28], [0.18, 0.4], [0.16, 1.1], [0.3, 1.26], [0.46, 1.36], [0.46, 1.48]], n);
  b.use('lattice', TINT.white, { glow: 1 });
  for (let i = 0; i < n; i++) {
    b.at(0, 1.48, 0, () => {
      const r = 0.36 * Math.cos(Math.PI / n);
      const w = 0.36 * Math.sin(Math.PI / n);
      b.quad([-w, 0, r], [w, 0, r], [w, 0.5, r], [-w, 0.5, r], [0.06, 0.5, 0.2, 0.62]);
    }, ((i + 0.5) / n) * Math.PI * 2);
  }
  b.use('stone', tint).lathe([[0.3, 1.94], [0.7, 1.98], [0.7, 2.04], [0.34, 2.22], [0.12, 2.4], [0.16, 2.5], [0, 2.72]], n);
}

/** 华表：蟠云石柱，顶置承露盘。 */
export function huabiao(b, height, detail = 0) {
  const n = detail === 0 ? 16 : 8;
  const r = height * 0.045;
  b.use('carved', TINT.marble).lathe([[r * 2.4, 0], [r * 2.4, r], [r * 1.9, r * 1.4], [r * 1.9, r * 2.2], [r * 2.2, r * 2.8]], n);
  b.lathe([[r, r * 2.8], [r * 0.88, height * 0.86]], n);
  b.use('stone', TINT.marble).lathe([[r, height * 0.86], [r * 1.9, height * 0.88], [r * 2, height * 0.9], [r * 1.1, height * 0.92], [r * 0.9, height * 0.95], [r * 1.3, height * 0.97], [0, height]], n);
  const wing = [[-1.3, -0.5], [1.5, -0.2], [2, 0.5], [1.2, 0.9], [-1.3, 0.5]];
  b.use('carved', TINT.marble);
  for (const s of [-1, 1]) {
    const outline = wing.map(([x, y]) => [x * r * s, y * r]);
    b.at(s * r * 1.9, height * 0.74, 0, () => b.extrude(s > 0 ? outline : outline.reverse(), r * 0.5));
  }
}