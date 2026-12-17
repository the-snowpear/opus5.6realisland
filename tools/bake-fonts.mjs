/**
 * 烘焙界面字体：node tools/bake-fonts.mjs
 * 收集界面与配置中出现的全部文字，生成仅含所需字形的书法体（马善政楷体）与宋体（思源宋体），并附上许可全文。
 * 修改界面文案后需重新运行。
 */
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import subsetFont from 'subset-font';
import { buildBrushFont } from './lib/calligraphy.mjs';

const root = new URL('../', import.meta.url);
const SOURCES = ['index.html', 'src/main.js', 'src/ui/', 'src/config/', 'src/camera/'];
const FONTSOURCE = new URL('node_modules/@fontsource/', root);
const SERIF = 'noto-serif-sc/files/noto-serif-sc-chinese-simplified';
const ASCII = String.fromCharCode(...Array.from({ length: 95 }, (_, i) => 32 + i));

async function readSources(path) {
  const url = new URL(path, root);
  if (!path.endsWith('/')) return readFile(url, 'utf8');
  const files = (await readdir(url)).filter((name) => /\.(js|html)$/.test(name));
  return (await Promise.all(files.map((name) => readFile(new URL(name, url), 'utf8')))).join('');
}

const text = (await Promise.all(SOURCES.map(readSources))).join('').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const characters = [...new Set([...ASCII, ...text])].filter((c) => c >= ' ').join('');
const output = new URL('public/assets/fonts/', root);
await mkdir(output, { recursive: true });
const write = async (name, data) => {
  await writeFile(new URL(name, output), data);
  console.log(`${name}  ${(data.length / 1024).toFixed(0)} KB`);
};
console.log(`收录 ${[...characters].length} 字`);
await write('brush.woff2', await buildBrushFont(characters));
for (const weight of [400, 600]) {
  await write(`serif-${weight}.woff2`, await subsetFont(await readFile(new URL(`${SERIF}-${weight}-normal.woff2`, FONTSOURCE)), characters, { targetFormat: 'woff2' }));
}
for (const family of ['ma-shan-zheng', 'noto-serif-sc']) {
  await copyFile(new URL(`${family}/LICENSE`, FONTSOURCE), new URL(`LICENSE-${family}.txt`, output));
}
