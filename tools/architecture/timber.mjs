/** 大木作与小木作：柱、额枋、斗拱、槅扇、平座栏杆、灯笼。立面构件均在 facing() 坐标系内绘制。 */
import { ARCHITECTURE_LAYERS, PAINT_BANDS } from '../../src/config/architecture-layers.js';
import { paintStrip } from './roof.mjs';
import { TINT, bayLines } from './plan.mjs';

/** 斗拱单色块在彩画图集中的范围：0 青、1 绿、2 红、3 金。 */
const block = (index) => [index * 0.25 + 0.004, PAINT_BANDS.block[0], (index + 1) * 0.25 - 0.004, PAINT_BANDS.block[1]];

export function column(b, x, z, height, radius, { detail, tint = TINT.vermilion, base = true }) {
  b.at(x, 0, z, () => {
    if (base) b.use('stone', TINT.marble).lathe([[radius * 1.55, 0], [radius * 1.55, 0.12], [radius * 1.42, 0.3], [radius * 1.08, 0.38]], detail === 0 ? 16 : 8);
    b.use('lacquer', tint).lathe([[radius, base ? 0.36 : 0], [radius, height * 0.35], [radius * 0.86, height]], [16, 8, 5][detail]);
    if (detail === 0) b.use('gold', TINT.white).lathe([[radius * 0.9, height - 0.62], [radius * 0.93, height - 0.58], [radius * 0.92, height - 0.5]], 16);
  });
}

/** 斗拱总高：栌斗之上每跳增高一足材。 */
const bracketHeight = ({ tiers, scale }) => (0.55 + tiers * 0.3) * scale;

/** 一攒斗拱：逐跳外挑。原点在柱头平板枋上，z 向外。 */
export function bracketSet(b, x, y, { scale, tiers, detail, hue }) {
  b.at(x, y, 0, () => {
    b.use('paint');
    if (detail > 0) {
      const top = 0.55 + tiers * 0.3;
      const out = tiers * 0.34;
      const shape = [[-0.14, 0], [0.14, 0], [0.5, top], [-0.5, top]];
      b.quad(...shape.map(([px, py], i) => [px, py, i > 1 ? out : 0.16]), block(hue));
      b.quad([0.14, 0, 0.16], [0.14, 0, 0], [0.5, top, 0], [0.5, top, out], block(hue));
      b.quad([-0.14, 0, 0], [-0.14, 0, 0.16], [-0.5, top, out], [-0.5, top, 0], block(hue));
      return;
    }
    const arm = (px, py, pz, w, h, d, color, faces = 'fblrd') => b.boxAt(px, py, pz, w, h, d, { faces, uv: block(color) });
    const dou = (px, py, pz, s = 0.24) => arm(px, py, pz, s, 0.13, s, 1 - hue);
    arm(0, 0, 0, 0.38, 0.26, 0.38, 1 - hue);
    for (let i = 0; i < tiers; i++) {
      const h = 0.28 + i * 0.3;
      const reach = (i + 1) * 0.34;
      arm(0, h, reach / 2, 0.16, 0.19, reach + 0.44, hue);
      dou(0, h + 0.17, reach);
      const width = i === tiers - 1 ? 0.86 : 1.06;
      for (const pz of i < tiers - 1 ? [0, reach] : [reach]) {
        arm(0, h + 0.28, pz, width, 0.17, 0.15, hue);
        for (const s of [-1, 1]) dou(s * (width / 2 - 0.09), h + 0.44, pz, 0.2);
      }
    }
  }, 0, scale);
}

/** 一排槅扇，扇宽随高度等比。rect 为 [x0, x1, y0, y1]；full 为真时含裙板，否则只取上部窗格。 */
function latticePanel(b, [x0, x1, y0, y1], z, { full, glow }) {
  const v0 = full ? 0.002 : 0.345;
  const [tileWidth, tileHeight] = ARCHITECTURE_LAYERS.lattice.size;
  const pairs = Math.max(1, Math.round(((x1 - x0) * (1 - v0) * tileHeight) / ((y1 - y0) * tileWidth)));
  b.use('lattice', TINT.white, { glow });
  b.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, v0, pairs, 0.998]);
}

