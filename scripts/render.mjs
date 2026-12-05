import { spawn, execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { access, copyFile, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, promisify } from 'node:util';

const { values } = parseArgs({ options: {
  html: { type: 'string' },
  out: { type: 'string' },
  aspect: { type: 'string', default: '16x9' },
  fps: { type: 'string', default: '30' },
  chrome: { type: 'string' },
  playwright: { type: 'string' },
  ffmpeg: { type: 'string' },
  ffprobe: { type: 'string' },
  times: { type: 'string' },
  overwrite: { type: 'boolean' },
} });

if (!values.html || !values.out) {
  console.error('用法  node scripts/render.mjs --html film.html --out film.mp4 [--aspect 9x16] [--fps 24]');
  process.exit(2);
}
if (!['16x9', '9x16'].includes(values.aspect)) throw new Error('画幅应为 16x9 或 9x16');
if (!['24', '30'].includes(values.fps)) throw new Error('帧率应为 24 或 30');

const fps = Number(values.fps);
const portrait = values.aspect === '9x16';
const viewport = { width: portrait ? 1080 : 1920, height: portrait ? 1920 : 1080 };
const out = resolve(values.out);
const exists = path => access(path).then(() => true, () => false);
const html = resolve(values.html);
const stills = values.times !== undefined;
if (!stills && !out.toLowerCase().endsWith('.mp4')) throw new Error('视频输出路径应以 .mp4 结尾');
if (!stills && !values.overwrite && await exists(out)) throw new Error('输出已存在 ' + out);
if (!await exists(html)) throw new Error('找不到离线 HTML ' + html);

async function browserPath() {
  if (values.chrome) return resolve(values.chrome);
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

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require(values.playwright ? resolve(values.playwright) : 'playwright'));
} catch (error) {
  throw new Error('找不到 Playwright，请用 --playwright 指定已安装的包目录', { cause: error });
}
const browser = await chromium.launch({ executablePath: await browserPath(), headless: true });
const run = promisify(execFile);
const ffmpeg = values.ffmpeg || 'ffmpeg';

async function verifyVideo(path, frameCount) {
  const sibling = resolve(dirname(ffmpeg), process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe');
  const ffprobe = values.ffprobe || (values.ffmpeg && await exists(sibling) ? sibling : 'ffprobe');
  const result = await run(ffprobe, ['-v', 'error', '-show_streams', '-of', 'json', path], { windowsHide: true });
  const streams = JSON.parse(result.stdout).streams;
  const [stream] = streams;
  if (streams.length !== 1 || stream.codec_name !== 'h264' || stream.pix_fmt !== 'yuv420p' ||
    stream.width !== viewport.width || stream.height !== viewport.height ||
    stream.avg_frame_rate !== fps + '/1' || Number(stream.nb_frames) !== frameCount) {
    throw new Error('输出视频规格与任务不一致 ' + JSON.stringify(streams));
  }
  await run(ffmpeg, ['-v', 'error', '-xerror', '-i', path, '-f', 'null', '-'], { windowsHide: true });
}

async function video(frameAt, duration) {
  await mkdir(dirname(out), { recursive: true });
  const staging = out + '.' + randomUUID() + '.partial.mp4';
  const encoder = spawn(ffmpeg, [
    '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', 'pipe:0',
    '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'fast',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,setsar=1',
    '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-movflags', '+faststart', staging,
  ], { stdio: ['pipe', 'ignore', 'inherit'], windowsHide: true });
  let failure;
  encoder.on('error', error => { failure = error; });
  encoder.stdin.on('error', error => { failure ??= error; });
  const done = new Promise(resolve => encoder.once('close', resolve));
  try {
    const count = Math.ceil(duration * fps - 1e-8);
    for (let n = 0; n < count; n++) {
      if (failure) throw failure;
      const png = await frameAt(n / fps);
      await new Promise((resolve, reject) => {
        encoder.stdin.write(png, error => error ? reject(error) : resolve());
      });
      if ((n + 1) % (5 * fps) === 0 || n + 1 === count) console.log(`${n + 1}/${count} 帧`);
    }
    encoder.stdin.end();
    if (await done !== 0 || failure) throw failure || new Error('FFmpeg 编码失败');
    await verifyVideo(staging, count);
    if (values.overwrite) await rename(staging, out);
    else await copyFile(staging, out, constants.COPYFILE_EXCL);
    console.log(out);
  } finally {
    if (encoder.exitCode === null) encoder.kill();
    await done;
    await rm(staging, { force: true });
  }
}

try {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, offline: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error));
  const url = pathToFileURL(html);
  url.search = new URLSearchParams({ aspect: values.aspect, cap: '1', play: '0', fps: values.fps });
  await page.goto(url.href, { waitUntil: 'load' });
  const info = await page.evaluate(async () => {
    await document.fonts.ready;
    return { duration: window.__dur, size: window.__size, seek: typeof window.__seek };
  });
  if (errors.length) throw errors[0];
  if (!(Number.isFinite(info.duration) && info.duration > 0 && info.seek === 'function') ||
    info.size?.width !== viewport.width || info.size?.height !== viewport.height) {
    throw new Error('离线 HTML 未提供匹配画幅的逐帧播放接口');
  }
  const frameAt = async time => {
    await page.evaluate(seconds => window.__seek(seconds), time);
    if (errors.length) throw errors[0];
    return page.screenshot({ type: 'png', scale: 'css' });
  };

  if (stills) {
    const times = values.times.split(',').map(t => t.trim() === '' ? NaN : Number(t));
    if (times.some(t => !Number.isFinite(t) || t < 0 || t > info.duration)) {
      throw new Error('截帧时间应在 0 至 ' + info.duration + ' 秒之间');
    }
    await mkdir(out, { recursive: true });
    for (const [i, t] of times.entries()) {
      const name = String(i + 1).padStart(2, '0') + '_' + t.toFixed(3) + 's.png';
      await writeFile(join(out, name), await frameAt(t), { flag: values.overwrite ? 'w' : 'wx' });
      console.log(name);
    }
  } else {
    await video(frameAt, info.duration);
  }
} finally {
  await browser.close();
}
