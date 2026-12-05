import { spawn, execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { access, copyFile, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { mixToWav } from './lib/audio.mjs';
import { openPlayer } from './lib/player.mjs';
import { parseArgs, promisify } from 'node:util';

const { values } = parseArgs({ options: {
  html: { type: 'string' },
  out: { type: 'string' },
  aspect: { type: 'string' },
  mute: { type: 'boolean' },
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
if (values.aspect && !['16x9', '9x16'].includes(values.aspect)) throw new Error('画幅应为 16x9 或 9x16');
if (!['24', '30'].includes(values.fps)) throw new Error('帧率应为 24 或 30');

const fps = Number(values.fps);
let viewport;
const out = resolve(values.out);
const exists = path => access(path).then(() => true, () => false);
const html = resolve(values.html);
const stills = values.times !== undefined;
if (!stills && !out.toLowerCase().endsWith('.mp4')) throw new Error('视频输出路径应以 .mp4 结尾');
if (!stills && !values.overwrite && await exists(out)) throw new Error('输出已存在 ' + out);
if (!await exists(html)) throw new Error('找不到离线 HTML ' + html);

const run = promisify(execFile);
const ffmpeg = values.ffmpeg || 'ffmpeg';

async function verifyVideo(path, frameCount) {
  const sibling = resolve(dirname(ffmpeg), process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe');
  const ffprobe = values.ffprobe || (values.ffmpeg && await exists(sibling) ? sibling : 'ffprobe');
  const result = await run(ffprobe, ['-v', 'error', '-show_streams', '-of', 'json', path], { windowsHide: true });
  const streams = JSON.parse(result.stdout).streams;
  const stream = streams.find(item => item.codec_type === 'video');
  const audio = streams.filter(item => item.codec_type === 'audio');
  if (!stream || audio.length > 1 || stream.codec_name !== 'h264' || stream.pix_fmt !== 'yuv420p' ||
    stream.width !== viewport.width || stream.height !== viewport.height ||
    stream.avg_frame_rate !== fps + '/1' || Number(stream.nb_frames) !== frameCount) {
    throw new Error('输出视频规格与任务不一致 ' + JSON.stringify(streams));
  }
  await run(ffmpeg, ['-v', 'error', '-xerror', '-i', path, '-f', 'null', '-'], { windowsHide: true });
}

async function video(frameAt, duration, cues) {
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
    if (cues.length && !values.mute) {
      const wav = staging + '.wav', muxed = staging + '.mux.mp4';
      await mixToWav(cues, duration, wav);
      await run(ffmpeg, ['-v', 'error', '-y', '-i', staging, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
        '-shortest', '-movflags', '+faststart', muxed], { windowsHide: true });
      await rename(muxed, staging);
      await rm(wav, { force: true });
      console.log(`已混入 ${cues.length} 个音效`);
    } else if (!cues.length) console.log('提示：片中没有 sfx()/bed() 音效登记，输出为静音视频');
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

const player = await openPlayer(html, { aspect: values.aspect, fps, chrome: values.chrome, playwright: values.playwright });
try {
  const { info, page } = player;
  viewport = { width: info.size.width, height: info.size.height };
  const frameAt = time => player.screenshot(time);
  const cues = await page.evaluate(() => window.__cues || []);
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
    await video(frameAt, info.duration, cues);
  }
} finally {
  await player.close();
}
