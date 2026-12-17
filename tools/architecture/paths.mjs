/** 道路与码头：桥面、石阶、栈道、广场、栈桥。坐标均相对构件原点。 */
import { TINT, expand, rectPlan } from './plan.mjs';
import { balustrade, pavePlan, platform, steps, stoneRail } from './masonry.mjs';
import { lanternPost } from './ornaments.mjs';

/** 折线的水平累计长度与各点切向。 */
function measure(points) {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2]));
  const tangents = points.map((_, i) => {
    const a = points[Math.max(0, i - 1)];
    const c = points[Math.min(points.length - 1, i + 1)];
    const l = Math.hypot(c[0] - a[0], c[2] - a[2]) || 1;
    return [(c[0] - a[0]) / l, (c[2] - a[2]) / l];
  });
  return { lengths, tangents };
}

/** 相邻两点间建立局部坐标：x 沿路前进方向，z 指向行进右侧。 */
function alongSegment(b, p, q, fn) {
  const length = Math.hypot(q[0] - p[0], q[2] - p[2]);
  b.at(p[0], p[1], p[2], () => fn(length, q[1] - p[1]), Math.atan2(-(q[2] - p[2]), q[0] - p[0]));
}

/** 石桥桥面：铺石路面 + 两侧石栏。points 为桥面中线。 */
export function bridgeDeck(b, detail, { points, halfWidth, skirt = 1.6 }) {
  const { lengths, tangents } = measure(points);
  const edge = (i, s, w = halfWidth) => [points[i][0] - tangents[i][1] * w * s, points[i][1], points[i][2] + tangents[i][0] * w * s];
  const step = [1, 1, 3][detail];
  const index = Array.from({ length: Math.floor((points.length - 1) / step) + 1 }, (_, i) => i * step);
  const n = index.length - 1;
  b.use('paving').surface(2, n, (i, j) => edge(index[j], 1 - i), (i, j) => [((i - 1) * halfWidth) / 4.4, lengths[index[j]] / 4.4]);
  for (const s of [-1, 1]) {
    b.use('stone', TINT.marble).surface(1, n, (i, j) => {
      const p = edge(index[j], s, halfWidth + 0.12);
      return [p[0], p[1] + (i ? 0.12 : -skirt), p[2]];
    }, (i, j) => [lengths[index[j]] / 3, i * 0.6], { flip: s > 0 });
    for (let j = 0; j < n; j++) {
      alongSegment(b, edge(index[j], s, halfWidth - 0.2), edge(index[j + 1], s, halfWidth - 0.2), (length, slope) => stoneRail(b, 0, length, 0, { detail, slope, pitch: 2, height: 1.05 }));
    }
  }
}

/** 登山石阶：自顶端向 +z 下行，两侧石栏，供石脊使用。 */
export function stairway(b, detail, { width, drop, run }) {
  const rise = 0.19;
  const count = Math.round(drop / rise);
  steps(b, width, drop, { detail, rise, tread: run / count, tint: TINT.pale, skirt: 2.2 });
}

/** 广场：压边石台、外缘石栏与中央圆玦铺地。gaps 为各边的缺口区间。 */
export function plaza(b, detail, { width, depth, height = 0.3, footing = 6, gaps = [], medallion }) {
  const plan = rectPlan(width, depth);
  platform(b, plan, height, { detail: 2, footing });
  if (gaps) balustrade(b, expand(plan, 0.2), height, { detail, gaps: (e) => gaps[e] ?? null });
  if (medallion) {
    const { radius, z = 0 } = medallion;
    b.at(0, height + 0.03, z, () => medallionInlay(b, detail, radius));
  }
}

