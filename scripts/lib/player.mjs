// 打开构建好的离线 HTML（采集模式），供 render.mjs 和 check.mjs 共用。
// 自动寻找 Playwright 与 Chrome；画面尺寸以页面报告的 window.__size 为准。
import { execFile } from 'node:child_process';
import { access } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const exists = path => access(path).then(() => true, () => false);
const require = createRequire(import.meta.url);

async function loadPlaywright(explicit) {
  const tries = [];
  if (explicit) tries.push(resolve(explicit));
  if (process.env.PLAYWRIGHT_PATH) tries.push(resolve(process.env.PLAYWRIGHT_PATH));
  tries.push('playwright');
  try {
    const { stdout } = await promisify(execFile)(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['root', '-g'], { windowsHide: true, shell: process.platform === 'win32' });
    tries.push(join(stdout.trim(), 'playwright'));
  } catch { /* npm 不可用时跳过 */ }
  for (const candidate of tries) {
    try { return require(candidate); } catch { /* 继续尝试 */ }
  }
  throw new Error('找不到 Playwright。安装：npm i -g playwright；或用 --playwright 指定包目录，或设置 PLAYWRIGHT_PATH');
}

async function chromePath(explicit) {
  if (explicit) return resolve(explicit);
  if (process.env.CHROME) return process.env.CHROME;
  const candidates = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA]
    .filter(Boolean).flatMap(base => [
      join(base, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      join(base, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    ]);
  candidates.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser');
  for (const path of candidates) if (await exists(path)) return path;
  return undefined;
}

export async function openPlayer(htmlPath, { aspect, fps = 30, chrome, playwright } = {}) {
  const html = resolve(htmlPath);
  if (!await exists(html)) throw new Error('找不到离线 HTML ' + html);
  const { chromium } = await loadPlaywright(playwright);
  const browser = await chromium.launch({ executablePath: await chromePath(chrome), headless: true });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1, offline: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error));
  const url = pathToFileURL(html);
  url.search = new URLSearchParams({ ...(aspect ? { aspect } : {}), cap: '1', play: '0', fps: String(fps) });
  const load = async () => {
    await page.goto(url.href, { waitUntil: 'load' });
    return page.evaluate(async () => {
      await document.fonts.ready;
      return { duration: window.__dur, size: window.__size, seek: typeof window.__seek };
    });
  };
  let info = await load();
  if (errors.length) { await browser.close(); throw errors[0]; }
  if (!(Number.isFinite(info.duration) && info.duration > 0 && info.seek === 'function')) {
    await browser.close();
    throw new Error('离线 HTML 未提供逐帧播放接口，请先用 build.mjs 构建');
  }
  if (info.size.width !== 1080 || info.size.height !== 1920) {
    await page.setViewportSize({ width: info.size.width, height: info.size.height });
    info = await load();
  }
  const seek = async time => {
    await page.evaluate(seconds => window.__seek(seconds), time);
    if (errors.length) throw errors[0];
  };
  return {
    browser, page, info, errors, seek,
    screenshot: (time, type = 'png') => seek(time).then(() => page.screenshot({ type, quality: type === 'jpeg' ? 70 : undefined, scale: 'css' })),
    close: () => browser.close(),
  };
}