const INFILL = {
  /** 满开间槅扇门，上设横披窗。 */
  door(b, x0, x1, height, z, { glow }) {
    b.use('lacquer', TINT.oxblood).boxAt((x0 + x1) / 2, 0, z, x1 - x0, 0.22, 0.2, { faces: 'ftb' });
    const sill = Math.min(height, Math.max(3.2, height * 0.72));
    latticePanel(b, [x0, x1, 0.22, sill], z, { full: true, glow });
    if (height - sill > 0.7) {
      b.use('lacquer', TINT.oxblood).boxAt((x0 + x1) / 2, sill, z, x1 - x0, 0.18, 0.2, { faces: 'ftd' });
      latticePanel(b, [x0, x1, sill + 0.18, height], z, { full: false, glow });
    }
  },
  /** 槛窗：下为砖石槛墙。 */
  window(b, x0, x1, height, z, { glow, sillLayer = 'ashlar' }) {
    const sill = Math.min(1.1, height * 0.3);
    b.use(sillLayer, TINT.pale).boxAt((x0 + x1) / 2, 0, z, x1 - x0, sill, 0.36, { faces: 'ft' });
    latticePanel(b, [x0, x1, sill, height], z, { full: false, glow });
  },
  wall(b, x0, x1, height, z, { tint = TINT.ivory }) {
    const sill = Math.min(1.1, height * 0.3);
    b.use('ashlar', TINT.pale).boxAt((x0 + x1) / 2, 0, z, x1 - x0, sill, 0.36, { faces: 'ft' });
    b.use('plaster', tint).quad([x0, sill, z], [x1, sill, z], [x1, height, z], [x0, height, z]);
  },
  open() {},
};

/**
 * 一层屋身的立面：柱列、额枋、斗拱与开间填充。
 * bays 为各边开间数（数组按边循环），infill(edgeIndex, bay, bays) 返回填充类型。
 * recess 让门窗后退成廊。返回屋顶的承托点：斗拱顶面高度 y 与外挑距离 reach。
 */
export function storey(b, plan, {
  y = 0, height, radius, bays, infill = () => 'door', detail, recess = 0.12, brackets = { tiers: 2, scale: 1, gap: 1.9 },
  beam = 0.62, tint = TINT.vermilion, glow = 0.8, base = true, columns = true,
}) {
  const bandHeight = brackets ? 0.16 + bracketHeight(brackets) : 0;
  plan.forEach((edge, e) => {
    const count = bays[e % bays.length];
    const lines = bayLines(edge.half, count);
    b.facing(edge, y, () => {
      if (columns) lines.slice(0, -1).forEach((x) => column(b, x, 0, height, radius, { detail, tint, base }));
      for (let i = 0; i < count; i++) {
        const [x0, x1] = [lines[i] + radius * 0.8, lines[i + 1] - radius * 0.8];
        // 大、小额枋与雀替
        const w = x1 - x0;
        b.use('paint');
        b.boxAt((x0 + x1) / 2, height - beam, 0, w, beam, radius * 1.1, { faces: 'fb', uv: paintStrip(i % 2 ? 'lintel' : 'beam') });
        b.boxAt((x0 + x1) / 2, height - beam, 0, w, beam, radius * 1.1, { faces: 'd', uv: block(1) });
        if (detail === 0 && w > 1.6) {
          for (const s of [-1, 1]) {
            b.at(s < 0 ? x0 : x1, height - beam, 0, () => {
              const wing = [[0, 0], [0, -0.62], [0.12 * -s, -0.56], [0.3 * -s, -0.3], [0.78 * -s, -0.1], [0.84 * -s, 0]];
              b.use('carved', TINT.jade).extrude(s < 0 ? wing : [...wing].reverse(), 0.12);
            });
          }
        }
        const type = infill(e, i, count);
        const top = height - beam;
        // 后退成廊时，内墙两端随之收短以免穿出转角
        const trim = recess > 1 ? recess * edge.cut : 0;
        const a = Math.max(x0, -edge.half + trim);
        const c = Math.min(x1, edge.half - trim);
        if (c - a > 0.4) INFILL[type](b, recess > 1 ? a - (i ? radius * 0.8 : 0) : a, recess > 1 ? c + (i < count - 1 ? radius * 0.8 : 0) : c, top, -recess, { glow });
        if (detail === 0 && type !== 'open' && recess <= 1) {
          b.use('lacquer', TINT.oxblood);
          for (const x of [x0, x1]) b.boxAt(x, 0, -recess, 0.16, top, 0.2, { faces: 'flr' });
        }
      }
      if (!brackets) return;
      const full = edge.half * 2 + radius * 2;
      b.use('paint').boxAt(0, height, 0, full, 0.16, radius * 2.1, { faces: 'ftd', uv: paintStrip('floral', Math.max(1, Math.round(full / 4))) });
      b.use('lacquer', TINT.oxblood).quad([-edge.half, height + 0.16, -0.02], [edge.half, height + 0.16, -0.02], [edge.half, height + bandHeight, -0.02], [-edge.half, height + bandHeight, -0.02]);
      if (detail === 2) return;
      let index = e;
      for (let i = 0; i < count; i++) {
        const span = lines[i + 1] - lines[i];
        const sets = Math.max(1, Math.round(span / brackets.gap));
        for (let k = 0; k < sets; k++) bracketSet(b, lines[i] + (span * k) / sets, height + 0.16, { ...brackets, detail, hue: index++ % 2 });
      }
    });
  });
  return { y: y + height + bandHeight, reach: brackets ? brackets.tiers * 0.34 * brackets.scale : 0 };
}