/** 圆玦铺地：缺口朝东南的玉色圆环，呼应天上的石环。 */
function medallionInlay(b, detail, radius) {
  const n = [64, 32, 16][detail];
  const arc = (r0, r1, from, to, layer, tint, lift, glow = 0) => {
    b.use(layer, tint, { glow }).surface(
      n, 1,
      (i, j) => {
        const a = from + ((to - from) * i) / n;
        const r = j ? r0 : r1;
        return [Math.sin(a) * r, lift, Math.cos(a) * r];
      },
      (i, j) => [((from + ((to - from) * i) / n) * radius) / 2.4, j],
    );
  };
  arc(0.01, radius, 0, Math.PI * 2, 'stone', TINT.bluestone, 0);
  arc(radius * 0.94, radius, 0, Math.PI * 2, 'carved', TINT.marble, 0.02);
  arc(radius * 0.5, radius * 0.84, 0.9, Math.PI * 2 + 0.45, 'jade', TINT.white, 0.03, 0.12);
  arc(radius * 0.82, radius * 0.84, 0.9, Math.PI * 2 + 0.45, 'jade', TINT.white, 0.05, 1);
  arc(radius * 0.5, radius * 0.52, 0.9, Math.PI * 2 + 0.45, 'jade', TINT.white, 0.05, 1);
}

/**
 * 悬崖栈道：木板路面、挑梁、斜撑与外侧栏杆。
 * points 为路面中线，normals 为水平外法线（背离岩壁），inner 为各点向岩壁一侧的板宽。
 */
export function plankRoad(b, detail, { points, normals, inner, halfWidth = 1.15, posts = 6 }) {
  const { lengths } = measure(points);
  const rim = (i, w) => [points[i][0] + normals[i][0] * w, points[i][1], points[i][2] + normals[i][1] * w];
  const n = points.length - 1;
  const strip = (w0, w1, y0, y1, flip) => b.surface(1, n, (i, j) => {
    const p = rim(j, (i ? w1 : w0)(j));
    return [p[0], p[1] + (i ? y1 : y0), p[2]];
  }, (i, j) => [(i ? w1(j) - w0(j) || y1 - y0 : 0) / 1.5, lengths[j] / 3], { flip });
  const back = (j) => -inner[j];
  const lip = () => halfWidth;
  const turn = normals[0][0] * (points[1][2] - points[0][2]) - normals[0][1] * (points[1][0] - points[0][0]) > 0;

  if (detail > 0) b.use('wood', TINT.driftwood) && strip(back, lip, 0, 0, turn);
  b.use('wood', TINT.timber);
  strip(back, lip, -0.16, -0.16, !turn);
  strip(lip, lip, -0.3, 0.02, turn);

  for (let j = 0; j < n; j++) {
    const ends = [rim(j, halfWidth - 0.1), rim(j + 1, halfWidth - 0.1)];
    if (turn) ends.reverse();
    alongSegment(b, ends[0], ends[1], (length, slope) => {
      b.use('railing', TINT.timber).quad([0, 0, 0], [length, slope, 0], [length, slope + 1, 0], [0, 1, 0], [0, 0, Math.max(1, Math.round(length / 2.2)), 1]);
      if (detail === 2) return;
      b.use('wood', TINT.timber).box(0.13, 1.15, 0.13, { faces: 'fblrt' });
      b.sweep([[0, 1.02, 0], [length, slope + 1.02, 0]], [[-0.06, -0.05], [0.06, -0.05], [0.06, 0.05], [-0.06, 0.05]], { caps: false });
    });
    if (detail === 0) layPlanks(b, { points, normals, inner, halfWidth }, j);
    if (detail < 2) braces(b, points[j], normals[j], inner[j], halfWidth);
  }
  for (let j = posts; j < n - 1; j += posts) {
    const p = rim(j, halfWidth - 0.35);
    b.at(p[0], p[1], p[2], () => lanternPost(b, detail), Math.atan2(normals[j][0], normals[j][1]) + Math.PI / 2);
  }
}

