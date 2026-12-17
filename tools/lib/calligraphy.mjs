/** 书法字形：取自马善政楷体的轮廓，供匾额浮雕、碑刻、摩崖石刻与界面题字使用。 */
import { readFile } from 'node:fs/promises';
import opentype from 'opentype.js';
import subsetFont from 'subset-font';
import { ShapePath, ShapeUtils, Vector2 } from 'three';

const FONT = new URL('../../node_modules/@fontsource/ma-shan-zheng/files/ma-shan-zheng-chinese-simplified-400-normal.woff2', import.meta.url);
const CURVE_STEPS = 4;

/** 字库所缺之字，以同一字体的部件拼合：[取自何字, 轮廓序号, 横向偏移]。 */
const COMPOSED = { 玦: [['玖', [1], -0.02], ['抉', [0, 2], 0.03]] };
const components = (text) => [...text].flatMap((c) => COMPOSED[c]?.map(([source]) => source) ?? c).join('');

/** 去掉首尾重复点，并把绕向统一为指定方向。 */
function tidy(points, clockwise) {
  const loop = points.filter((p, i) => !p.equals(points[(i + 1) % points.length]));
  return ShapeUtils.isClockWise(loop) === clockwise ? loop : loop.reverse();
}

/**
 * 载入 text 用到的字形，返回 trace(text)：逐字给出 [{ outline, holes }]。
 * 字身边长为 1、中心在原点、y 轴向上；外廓逆时针，孔洞顺时针。
 */
export async function loadCalligraphy(text) {
  return createTracer(await openFont(text));
}

async function openFont(text) {
  const sfnt = await subsetFont(await readFile(FONT), components(text), { targetFormat: 'sfnt' });
  return opentype.parse(Uint8Array.from(sfnt).buffer);
}

function createTracer(font) {
  const traceGlyph = (char) => {
    const path = new ShapePath();
    const glyph = font.charToGlyph(char);
    for (const { type, x, y, x1, y1, x2, y2 } of glyph.path.commands) {
      if (type === 'M') path.moveTo(x, y);
      else if (type === 'L') path.lineTo(x, y);
      else if (type === 'Q') path.quadraticCurveTo(x1, y1, x, y);
      else if (type === 'C') path.bezierCurveTo(x1, y1, x2, y2, x, y);
    }
    const box = glyph.getBoundingBox();
    const center = new Vector2((box.x1 + box.x2) / 2, (box.y1 + box.y2) / 2);
    const normalize = (p) => p.clone().sub(center).divideScalar(font.unitsPerEm).toArray().map((c) => Number(c.toFixed(4)));
    return path.toShapes().map((shape) => {
      const { shape: outline, holes } = shape.extractPoints(CURVE_STEPS);
      return { outline: tidy(outline, false).map(normalize), holes: holes.map((hole) => tidy(hole, true).map(normalize)) };
    });
  };
  const compose = (parts) => parts.flatMap(([source, picks, shift]) => {
    const shapes = traceGlyph(source);
    const move = (loop) => loop.map(([x, y]) => [x + shift, y]);
    return picks.map((k) => ({ outline: move(shapes[k].outline), holes: shapes[k].holes.map(move) }));
  });
  return (line) => [...line].map((char) => (COMPOSED[char] ? compose(COMPOSED[char]) : traceGlyph(char)));
}

/** 生成含 text 全部字形的网页字体（woff2），所缺之字以拼合的轮廓补入。 */
export async function buildBrushFont(text) {
  const font = await openFont(text);
  const trace = createTracer(font);
  const { unitsPerEm, ascender, descender } = font;
  const middle = (ascender + descender) / 2;
  const composed = Object.keys(COMPOSED).filter((char) => text.includes(char)).map((char) => {
    const path = new opentype.Path();
    const [shapes] = trace(char);
    for (const loop of shapes.flatMap(({ outline, holes }) => [outline, ...holes])) {
      loop.forEach(([x, y], i) => path[i ? 'lineTo' : 'moveTo']((x + 0.5) * unitsPerEm, y * unitsPerEm + middle));
      path.close();
    }
    return new opentype.Glyph({ name: `composed${char.codePointAt(0)}`, unicode: char.codePointAt(0), advanceWidth: unitsPerEm, path });
  });
  const glyphs = [...Array.from({ length: font.glyphs.length }, (_, i) => Object.assign(font.glyphs.get(i), { name: i ? `glyph${i}` : '.notdef' })), ...composed];
  const merged = new opentype.Font({ familyName: 'Tianjue Brush', styleName: 'Regular', unitsPerEm, ascender, descender, glyphs });
  return subsetFont(Buffer.from(merged.toArrayBuffer()), text, { targetFormat: 'woff2' });
}