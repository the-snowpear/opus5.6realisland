import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';

export const DISCRETE_GPU = /NVIDIA|Radeon RX|Arc\S* [AB]\d/i;

/**
 * 双显卡机器上 Chrome 默认落在核显。LUID 每次开机都会变化，
 * 因此从注册表现查独显的 LUID 并显式指定；其他平台沿用默认适配器。
 */
export function adapterArgs(preferred = DISCRETE_GPU) {
  if (process.platform !== 'win32' || !preferred) return [];
  const script =
    "Get-ChildItem 'HKLM:\\SOFTWARE\\Microsoft\\DirectX' | ForEach-Object { $p = Get-ItemProperty $_.PSPath; if ($p.Description) { \"$([uint64]$p.AdapterLuid)|$($p.Description)\" } }";
  const lines = execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' }).split(/\r?\n/);
  const match = lines.map((l) => l.split('|')).find(([, name]) => name && preferred.test(name));
  if (!match) return [];
  const luid = BigInt(match[0]);
  return [`--use-adapter-luid=${luid >> 32n},${luid & 0xffffffffn}`];
}

export async function openPage(url, { width = 1600, height = 900, gpu = DISCRETE_GPU, scale = 1 } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: adapterArgs(gpu) });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  const seen = new Set();
  page.on('console', (m) => {
    const text = `[${m.type()}] ${m.text().slice(0, 1600)}`;
    if (!['error', 'warning'].includes(m.type()) || seen.has(text)) return;
    seen.add(text);
    console.log(text);
  });
  page.on('pageerror', (e) => console.log(`[pageerror] ${e.stack ?? e.message}`));
  await page.goto(url, { waitUntil: 'load' });
  return { browser, page };
}
