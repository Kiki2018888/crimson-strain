// 自动质检：把《01 分镜规范》第 6 节和《02 动画规范》第 7 节的清单变成可执行检查。
//   node scripts/check.mjs --html film.html [--out qa]
// 产出 qa/sheet.png（每场 3 帧联系表）与 qa/report.md。有「错误」时退出码 1；「提醒」需要人看一眼再决定。
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { openPlayer } from './lib/player.mjs';

const { values } = parseArgs({ options: {
  html: { type: 'string' }, script: { type: 'string' }, out: { type: 'string', default: 'qa' }, step: { type: 'string', default: '0.25' },
  chrome: { type: 'string' }, playwright: { type: 'string' },
} });
if (!values.html) {
  console.error('用法  node scripts/check.mjs --html film.html [--script script.yaml] [--out qa] [--step 0.25]');
  process.exit(2);
}
const out = resolve(values.out);
await mkdir(out, { recursive: true });

const player = await openPlayer(values.html, { chrome: values.chrome, playwright: values.playwright });
const issues = [];
const error = (at, scene, msg) => issues.push({ level: '错误', at, scene, msg });
const warn = (at, scene, msg) => issues.push({ level: '提醒', at, scene, msg });

try {
  const { page, info } = player;
  const meta = await page.evaluate(() => ({ touches: window.__touches || [], scenes: window.__scenes, subs: window.__subs, cues: window.__cues, format: window.__format }));
  if (!meta.scenes) throw new Error('这个 HTML 不是用 --kit 构建的动画套件片子；check.mjs 只检查动画套件');
  const { scenes, subs, cues, format } = meta;
  const { w: W, h: H, safe } = format;
  const sceneAt = at => scenes.find(s => at >= s.start && at < s.start + s.dur) || scenes[scenes.length - 1];

  // —— 一、静态检查：时长、字幕、声音 ——
  for (const s of scenes) {
    if (s.dur < 3) warn(s.start, s.name, `场景只有 ${s.dur} 秒，规范为 5–11 秒（片头冷开场可 3–5 秒）`);
    if (s.dur > 11) warn(s.start, s.name, `场景 ${s.dur} 秒，超过 11 秒，拆成两场或加一个事件`);
    const own = cues.filter(c => c.sceneName === s.name);
    if (!own.length) error(s.start, s.name, '这一场没有任何声音：每场开头要有氛围底（bed），每个可见动作配一个 sfx');
    else if (!own.some(c => c.bed)) warn(s.start, s.name, '这一场没有氛围底，用 bed(场景, \'drone\' / \'pad_hope\' / \'city\' …)');
  }
  const sorted = [...subs].sort((a, b) => a.at - b.at);
  sorted.forEach((s, i) => {
    const lines = s.line.split('\n');
    const chars = Array.from(s.line.replace(/\n/g, '')).length;
    if (lines.length > 2) error(s.at, s.sceneName, `字幕「${s.line}」超过 2 行`);
    if (lines.some(l => Array.from(l).length > 14)) error(s.at, s.sceneName, `字幕「${s.line}」有一行超过 14 字，用 \\n 换行`);
    const need = Math.max(2.5, chars * .22 + 1.2);
    if (s.until - s.at < need - .01) warn(s.at, s.sceneName, `字幕「${s.line}」只显示 ${(s.until - s.at).toFixed(1)} 秒，至少 ${need.toFixed(1)} 秒`);
    const next = sorted[i + 1];
    if (next && next.at < s.until + .3) error(next.at, next.sceneName, `两句字幕间隔不足 0.3 秒或重叠`);
  });
  if (subs.length > Math.ceil(info.duration / 60 * 8)) warn(0, '', `台词 ${subs.length} 句，60 秒短片建议 5–8 句，其余交给画面`);

  // —— 分镜 ↔ 动画：分镜里写了 contact 的动作，film.js 必须用 touch() 登记 ——
  if (values.script) {
    const yaml = await readFile(values.script, 'utf8');
    const blocks = yaml.split(/\n\s*- id:\s*/).slice(1).map(b => ({ id: b.split(/\s/)[0], contacts: (b.match(/\bcontact:/g) || []).length }));
    for (const b of blocks) {
      if (!scenes.some(s => s.name === b.id)) { warn(0, b.id, `分镜里的场景 ${b.id} 在 film.js 里不存在（场景 id 要一致）`); continue; }
      const have = meta.touches.filter(k => k.sceneName === b.id).length;
      if (have < b.contacts) error(scenes.find(s => s.name === b.id).start, b.id, `分镜写了 ${b.contacts} 处接触（contact），film.js 只用 touch() 登记了 ${have} 处：每处接触都要登记，才能自动检查手到底碰没碰到`);
    }
  } else if (!meta.touches.length) {
    warn(0, '', '没有传 --script，也没有任何 touch() 登记：片中如有伸手、抓、按、递交，请登记接触');
  }

  // —— 二、逐帧检查 ——
  const step = Number(values.step);
  const samples = [];
  for (let at = 0; at < info.duration - 1e-3; at += step) {
    await player.seek(at);
    const r = await page.evaluate(() => window.__inspect());
    const jpg = await page.screenshot({ type: 'jpeg', quality: 60, scale: 'css' });
    const stats = await page.evaluate(async b64 => {
      const img = new Image();
      img.src = 'data:image/jpeg;base64,' + b64;
      await img.decode();
      const c = document.createElement('canvas');
      const tw = 96, th = Math.round(96 * img.height / img.width);
      c.width = tw; c.height = th;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0, tw, th);
      const d = g.getImageData(0, 0, tw, th).data;
      const gray = [];
      let serum = 0, blue = 0, red = 0;
      for (let i = 0; i < d.length; i += 4) {
        const [R, G, B] = [d[i], d[i + 1], d[i + 2]];
        gray.push((R + G + B) / 3);
        if (G > 150 && B > 140 && R < 110 && Math.abs(G - B) < 45) serum++;
        else if (B > 150 && B > R + 60 && B > G + 20) blue++;
        else if (R > 150 && R > G + 90 && R > B + 70) red++;
      }
      const n = d.length / 4;
      return { gray, serum: serum / n, blue: blue / n, red: red / n };
    }, jpg.toString('base64'));
    samples.push({ at, r, stats, scene: sceneAt(at) });
  }

  for (const { at, r, stats, scene } of samples) {
    const name = scene.name;
    const local = at - scene.start;
    if (local < .15 || scene.start + scene.dur - at < .15) continue;
    for (const c of r.chars) {
      if (!c.head) continue;
      const [x, y, w, h] = c.head;
      const cx = x + w / 2, cy = y + h / 2;
      if (cx < 0 || cx > W || cy < 0 || cy > H) continue;
      if (cy > safe.subtitle[0] && cy < safe.subtitle[1]) warn(at, name, `${c.label} 的脸落在字幕区（y ${safe.subtitle.join('–')}），抬高 feet_y 或改景别`);
      else if (cy >= safe.platformBottom) warn(at, name, `${c.label} 的脸在底部平台遮挡区`);
      if (safe.rightButtons && cx > safe.rightButtons.x && cy > safe.rightButtons.y[0] && cy < safe.rightButtons.y[1]) warn(at, name, `${c.label} 的脸在右侧按钮区`);
      for (const [ox, oy, ow, oh] of r.overlays || []) {
        if (x < ox + ow && x + w > ox && y < oy + oh && y + h > oy) error(at, name, `档案卡 / 标题卡挡住了 ${c.label} 的脸：改卡片的 top / x / w，或移动人物`);
      }
      if (r.sub) {
        const [sx, sy, sw, sh] = r.sub;
        if (x < sx + sw && x + w > sx && y < sy + sh && y + h > sy) error(at, name, `字幕压住了 ${c.label} 的脸`);
      }
    }
    for (const k of r.contacts || []) {
      if (k.gap > k.tol) error(at, name, `${k.label} 的 ${k.anchor} 没碰到目标（差 ${Math.round(k.gap)}px）：用 standFor() 算站位、reachArm() 算角度，不要画更长的手臂`);
    }
    for (const a of r.armAngles || []) {
      if (Math.abs(a.deg) > 40) error(at, name, `${a.label} 的${a.side}臂整条转了 ${Math.round(a.deg)}°（上限 40°），会像木偶、露出肩部接缝：走近目标、降低目标高度，或切手部特写 handInsert()`);
    }
    if (stats.serum > .045) warn(at, name, `青色（serum）面积 ${(stats.serum * 100).toFixed(1)}%：青色只给解药 / 免疫，每场最多一处`);
    if (stats.red > .02 && stats.blue > .02) warn(at, name, `同一画面红、蓝阵营色都很多（红 ${(stats.red * 100).toFixed(1)}%、蓝 ${(stats.blue * 100).toFixed(1)}%）：除非是 split 对峙场，否则不要混用`);
  }

  for (const s of scenes) {
    const own = samples.filter(x => x.scene === s && x.at - s.start > .2 && s.start + s.dur - x.at > .2);
    if (own.length < 2) continue;
    const first = own[0], last = own[own.length - 1];
    if (first.r.cam === last.r.cam) error(s.start, s.name, '整场镜头没有动：每场至少慢推 setCam 1.0→1.04（标题卡、黑场除外）');
    for (const c of first.r.chars) {
      const later = own.map(x => x.r.chars.find(d => d.key === c.key && d.label === c.label)).filter(Boolean);
      if (later.length > 1 && later.every(d => d.sig === later[0].sig)) error(s.start, s.name, `${c.label} 整场完全静止：每帧都要 pose(c, { ...idle(t, seed), ... })`);
    }
    // 2–4 秒必须有一次明显视觉变化
    for (let i = 0; i < own.length; i++) {
      const j = own.findIndex(x => x.at >= own[i].at + 4);
      if (j < 0) break;
      const span = own.slice(i, j + 1);
      const maxDiff = Math.max(...span.map(x => span.reduce((m, y) => Math.max(m, diff(x.stats.gray, y.stats.gray)), 0)));
      if (maxDiff < 3) { warn(own[i].at, s.name, `从 ${(own[i].at - s.start).toFixed(1)} 秒起 4 秒内画面几乎没变：加新动作、特效、推镜或切镜`); break; }
    }
  }

  // —— 三、联系表：每场开头、中间、结尾 ——
  const times = scenes.flatMap(s => [s.start + Math.min(.4, s.dur / 4), s.start + s.dur / 2, s.start + s.dur - .25]);
  const shots = [];
  for (const t of times) shots.push((await player.screenshot(t, 'jpeg')).toString('base64'));
  const columns = format.portrait ? 6 : 3;
  const sheet = await page.evaluate(async ({ shots, times, columns, names }) => {
    const imgs = await Promise.all(shots.map(async b => { const i = new Image(); i.src = 'data:image/jpeg;base64,' + b; await i.decode(); return i; }));
    const cw = columns === 6 ? 270 : 560, ch = Math.round(cw * imgs[0].height / imgs[0].width);
    const c = document.createElement('canvas');
    c.width = cw * columns; c.height = (ch + 4) * Math.ceil(imgs.length / columns);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    imgs.forEach((img, i) => {
      const x = (i % columns) * cw, y = Math.floor(i / columns) * (ch + 4);
      g.drawImage(img, x + 2, y + 2, cw - 4, ch);
      g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(x + 2, y + 2, cw - 4, 24);
      g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText(`${times[i].toFixed(2)}s ${names[i]}`, x + 8, y + 19);
    });
    return c.toDataURL('image/png');
  }, { shots, times, columns, names: times.map(t => sceneAt(t).name) });
  await writeFile(join(out, 'sheet.png'), Buffer.from(sheet.split(',')[1], 'base64'));

  // —— 报告 ——
  const merged = [];
  for (const i of issues.sort((a, b) => a.at - b.at)) {
    const last = merged.find(m => m.msg === i.msg && i.at - m.to <= step * 1.5);
    if (last) last.to = i.at; else merged.push({ ...i, from: i.at, to: i.at });
  }
  // 卡片滑入、滑出时短暂扫过人脸是正常的：持续不到 0.5 秒的遮挡不算
  for (let i = merged.length - 1; i >= 0; i--) {
    if (merged[i].msg.startsWith('档案卡 / 标题卡挡住') && merged[i].to - merged[i].from < .5) merged.splice(i, 1);
  }
  const errors = merged.filter(m => m.level === '错误');
  const lines = ['# 质检报告', '',
    `画幅 ${W}×${H} · 时长 ${info.duration.toFixed(2)} 秒 · ${scenes.length} 场 · 字幕 ${subs.length} 句 · 音效 ${cues.length} 个`,
    `场景起点：${scenes.map(s => `${s.name} ${s.start.toFixed(2)}s`).join(' · ')}`, ''];
  if (!merged.length) lines.push('没有发现问题。仍要打开 sheet.png 亲眼看：每格能说出谁在做什么吗？');
  for (const m of merged) {
    const span = m.from === m.to ? m.from.toFixed(2) : `${m.from.toFixed(2)}–${m.to.toFixed(2)}`;
    lines.push(`- **${m.level}** [${span}s${m.scene ? ' · ' + m.scene : ''}] ${m.msg}`);
  }
  lines.push('', `联系表：sheet.png（每场开头、中间、结尾各一帧）`, '',
    '人工再核对（脚本查不了）：', '- 每个重要动作后有没有另一个角色的反应', '- 红→蓝转折是否只出现一到两次，并配 sky_wipe', '- 最后一场有没有片名卡或章节卡和一个悬念');
  await writeFile(join(out, 'report.md'), lines.join('\n') + '\n');
  console.log(lines.join('\n'));
  process.exitCode = errors.length ? 1 : 0;
} finally {
  await player.close();
}

function diff(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length;
}
