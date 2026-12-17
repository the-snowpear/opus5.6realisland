/** 烘焙摩崖石刻字形图集：node tools/bake-inscriptions.mjs。灰度近似有向距离，0.5 为笔画边缘。 */
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { INSCRIPTIONS, INSCRIPTION_GRID } from '../src/config/inscriptions.js';
import { loadCalligraphy } from './lib/calligraphy.mjs';

const CELL = 512;
const FILL = 0.9;
const SOFTNESS = 7;
const [columns, rows] = INSCRIPTION_GRID;
const output = fileURLToPath(new URL('../public/assets/textures/inscriptions.webp', import.meta.url));

const text = INSCRIPTIONS.map((i) => i.text).join('');
const trace = await loadCalligraphy(text);
const glyphs = trace(text).map((shapes, i) => {
  const [cx, cy] = [(i % columns) + 0.5, Math.floor(i / columns) + 0.5];
  const loop = (points) => `M${points.map(([x, y]) => `${((cx + x * FILL) * CELL).toFixed(1)} ${((cy - y * FILL) * CELL).toFixed(1)}`).join('L')}Z`;
  return `<path fill="#fff" fill-rule="evenodd" d="${shapes.flatMap(({ outline, holes }) => [outline, ...holes]).map(loop).join('')}"/>`;
});
const [width, height] = [columns * CELL, rows * CELL];
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%"/>${glyphs.join('')}</svg>`;
const { size } = await sharp(Buffer.from(svg)).blur(SOFTNESS).webp({ quality: 88 }).toFile(output);
console.log(`石刻 ${[...text].length} 字，${(size / 1024).toFixed(0)} KB`);