/** 逐块铺设木板，宽窄、明暗略有参差。 */
function layPlanks(b, { points, normals, inner, halfWidth }, j) {
  const [p, q] = [points[j], points[j + 1]];
  const count = Math.max(2, Math.round(Math.hypot(q[0] - p[0], q[2] - p[2]) / 0.36));
  const mix = (a, c, t) => a + (c - a) * t;
  for (let i = 0; i < count; i++) {
    const y = mix(p[1], q[1], (i + 0.5) / count) + (i % 3) * 0.012;
    const out = halfWidth + 0.06 + ((i * 7) % 5) * 0.03;
    const at = (t, w, dy) => {
      const reach = w ?? -mix(inner[j], inner[j + 1], t);
      return [mix(p[0], q[0], t) + mix(normals[j][0], normals[j + 1][0], t) * reach, y + dy, mix(p[2], q[2], t) + mix(normals[j][1], normals[j + 1][1], t) * reach];
    };
    const [s, e] = [(i + 0.02) / count, (i + 0.94) / count];
    const shade = 0.82 + ((i * 13) % 7) * 0.05;
    b.use('wood', TINT.driftwood.map((c) => c * shade));
    const top = [at(s, null, 0.05), at(e, null, 0.05), at(e, out, 0.05), at(s, out, 0.05)];
    const up = (top[1][2] - top[0][2]) * (top[3][0] - top[0][0]) - (top[1][0] - top[0][0]) * (top[3][2] - top[0][2]) > 0;
    const edge = [at(s, out, -0.05), at(e, out, -0.05), at(e, out, 0.05), at(s, out, 0.05)];
    b.quad(...(up ? top : top.reverse()));
    b.quad(...(up ? edge.reverse() : edge));
  }
}

/** 挑梁插入岩壁，其下以斜撑承托。 */
function braces(b, p, normal, inner, halfWidth) {
  const at = (w, y) => [p[0] + normal[0] * w, p[1] + y, p[2] + normal[1] * w];
  const square = (s) => [[-s, -s], [s, -s], [s, s], [-s, s]];
  b.use('wood', TINT.timber);
  b.sweep([at(-inner - 1.2, -0.3), at(halfWidth + 0.3, -0.3)], square(0.13));
  b.sweep([at(-inner - 0.4, -2.2 - inner * 0.6), at(halfWidth - 0.1, -0.35)], square(0.1), { caps: false });
}
/** 木栈桥：海中桩基与板面，沿 +z 伸出 length。 */
export function pier(b, detail, { length, width = 4.4, depth = 7 }) {
  const half = width / 2;
  b.use('wood', TINT.driftwood);
  if (detail === 0) {
    const count = Math.round(length / 0.42);
    for (let i = 0; i < count; i++) {
      const shade = 0.8 + ((i * 11) % 6) * 0.06;
      b.use('wood', TINT.driftwood.map((c) => c * shade)).boxAt(0, -0.06 + (i % 4) * 0.01, ((i + 0.5) / count) * length, width + ((i * 5) % 3) * 0.08, 0.1, 0.39, { faces: 'flrt' });
    }
  } else b.boxAt(0, -0.06, length / 2, width, 0.1, length, { faces: 'flrt' });
  b.use('wood', TINT.timber);
  for (const s of [-1, 1]) b.boxAt(s * (half - 0.4), -0.42, length / 2, 0.26, 0.36, length, { faces: 'flrd' });
  for (let z = 1; z < length; z += 4.6) {
    b.boxAt(0, -0.7, z, width + 0.6, 0.3, 0.3, { faces: 'fblrd' });
    for (const s of [-1, 1]) {
      b.at(s * (half + 0.12), -depth, z, () => b.cylinder(0.2, 0.17, depth + 0.9, [8, 6, 4][detail]));
      b.at(s * (half + 0.12), 0.9, z, () => b.lathe([[0.22, 0], [0.22, 0.08], [0, 0.2]], [8, 6, 4][detail]));
    }
    if (detail < 2) b.sweep([[-half, -2.6, z], [half, -0.8, z]], [[-0.08, -0.08], [0.08, -0.08], [0.08, 0.08], [-0.08, 0.08]], { caps: false });
  }
}

/** 码头石台：临海一面为整齐的条石驳岸与下水石阶。 */
export function quay(b, detail, { width, depth, height = 0.5, footing = 8 }) {
  const plan = rectPlan(width, depth);
  platform(b, plan, height, { detail: 2, footing });
  pavePlan(b, expand(plan, 0.3), height + 0.01, {});
  for (const s of [-1, 1]) b.at(s * (width / 2 - 5), height, depth / 2 + 0.3, () => steps(b, 6, height + 5.4, { detail, rails: false, tint: TINT.pale, tread: 0.4 }));
}
