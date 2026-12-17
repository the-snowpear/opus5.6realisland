/** 用 SVG 绘制纹样，再栅格化为可逐像素读取的图层。画布统一为 1024×1024，y 轴朝下。 */
import sharp from 'sharp';

export const CANVAS = 1024;

/** 返回 (u, v) → [r, g, b]，分量为 0..1 的原始编码值。 */
export async function rasterize(size, body, { blur = 0, background = '#000' } = {}) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${CANVAS} ${CANVAS}"><rect width="100%" height="100%" fill="${background}"/>${body}</svg>`;
  const image = sharp(Buffer.from(svg)).removeAlpha();
  const { data } = await (blur ? image.blur(blur) : image).raw().toBuffer({ resolveWithObject: true });
  const index = (t) => Math.min(size - 1, Math.max(0, Math.floor(t * size)));
  return (u, v) => {
    const o = (index(1 - v) * size + index(u)) * 3;
    return [data[o] / 255, data[o + 1] / 255, data[o + 2] / 255];
  };
}

/** 重复绘制到相邻画幅，使跨边界的纹样无缝衔接。 */
export function tiled(body) {
  const copies = [];
  for (const y of [-CANVAS, 0, CANVAS]) {
    for (const x of [-CANVAS, 0, CANVAS]) copies.push(`<g transform="translate(${x} ${y})">${body}</g>`);
  }
  return copies.join('');
}

/** 由外向内卷曲的涡线。 */
export function spiral(cx, cy, radius, turns, start, direction = 1) {
  const steps = Math.ceil(turns * 18);
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const r = radius * (1 - t * 0.86);
    const a = start + direction * t * turns * Math.PI * 2;
    return `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
  });
  return `M${points.join('L')}`;
}

/** 祥云：三枚云头相连，拖一条飘尾。 */
export function auspiciousCloud(x, y, size, flip = 1) {
  const s = size;
  const at = (dx, dy) => [x + dx * s * flip, y + dy * s];
  const [ax, ay] = at(-0.46, 0.06);
  const [bx, by] = at(0, -0.16);
  const [cx, cy] = at(0.46, 0.06);
  const [tx, ty] = at(1.15, 0.36);
  const [mx, my] = at(0.78, 0.4);
  const [lx, ly] = at(-0.74, 0.3);
  return [
    spiral(ax, ay, s * 0.27, 1.5, Math.PI * (flip > 0 ? 0.5 : 0.5), flip),
    spiral(bx, by, s * 0.33, 1.6, Math.PI * 0.5, flip),
    spiral(cx, cy, s * 0.27, 1.5, Math.PI * 0.5, -flip),
    `M${lx} ${ly}Q${x} ${y + s * 0.5} ${mx} ${my}T${tx} ${ty}`,
  ].join('');
}

export const stroke = (d, width, color = '#fff') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const rect = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
export const circle = (x, y, r, fill, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
