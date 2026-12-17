/**
 * 一键游历：npm run play
 * 启动本地服务，并以独立窗口、独立显卡打开场景（双显卡笔记本的浏览器默认使用核显）。
 * 关闭该窗口即停止服务。附加参数原样交给浏览器，如 npm run play -- --start-fullscreen
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { adapterArgs } from './lib/chrome.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const { ProgramFiles, 'ProgramFiles(x86)': ProgramFilesX86, LOCALAPPDATA } = process.env;
const BROWSERS = {
  win32: [ProgramFiles, ProgramFilesX86, LOCALAPPDATA].filter(Boolean).flatMap((base) => [
    join(base, 'Google/Chrome/Application/chrome.exe'),
    join(base, 'Microsoft/Edge/Application/msedge.exe'),
  ]),
  darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'],
  linux: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/microsoft-edge'],
};

// 与 npm run dev 并存时自动另择端口
const server = await createServer({ root, server: { host: '127.0.0.1', strictPort: false } });
await server.listen();
const [url] = server.resolvedUrls.local;
const browser = BROWSERS[process.platform]?.find(existsSync);

if (!browser) console.log(`未找到 Chrome 或 Edge，请自行用浏览器打开 ${url}`);
else {
  console.log(`已在 ${url} 启动，关闭游历窗口即结束。`);
  const profile = join(tmpdir(), 'canming-tianjue', new URL(url).port);
  spawn(
    browser,
    [`--app=${url}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--start-maximized', ...adapterArgs(), ...process.argv.slice(2)],
    { stdio: 'ignore' },
  ).on('exit', () => process.exit());
}
