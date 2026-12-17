/**
 * 实景截图：node tools/shots.mjs [视角…] [--time dawn] [--clock 30] [--quality high] [--out shots] [--frames 24] [--gpu intel]
 * 视角可为观景点名称、下列补充机位，或 "@x,y,z/tx,ty,tz/fov" 形式的任意机位；clock 为世界时钟的秒数。需先运行 npm run dev。
 * --eval 在截图前于页面中执行一段脚本，其结果（若有）打印出来。
 */
import { mkdir } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { VIEWPOINTS } from '../src/config/viewpoints.js';
import { openPage } from './lib/chrome.mjs';

const VIEWS = {
  ...Object.fromEntries(VIEWPOINTS.map(({ id, position, target, fov }) => [id, [position, target, fov]])),
  front: [[0, 170, 900], [0, 220, 0], 35],
  east: [[1000, 240, 160], [0, 200, 0], 35],
  north: [[160, 260, -1050], [0, 200, 0], 35],
  west: [[-1020, 260, -60], [0, 200, 0], 35],
  top: [[0, 1500, 500], [0, 0, 20], 40],
  axis: [[60, 120, 420], [0, 170, -60], 45],
  floater: [[-520, 330, 420], [-352, 320, 176], 40],
  rock: [[-150, 150, 215], [-226, 150, 158], 45],
  sea: [[330, 12, 560], [40, 120, 0], 45],
};

const parseView = (name) => {
  if (VIEWS[name]) return VIEWS[name];
  const [position, target, fov = '45'] = name.slice(1).split('/');
  return [position.split(',').map(Number), target.split(',').map(Number), Number(fov)];
};
const { values: args, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    time: { type: 'string', default: 'dawn' },
    clock: { type: 'string' },
    quality: { type: 'string', default: 'high' },
    out: { type: 'string', default: 'shots' },
    frames: { type: 'string', default: '24' },
    size: { type: 'string', default: '1600x900' },
    url: { type: 'string', default: 'http://127.0.0.1:5173/' },
    gpu: { type: 'string', default: 'NVIDIA|Radeon RX|Arc' },
    tag: { type: 'string', default: '' },
    eval: { type: 'string' },
  },
});
const names = positionals.length ? positionals : ['hero'];
const [width, height] = args.size.split('x').map(Number);
await mkdir(args.out, { recursive: true });

const { browser, page } = await openPage(`${args.url}?manual&quality=${args.quality}`, { width, height, gpu: new RegExp(args.gpu, 'i') });
try {
  await page.waitForFunction(() => document.documentElement.dataset.ready === 'true', null, { timeout: 120000 });
  for (const time of args.time.split(',')) {
    await page.evaluate((t) => (window.app.time === t ? null : window.app.setTime(t)), time);
    const result = args.eval && (await page.evaluate(args.eval));
    if (result !== undefined) console.log(result);
    for (const [index, name] of names.entries()) {
      const ms = await page.evaluate(
        async ([view, frames, clock]) => {
          const { app } = window;
          if (clock) app.clock = clock;
          const [position, target, fov] = view;
          app.camera.position.set(...position);
          app.target.set(...target);
          app.camera.lookAt(app.target);
          app.camera.fov = fov;
          app.pipeline.resetHistory = true;
          for (let i = 0; i < frames; i++) {
            app.frame(1 / 60);
            await new Promise((r) => setTimeout(r, 0));
          }
          const gl = app.renderer.getContext();
          const pixel = new Uint8Array(4);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          const start = performance.now();
          for (let i = 0; i < 10; i++) {
            app.frame(1 / 60);
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          }
          return (performance.now() - start) / 10;
        },
        [parseView(name), Number(args.frames), Number(args.clock ?? 0)],
      );
      const png = await page.evaluate(() => {
        window.app.frame(1 / 60);
        return document.querySelector('#scene').toDataURL('image/png');
      });
      const label = VIEWS[name] ? name : `view${index}`;
      const file = `${args.out}/${label}-${time}${args.tag}.jpg`;
      await sharp(Buffer.from(png.split(',')[1], 'base64')).jpeg({ quality: 88 }).toFile(file);
      console.log(`${file}  ${ms.toFixed(1)} ms/帧`);
    }
  }
} finally {
  await browser.close();
}