/** 平座：挑出的楼板、下承斗拱、外缘栏杆。plan 为屋身轮廓，reach 为挑出深度。 */
export function balcony(b, plan, { y, reach, thickness = 0.36, detail, tint = TINT.vermilion, rail = 1.05, gaps = () => null }) {
  plan.forEach((edge, e) => {
    const half = edge.half + edge.cut * reach;
    b.facing(edge, y, () => {
      const inner = edge.half;
      b.use('wood', TINT.timber);
      b.quad([-half, 0, reach], [half, 0, reach], [inner, 0, 0], [-inner, 0, 0]);
      b.use('paint');
      b.quad([-half, -thickness, reach], [half, -thickness, reach], [half, 0, reach], [-half, 0, reach], paintStrip('fret', Math.max(1, Math.round(half / 2))));
      b.use('lacquer', TINT.oxblood).quad([-inner, -thickness, 0], [inner, -thickness, 0], [half, -thickness, reach], [-half, -thickness, reach]);
      handrail(b, [[-half + 0.12, half - 0.12]], reach - 0.12, { height: rail, detail, tint, gap: gaps(e) });
    });
  });
}

/** 一段木栏杆：望柱 + 镂空栏板。spans 为沿 x 的区间，gap 为需要留空的区间。 */
export function handrail(b, spans, z, { height = 1.05, detail, tint = TINT.vermilion, gap = null, pitch = 2.2 }) {
  for (const [from, to] of gap ? spans.flatMap(([a, c]) => [[a, gap[0]], [gap[1], c]]) : spans) {
    const length = to - from;
    if (length < 0.3) continue;
    const count = Math.max(1, Math.round(length / pitch));
    b.use('railing', tint).quad([from, 0, z], [to, 0, z], [to, height, z], [from, height, z], [0, 0, count, 1]);
    if (detail === 2) continue;
    b.use('lacquer', tint);
    for (let i = 0; i <= count; i++) {
      const x = from + (length * i) / count;
      b.boxAt(x, 0, z, 0.15, height + 0.16, 0.15, { faces: 'fblrt' });
    }
    b.boxAt((from + to) / 2, height - 0.04, z, length, 0.1, 0.13, { faces: 'fbtd' });
  }
}

/** 灯笼，挂点在原点，向下垂。 */
export function lantern(b, size = 1, detail = 0, tint = TINT.lantern) {
  const segments = [14, 8, 5][detail];
  b.at(0, -1.45 * size, 0, () => {
    b.use('fabric', tint, { glow: 1, sway: 0.4 }).lathe([[0.2, 0.2], [0.42, 0.36], [0.5, 0.62], [0.42, 0.88], [0.2, 1.04]], segments);
    b.use('gold', TINT.white, { sway: 0.4 }).lathe([[0.2, 1.04], [0.24, 1.08], [0.16, 1.16], [0.02, 1.2], [0.02, 1.45]], segments);
    b.lathe([[0, 0.08], [0.2, 0.14], [0.22, 0.2]], segments);
    if (detail < 2) b.use('fabric', TINT.crimson, { sway: 0.8 }).lathe([[0.07, -0.42], [0.04, 0.08]], 6);
  }, 0, size);
}
