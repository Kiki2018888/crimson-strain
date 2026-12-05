/* =====================================================================
   CRIMSON STRAIN · 改编自用户提供的动画套件 engine/engine.js
   每帧按绝对时间求值，播放和逐帧定位由 Crimson.mount 负责。
   ===================================================================== */
// 画幅由 build.mjs --aspect 决定：9x16 → 1080×1920（默认），16x9 → 1920×1080。
const KIT_FORMAT = window.KIT_FORMAT || { w: 1080, h: 1920 };
const STAGE_W = KIT_FORMAT.w, STAGE_H = KIT_FORMAT.h, PORTRAIT = STAGE_H > STAGE_W;
// 安全区（与 references/01-分镜脚本书写规范.md 4.2 一致）。check.mjs 用它判断人脸和字幕是否压线。
const SAFE = PORTRAIT
  ? { subtitle: [1395, 1650], platformBottom: 1650, rightButtons: { x: 960, y: [900, 1600] }, top: 260 }
  : { subtitle: [835, 975], platformBottom: 975, rightButtons: null, top: 90 };
const NS = 'http://www.w3.org/2000/svg';
const { characters: KIT_CHARACTERS, props: KIT_PROPS } = Crimson.animation;
const C = { // 两个阵营 + 通用色（与美术规范一致）
  void:'#0b0b0d', carbon:'#16161a', graphite:'#24242a', ash:'#3a3a42', steel:'#8a8a94', bone:'#ece6dc', boneS:'#bdb4a6',
  blood:'#c8102e', bloodD:'#7d0a1e', dried:'#3d0a12', alarm:'#ff3347', serum:'#33d1c1', hazard:'#f2b21b',
  navy:'#16264a', navyD:'#0e1a35', deep:'#0b1730', azure:'#1f6fe5', azureD:'#144aa3', sky:'#5cc8ff', ice:'#f4f7fb', iceS:'#c9d4e3'
};

/* ---------------- 数学与缓动 ---------------- */
const cl = Crimson.clamp;
const r01 = (t, a, b) => a === b ? Number(t >= b) : Crimson.ramp(t, a, b);
const lerp = Crimson.mix;
const lin = t => t;
const io = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;   // 缓入缓出（默认）
const out = t => 1 - Math.pow(1 - t, 3);                          // 快出慢停
const inn = t => t * t * t;                                        // 慢起快冲
const back = t => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }; // 过冲回弹
/** 关键帧：K(t, [[t0,v0],[t1,v1],...], ease)；首尾之外保持端值 */
function K(t, keys, ease = io) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i];
    if (t <= t1) {
      const [t0, v0] = keys[i - 1];
      return lerp(v0, v1, ease((t - t0) / (t1 - t0)));
    }
  }
  return keys[keys.length - 1][1];
}
function rnd(i) { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); } // 确定性随机
/** 自动眨眼：返回眼睛 Y 缩放（1 = 睁开）。seed 不同的角色错开节奏 */
function blink(t, seed = 0) { const p = 2.9 + seed * .83; const ph = ((t + seed * 1.37) % p + p) % p; if (ph < .16) { const a = 1 - Math.abs(ph - .08) / .08; return 1 - .92 * a; } return 1; }
/** 镜头震动：t0 开始，dur 秒内从 amp 衰减到 0，返回 [dx,dy] */
function shake(t, t0, dur, amp) { const k = r01(t, t0, t0 + dur); if (t < t0 || k >= 1) return [0, 0]; const d = amp * (1 - k); return [Math.sin(t * 93) * d, Math.cos(t * 71) * d]; }
const pulse = (t, hz, sharp = 1) => Math.pow(.5 + .5 * Math.sin(t * 2 * Math.PI * hz), sharp); // 0..1 周期脉冲

/* ---------------- DOM 工具 ---------------- */
function el(tag, attrs = {}, parent) { const e = document.createElement(tag); for (const k in attrs) { if (k === 'style') e.style.cssText = attrs[k]; else if (k === 'html') e.innerHTML = attrs[k]; else e.setAttribute(k, attrs[k]); } if (parent) parent.appendChild(e); return e; }
function sv(tag, attrs = {}, parent) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
const canvas = sv('foreignObject', { x: 0, y: 0, width: STAGE_W, height: STAGE_H }, document.getElementById('stage'));
const S = el('div', { id: 'kit-stage', style: `width:${STAGE_W}px;height:${STAGE_H}px` }, canvas);
el('div', { id: 'kit-flash' }, S);
const subBox = el('div', { id: 'kit-subs', style: PORTRAIT ? '' : 'left:240px;right:240px;top:790px' }, S);
const subWho = el('div', { class: 'who' }, subBox);
const subLine = el('div', { class: 'line' }, subBox);

function kitArtwork(key) {
  const character = Object.hasOwn(KIT_CHARACTERS, key) ? KIT_CHARACTERS[key] : undefined;
  const name = character?.art ?? (Object.hasOwn(KIT_PROPS, key) ? KIT_PROPS[key] : key);
  return Crimson.cloneArtwork(name);
}

/** 放置道具 SVG：img('prop.whale', cam, 'left:..;top:..;width:..;height:..') */
function img(key, parent, style) {
  const { svg } = kitArtwork(key);
  const d = el('div', { class: 'abs', style }, parent);
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  Object.assign(svg.style, { width: '100%', height: '100%', display: 'block', overflow: 'visible' });
  d.append(svg);
  return d;
}
/** 平铺图案背景（如 prop.hex-tile） */
function pattern(parent, key, w, h, opacity = .3) {
  const { svg } = kitArtwork(key);
  return el('div', { class: 'abs', style: `inset:-300px;background:url("data:image/svg+xml;utf8,${encodeURIComponent(svg.outerHTML)}");background-size:${w}px ${h}px;opacity:${opacity}` }, parent);
}
function rect(parent, x, y, w, h, color, extra = '') { return el('div', { class: 'abs', style: `left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:${color};${extra}` }, parent); }
function text(parent, x, y, html, style = '') { return el('div', { class: 'abs', style: `left:${x}px;top:${y}px;${style}`, html }, parent); }

/* ---------------- 场景与镜头 ---------------- */
const SCENES = [];
let CURRENT_SCENE = null;
function scene(name, bg = C.void) { const sc = el('div', { class: 'scene', id: name, style: `background:${bg}` }, S); const cam = el('div', { class: 'cam' }, sc); CURRENT_SCENE = sc; return { sc, cam }; }
/** 镜头：把世界坐标 (cx,cy) 放到画面中心，缩放 s，附加偏移 (dx,dy)（用于震动） */
function setCam(cam, s, cx = STAGE_W / 2, cy = STAGE_H / 2, dx = 0, dy = 0) { cam.style.transform = `translate(${STAGE_W / 2 + dx}px,${STAGE_H / 2 + dy}px) scale(${s}) translate(${-cx}px,${-cy}px)`; cam.dataset.cam = `${s.toFixed(4)},${cx.toFixed(1)},${cy.toFixed(1)}`; }
/** 注册场景：setup 只运行一次（建元素），render(t,T) 每帧运行（t=场景内时间，T=全片时间） */
function addScene(name, dur, setup, render) { SCENES.push({ name, dur, setup, render }); }

/* ---------------- 角色骨架 ---------------- */
const CHARS = [];
/** 角色锚点 = 脚底中心（SVG 坐标 200,760）。c.x/c.y = 该点在镜头世界中的位置；c.s = 缩放；c.flip = -1 水平翻转 */
function mkChar(key, parent, o = {}) {
  const { svg, box } = kitArtwork(key);
  const setup = Object.hasOwn(KIT_CHARACTERS, key) ? KIT_CHARACTERS[key] : undefined;
  if (box.join() !== '0,0,400,800') throw new Error(`角色 ${key} 需要 viewBox="0 0 400 800"`);
  const w = el('div', { class: 'ch', 'data-character': key }, parent);
  w.append(svg);
  const parts = new Map([...svg.querySelectorAll('[data-part]')].map(g => [g.dataset.part, g]));
  const q = id => parts.get(id);
  let head = q('head');
  const headParts = new Set(['head', 'hair', 'eyes', 'face', ...(setup?.headLayers ?? [])]);
  const siblings = [...svg.children].filter(g => headParts.has(g.dataset.part));
  if (siblings.length > 1) {
    head = sv('g');
    svg.insertBefore(head, siblings[0]);
    head.append(...siblings);
  }
  let eyes = q('eyes');
  if (setup?.eyeMode === 'steady') eyes = undefined;
  if (eyes && setup?.eyeMode === 'left') {
    const naturalEye = [...eyes.children].filter(part => {
      const box = part.getBBox();
      return box.x + box.width < 200;
    });
    const blinkGroup = sv('g', {}, eyes);
    blinkGroup.append(...naturalEye);
    eyes = blinkGroup;
  }
  const c = {
    key, w, svg, q, head, eyes, torso: q('torso'), armL: q('arm-left') || q('arms'), armR: q('arm-right'),
    legs: q('legs'), x: o.x ?? 0, y: o.y ?? 0, s: o.s ?? 1, flip: o.flip === -1 || o.flip === true ? -1 : 1,
    anchors: { ...setup?.anchors, ...o.anchors },
  };
  rigInit(c, o.pivots ?? {});
  c.label = o.label || key;
  c.sceneElement = CURRENT_SCENE;
  CHARS.push(c);
  return c;
}
function rigInit(c, pivots) {
  function pivot(part, fx, fy) {
    const box = part?.getBBox();
    return box ? [box.x + box.width * fx, box.y + box.height * fy] : [0, 0];
  }
  c.hp = pivots.head ?? pivot(c.head, .5, 1);
  c.ep = pivots.eyes ?? pivot(c.eyes, .5, .5);
  c.alp = pivots.armLeft ?? pivot(c.armL, .6, 0);
  c.arp = pivots.armRight ?? pivot(c.armR, .4, 0);
  c.th = c.torso?.getBBox().height ?? 100;
  c.initial = new Map([c.torso, c.head, c.eyes, c.armL, c.armR].filter(Boolean)
    .map(part => [part, part.getAttribute('transform')]));
}
/**
 * pose(c, p) —— 每帧调用一次。p 的字段（全部可选）：
 *  x,y     相对 c.x/c.y 的位移(px)     bob   额外竖直位移（走路起伏）
 *  rot     整体旋转(°，绕脚底)          s     额外等比缩放
 *  op      透明度                       filter CSS filter（剪影、提亮）
 *  breath  呼吸量(0~0.03)               blink 眼睛 Y 缩放(1 睁/0.1 闭)
 *  es      眼睛整体缩放(>1 惊讶)        ex    眼睛水平位移（看左右）
 *  hr      头部旋转(°)  hx,hy 头部位移  al,ar 左/右臂旋转(°，负值=向上抬)
 */
function bodyMatrix(c, p) {
  const s = c.s * (p.s ?? 1);
  if (!Number.isFinite(s) || s <= 0) throw new Error(`角色 ${c.key} 需要正数等比缩放`);
  return new DOMMatrix().translate(c.x + (p.x ?? 0), c.y + (p.y ?? 0) + (p.bob ?? 0))
    .rotate(p.rot ?? 0).scale(s * c.flip, s).translate(-200, -760);
}
function pose(c, p = {}) {
  c.world = bodyMatrix(c, p);
  c.w.style.transform = c.world.toString();
  c.w.style.opacity = p.op === undefined ? 1 : p.op;
  c.w.style.filter = p.filter || '';
  const lift = -cl(p.breath ?? 0, -.02, .02) * c.th;
  function move(part, transform) {
    if (!part) return;
    const initial = c.initial.get(part);
    part.setAttribute('transform', initial ? `${transform} ${initial}` : transform);
  }
  const blinkScale = p.blink ?? 1, eyeScale = p.es ?? 1;
  move(c.torso, `translate(0,${lift})`);
  move(c.head, `translate(${p.hx ?? 0},${lift + (p.hy ?? 0)}) rotate(${p.hr ?? 0},${c.hp.join(',')})`);
  move(c.eyes, `translate(${p.ex ?? 0},0) translate(${c.ep.join(',')}) scale(${eyeScale},${blinkScale * eyeScale}) translate(${-c.ep[0]},${-c.ep[1]})`);
  move(c.armL, `translate(0,${lift}) rotate(${p.al ?? 0},${c.alp.join(',')})`);
  move(c.armR, `translate(0,${lift}) rotate(${p.ar ?? 0},${c.arp.join(',')})`);
}
/** 待机：呼吸、眨眼与头部微动，按镜头表演需要叠加 */
function idle(t, seed = 0) { return { breath: .012 * (.5 + .5 * Math.sin(t * 2 * Math.PI / 3.2 + seed)), blink: blink(t, seed), hr: Math.sin(t * .9 + seed) * 1.2 }; }
/** 走路循环：speed = 每秒步数/2（1.9 快走，1.4 普通，0.8 拖沓） */
function walk(t, speed = 1.4, seed = 0) { const ph = t * speed * 2 * Math.PI; return { bob: -Math.abs(Math.sin(ph)) * 14, rot: Math.sin(ph) * 1.6, hr: Math.sin(ph + 1) * 1.5, blink: blink(t, seed), breath: 0, al: Math.sin(ph) * 7, ar: -Math.sin(ph) * 7 }; }
/** 原地踏步/行军：step=每步秒数 */
function march(t, step = .55) { const ph = t / step * Math.PI; return { bob: -Math.abs(Math.sin(ph)) * 18, rot: Math.sin(ph) * 1.5, blink: 1, breath: 0 }; }
/** 漂浮（AI、无人机、全息） */
function float(t, amp = 10, hz = .35, seed = 0) { return Math.sin(t * 2 * Math.PI * hz + seed) * amp; }
/** 合并多个姿态（数值相加；blink/es/op/filter 取后者） */
function mix(...ps) { const r = {}; ps.forEach(p => { for (const k in p) { if (['blink', 'es', 'op', 'filter', 's', 'sx', 'sy'].includes(k) || typeof p[k] !== 'number') r[k] = p[k]; else r[k] = (r[k] || 0) + p[k]; } }); return r; }
function kitPart(c, group) {
  const part = group === 'root' ? c.svg : c.q(group);
  if (!part) throw new Error(`角色 ${c.key} 没有图层 ${group}`);
  return part;
}

/** 当前姿势的图层坐标转世界坐标，供场景道具、粒子起点及接触检查使用。 */
function toWorld(c, px, py, group = 'root') {
  const part = kitPart(c, group);
  let point = new DOMPoint(px, py);
  if (part !== c.svg) {
    point = point.matrixTransform(c.svg.getScreenCTM().inverse().multiply(part.getScreenCTM()));
  }
  const world = point.matrixTransform(c.world ?? bodyMatrix(c, {}));
  return [world.x, world.y];
}

function assetAnchor(c, name) {
  if (!Object.hasOwn(c.anchors, name)) throw new Error(`角色 ${c.key} 没有锚点 ${name}`);
  return c.anchors[name];
}
function anchorWorld(c, name) { return toWorld(c, ...assetAnchor(c, name)); }
/** 在角色某个图层组里叠加发光（跟随该组动画）。返回 {g, set(amount, scale)} */
function attachGlow(c, group, x, y, { r = 24, color = C.alarm, core = 0 } = {}) {
  const parent = kitPart(c, group);
  const g = sv('g', { opacity: 0 }, parent);
  sv('ellipse', { cx: x, cy: y, rx: r, ry: r, fill: color, opacity: .35 }, g);
  if (core) sv('ellipse', { cx: x, cy: y, rx: core, ry: core, fill: color }, g);
  return { g, set(a, k = 1) { g.setAttribute('opacity', a); g.setAttribute('transform', `translate(${x},${y}) scale(${k}) translate(${-x},${-y})`); } };
}

/* ---------------- 特效 ---------------- */
function fxLayer(parent) { return sv('svg', { viewBox: `0 0 ${STAGE_W} ${STAGE_H}`, width: STAGE_W, height: STAGE_H, style: 'position:absolute;left:0;top:0;overflow:visible' }, parent); }
/** 粒子池：n 个“光晕+核心”小点 */
function pool(layer, n, fill) { const a = []; for (let i = 0; i < n; i++) { const g = sv('g', {}, layer); sv('circle', { r: 16, fill, opacity: .18 }, g); sv('circle', { r: 5, fill }, g); a.push(g); } return a; }
function place(g, x, y, s, op) { g.setAttribute('transform', `translate(${x},${y}) scale(${s})`); g.setAttribute('opacity', op); }
/** 爆发：t0 时刻从 (x,y) 向四周喷出 */
function burst(P, t, t0, x, y, { speed = [280, 800], rise = 40, life = 9 } = {}) {
  P.forEach((g, i) => { const k = t - t0; if (k < 0) { place(g, x, y, 0, 0); return; } const a = rnd(i) * Math.PI * 2, sp = lerp(speed[0], speed[1], rnd(i + 9)); const d = sp * (1 - Math.exp(-k * 1.4));
    place(g, x + Math.cos(a) * d + Math.sin(k * 2 + i) * 20, y + Math.sin(a) * d - k * rise, .6 + rnd(i + 3) * 1.4, cl(1.2 - k / life)); });
}
/** 冲击环：.set(t,t0,dur,x,y) 从 r0 扩到 r1 并淡出 */
function ring(layer, color, width = 10, r0 = 60, r1 = 320) {
  const r = sv('circle', { r: r0, fill: 'none', stroke: color, 'stroke-width': width, opacity: 0 }, layer);
  return { el: r, set(t, t0, dur, x, y) { const k = r01(t, t0, t0 + dur); r.setAttribute('cx', x); r.setAttribute('cy', y); r.setAttribute('r', r0 + k * (r1 - r0)); r.setAttribute('opacity', t >= t0 && k < 1 ? 1 - k : 0); } };
}
const FLASH = document.getElementById('kit-flash');
let flashMax = 0;
/** 全屏闪光：t0 起 dur 秒从 max 衰减到 0（同一帧多次调用取最大） */
function flashAt(t, t0, dur, color = C.alarm, max = .9) { if (t < t0 || t > t0 + dur) return; const v = max * (1 - r01(t, t0, t0 + dur)); if (v > flashMax) { flashMax = v; FLASH.style.background = color; FLASH.style.opacity = v; } }
/** 警报红框：.set(on 0/1, t) 以 1.2Hz 闪烁 */
function alarmBorder(sc, color = 'rgba(255,51,71,') { const b = el('div', { class: 'abs', style: 'inset:0;pointer-events:none;z-index:4' }, sc);
  return { set(on, t) { const a = on ? pulse(t, 1.2) : 0; b.style.boxShadow = `inset 0 0 ${60 + 50 * a}px ${10 + 30 * a}px ${color}${a * .55})`; } }; }
/** 色块擦除转场：从左到右扫过 */
function wipe(sc, color = C.sky) { const w = el('div', { class: 'abs', style: `top:0;bottom:0;width:${STAGE_W + 320}px;background:${color};z-index:9` }, sc);
  return { set(t, t0 = 0, dur = .55) { w.style.left = `${lerp(-STAGE_W - 320, STAGE_W + 20, io(r01(t, t0, t0 + dur)))}px`; w.style.opacity = t >= t0 && t <= t0 + dur + .05 ? 1 : 0; } }; }
/** 红色警告横幅（上下警戒带 + 标题），.set(t,t0) 从左侧弹入 */
function hazardBanner(sc, { top = 300, tag = 'BSL-4<br>BREACH', title = '警告' } = {}) {
  const tape = `repeating-linear-gradient(135deg,${C.blood} 0 24px,${C.void} 24px 48px)`;
  const b = el('div', { class: 'abs', style: `left:0;right:0;top:${top}px;height:170px;z-index:5`, html:
    `<div style="position:absolute;left:0;right:0;top:0;height:22px;background:${tape}"></div>
     <div style="position:absolute;left:0;right:0;top:22px;height:126px;background:${C.dried};display:flex;align-items:center;padding-left:70px;gap:28px">
     <div class="mono" style="font-size:26px;color:${C.alarm};line-height:1.3">${tag}</div><div style="font-weight:900;font-size:66px">${title}</div></div>
     <div style="position:absolute;left:0;right:0;top:148px;height:22px;background:${tape}"></div>` }, sc);
  return { el: b, set(t, t0) { b.style.opacity = t >= t0 ? 1 : 0; b.style.transform = `translateX(${(1 - back(r01(t, t0, t0 + .5))) * -(STAGE_W + 20)}px)`; } };
}
/** 滚动警戒带横条 + 中间文字（全城封锁类字幕卡） */
function tapeBanner(parent, { top = 1200, text = '' } = {}) {
  const tape = el('div', { class: 'abs', style: `left:-300px;right:-300px;top:${top}px;height:150px;background:repeating-linear-gradient(135deg,${C.blood} 0 34px,${C.void} 34px 68px)` }, parent);
  const bn = el('div', { class: 'abs', style: `left:150px;right:150px;top:${top + 18}px;height:114px;background:${C.void};text-align:center;font-weight:900;font-size:58px;line-height:114px`, html: text }, parent);
  return { set(t, t0) { const k = r01(t, t0, t0 + .4); tape.style.backgroundPosition = `${t * 120}px 0`; tape.style.opacity = k; bn.style.opacity = k; bn.style.transform = `scale(${.8 + .2 * back(k)})`; } };
}


/* ---------------- 字体 ---------------- */
const FONT = {
  display: "'Oswald','Bahnschrift Condensed','Arial Narrow','Noto Sans CJK SC','Noto Sans SC','Microsoft YaHei',sans-serif",
  sans: "'Noto Sans CJK SC','Noto Sans SC','Microsoft YaHei','PingFang SC',sans-serif",
  mono: "'JetBrains Mono','DejaVu Sans Mono',Consolas,monospace",
};

/* ---------------- 背景配方（references/02 第 4.5 节）----------------
   全部画在 cam 世界层，四周多出 300px，推镜不露边。返回布景里有用的坐标。 */
const BLEED = 300;
function ground(cam, floor, color = C.void, line = C.ash) {
  rect(cam, -BLEED, floor, STAGE_W + BLEED * 2, STAGE_H - floor + BLEED, color);
  rect(cam, -BLEED, floor, STAGE_W + BLEED * 2, 4, line);
}
/** 实验室：六边形网格墙 + 石墨地面。墙上道具和实验台另放（bench）。 */
function bgLab(cam, { floor = PORTRAIT ? 1500 : 860, hex = .35 } = {}) {
  pattern(cam, 'prop.hex-tile', 135, 156, hex);
  ground(cam, floor, C.graphite, C.ash);
  return { floor };
}
/** 实验台：石墨台身 + 14px 灰台面线。返回台面 y。 */
function bench(cam, x, top, w, h = 260) {
  rect(cam, x, top, w, h, C.graphite);
  rect(cam, x, top, w, 14, C.ash);
  rect(cam, x + w * .72, top + 14, w * .28, h - 14, C.carbon);
  return top;
}
/** 办公室：暗红大窗 + 楼群剪影（随机红窗）+ 窗框立柱 + 地面。 */
function bgOffice(cam, { floor = PORTRAIT ? 1560 : 880, seed = 3 } = {}) {
  const top = PORTRAIT ? 260 : 90, h = floor - top - (PORTRAIT ? 260 : 120);
  rect(cam, -BLEED, top, STAGE_W + BLEED * 2, h, C.dried);
  let x = -BLEED, i = 0;
  while (x < STAGE_W + BLEED) {
    const w = 90 + rnd(seed + i) * 140, bh = h * (.35 + rnd(seed + i + 50) * .5);
    rect(cam, x, top + h - bh, w - 8, bh, i % 2 ? C.carbon : '#1d1d22');
    for (let r = 0; r < 6; r++) if (rnd(seed * 7 + i * 13 + r) < .3) rect(cam, x + 14 + (r % 2) * 34, top + h - bh + 24 + Math.floor(r / 2) * 46, 16, 22, C.blood);
    x += w; i++;
  }
  for (const f of [.02, .34, .66, .98]) rect(cam, STAGE_W * f - 14, top - 20, 28, h + 40, C.carbon);
  ground(cam, floor, C.void, C.graphite);
  return { floor };
}
/** 街道：远近两层楼群（返回 far / near 层做视差）+ 路面 + 虚线 + 红色站牌。 */
function bgStreet(cam, { floor = PORTRAIT ? 1500 : 860, seed = 5 } = {}) {
  const far = el('div', { class: 'abs', style: 'inset:0' }, cam);
  const near = el('div', { class: 'abs', style: 'inset:0' }, cam);
  for (const [layer, tone, hmax, gap] of [[far, '#1d1d22', .55, 6], [near, C.carbon, .38, 14]]) {
    let x = -BLEED, i = 0;
    while (x < STAGE_W + BLEED) {
      const w = 120 + rnd(seed + i * 3 + gap) * 160, bh = (floor - 200) * (.2 + rnd(seed + i + gap * 9) * hmax);
      rect(layer, x, floor - bh, w - gap, bh, tone);
      if (layer === far) for (let r = 0; r < 4; r++) if (rnd(seed + i * 5 + r) < .25) rect(layer, x + 20 + r * 26, floor - bh + 30, 12, 18, C.bloodD);
      x += w; i++;
    }
  }
  ground(cam, floor, C.void, C.graphite);
  for (let x = -BLEED; x < STAGE_W + BLEED; x += 140) rect(cam, x, floor + (PORTRAIT ? 150 : 90), 70, 8, C.ash);
  rect(cam, STAGE_W * .8, floor - 360, 10, 360, C.ash);
  rect(cam, STAGE_W * .8 - 60, floor - 420, 130, 70, C.blood);
  return { floor, far, near };
}
/** 数据 / 抽象：低对比六边形网格。居中图形另放。 */
function bgData(cam, { hex = .25 } = {}) { pattern(cam, 'prop.hex-tile', 135, 156, hex); return {}; }
/** 蓝色室内：深蓝底 + 120px 网格线 + 圆角大窗 + azure 地平线。scene() 的底色用 C.deep。 */
function bgBlueRoom(cam, { floor = PORTRAIT ? 1500 : 860 } = {}) {
  for (let x = -BLEED; x < STAGE_W + BLEED; x += 120) rect(cam, x, -BLEED, 2, STAGE_H + BLEED * 2, C.navy);
  for (let y = -BLEED; y < STAGE_H + BLEED; y += 120) rect(cam, -BLEED, y, STAGE_W + BLEED * 2, 2, C.navy);
  const wx = PORTRAIT ? 140 : 1180, wy = PORTRAIT ? 300 : 140;
  rect(cam, wx, wy, PORTRAIT ? 800 : 560, PORTRAIT ? 560 : 420, C.navyD, `border:10px solid ${C.navy};border-radius:28px`);
  ground(cam, floor, C.navyD, C.azure);
  return { floor };
}
/** 对峙：斜线对切，左 dried（威胁）、右 deep（希望）。画在 sc 上不随镜头动。 */
function bgSplit(sc) {
  el('div', { class: 'abs', style: `inset:0;background:${C.dried};clip-path:polygon(0 0,62% 0,38% 100%,0 100%)` }, sc);
  el('div', { class: 'abs', style: `inset:0;background:${C.deep};clip-path:polygon(62% 0,100% 0,100% 100%,38% 100%)` }, sc);
  el('div', { class: 'abs', style: `inset:0;background:${C.alarm};clip-path:polygon(61.6% 0,62.4% 0,38.4% 100%,37.6% 100%)` }, sc);
}

/* ---------------- 招牌组件（风格识别度来自这里）---------------- */
/** 心电线：.set(t, t0, dur, { flatAt }) 从左到右描出；flatAt 之后变成直线（心电归零）。 */
function ecgLine(parent, { x = 0, y = STAGE_H / 2, w = STAGE_W, amp = 70, color = C.alarm, width = 6, beats = 3 } = {}) {
  const layer = fxLayer(parent);
  const pts = [];
  const unit = w / beats;
  for (let b = 0; b < beats; b++) {
    const o = x + b * unit;
    for (const [fx, fy] of [[0, 0], [.42, 0], [.47, -.15], [.52, 0], [.56, .2], [.6, -1], [.65, .55], [.69, 0], [.8, -.12], [.86, 0], [1, 0]]) pts.push([o + fx * unit, y + fy * amp]);
  }
  const d = pts.map(p => p.join(',')).join(' ');
  const glow = sv('polyline', { points: d, fill: 'none', stroke: color, 'stroke-width': width * 3.4, opacity: .18, 'stroke-linejoin': 'round' }, layer);
  const core = sv('polyline', { points: d, fill: 'none', stroke: color, 'stroke-width': width, 'stroke-linejoin': 'round' }, layer);
  const flat = sv('line', { x1: x, y1: y, x2: x + w, y2: y, stroke: color, 'stroke-width': width, opacity: 0 }, layer);
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  for (const l of [glow, core]) l.setAttribute('stroke-dasharray', `${len} ${len}`);
  return { layer, set(t, t0 = 0, dur = 1.6, { flatAt = Infinity } = {}) {
    const k = r01(t, t0, t0 + dur);
    const on = t < flatAt;
    for (const l of [glow, core]) { l.setAttribute('stroke-dashoffset', len * (1 - k)); l.setAttribute('opacity', on ? (l === glow ? .18 : 1) : 0); }
    flat.setAttribute('opacity', on ? 0 : 1);
  } };
}
/** 传播网络：节点按距离起点的层级逐层点亮。.set(t, t0, dur) */
function networkSpread(parent, { x = 90, y = 500, w = STAGE_W - 180, h = 700, n = 22, seed = 7, color = C.alarm, idle = C.ash } = {}) {
  const layer = fxLayer(parent);
  const nodes = Array.from({ length: n }, (_, i) => [x + rnd(seed + i) * w, y + rnd(seed + i + 99) * h]);
  nodes[0] = [x + w * .5, y + h * .5];
  const edges = [];
  nodes.forEach((p, i) => {
    const near = nodes.map((q, j) => [Math.hypot(p[0] - q[0], p[1] - q[1]), j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]).slice(0, 2);
    for (const [, j] of near) if (!edges.some(([a, b]) => (a === i && b === j) || (a === j && b === i))) edges.push([i, j]);
  });
  const level = Array(n).fill(Infinity); level[0] = 0;
  for (let changed = true; changed;) { changed = false; for (const [a, b] of edges) { const m = Math.min(level[a], level[b]) + 1; if (level[a] > m) { level[a] = m; changed = true; } if (level[b] > m) { level[b] = m; changed = true; } } }
  const top = Math.max(...level.filter(Number.isFinite));
  const lines = edges.map(([a, b]) => ({ a, b, el: sv('line', { x1: nodes[a][0], y1: nodes[a][1], x2: nodes[b][0], y2: nodes[b][1], stroke: idle, 'stroke-width': 3 }, layer) }));
  const dots = nodes.map(([cx, cy]) => { const g = sv('g', {}, layer); sv('circle', { cx, cy, r: 26, fill: color, opacity: 0 }, g); sv('circle', { cx, cy, r: 11, fill: idle }, g); return g; });
  return { layer, set(t, t0 = 0, dur = 3) {
    const lit = i => t >= t0 + dur * (level[i] / (top || 1));
    dots.forEach((g, i) => { g.children[0].setAttribute('opacity', lit(i) ? .25 + .1 * pulse(t, 1.2) : 0); g.children[1].setAttribute('fill', lit(i) ? color : idle); });
    lines.forEach(({ a, b, el: l }) => l.setAttribute('stroke', lit(a) && lit(b) ? color : idle));
  } };
}
/** 数字滚动：先慢后快。.set(t, a, b) */
function counter(parent, { x, y, label = '', from = 0, to = 100, size = PORTRAIT ? 120 : 96, color = C.alarm, suffix = '' }) {
  const box = el('div', { class: 'abs', style: `left:${x}px;top:${y}px` }, parent);
  el('div', { class: 'mono', style: `font:600 ${Math.round(size * .22)}px ${FONT.mono};letter-spacing:.14em;color:${C.steel}`, html: label }, box);
  const num = el('div', { style: `font:700 ${size}px/1 ${FONT.mono};color:${color}` }, box);
  return { el: box, set(t, a, b) { box.style.opacity = t >= a - .2 ? 1 : 0; num.textContent = Math.floor(from + Math.pow(r01(t, a, b), 2.2) * (to - from)).toLocaleString() + suffix; } };
}
/** HUD 小字：等宽全大写，逐字打出 + 光标。.set(t, t0) */
function hudText(parent, { x, y, text: value, size = PORTRAIT ? 26 : 22, color = C.steel }) {
  const d = el('div', { class: 'abs mono', style: `left:${x}px;top:${y}px;font:600 ${size}px ${FONT.mono};letter-spacing:.14em;color:${color};white-space:pre` }, parent);
  const chars = Array.from(value);
  return { el: d, set(t, t0 = 0) { const n = Math.floor(r01(t, t0, t0 + chars.length * .035) * chars.length); d.textContent = t < t0 ? '' : chars.slice(0, n).join('') + (Math.floor(t * 2.4) % 2 ? '▌' : ' '); } };
}
/** HUD 四角 L 形括号。静态装饰，放在 sc 层。 */
function hudCorners(sc, { color = C.ash, inset = PORTRAIT ? 64 : 48, len = 56, width = 4 } = {}) {
  for (const [l, t] of [[1, 1], [0, 1], [1, 0], [0, 0]]) {
    const pos = `${l ? 'left' : 'right'}:${inset}px;${t ? 'top' : 'bottom'}:${inset}px`;
    el('div', { class: 'abs', style: `${pos};width:${len}px;height:${width}px;background:${color}` }, sc);
    el('div', { class: 'abs', style: `${pos};width:${width}px;height:${len}px;background:${color}` }, sc);
  }
}
/** 片名卡：黑底 + 大标题 + 英文 + 集数 + 角落警戒带。在 t0 硬切进入，标题轻微回弹。 */
function titleCard(sc, { title, en = '', ep = '', tail = '', accent = C.blood }) {
  const big = PORTRAIT ? 150 : 128;
  const card = el('div', { class: 'abs', style: `inset:0;background:${C.void};z-index:40;opacity:0` }, sc);
  el('div', { class: 'abs', style: `right:0;top:0;width:${PORTRAIT ? 420 : 520}px;height:${PORTRAIT ? 64 : 48}px;background:repeating-linear-gradient(135deg,${C.blood} 0 24px,${C.void} 24px 48px)` }, card);
  const body = el('div', { class: 'abs', style: `left:${PORTRAIT ? 90 : 160}px;right:${PORTRAIT ? 90 : 160}px;top:${PORTRAIT ? 760 : 330}px` }, card);
  el('div', { style: `font:600 ${PORTRAIT ? 30 : 24}px ${FONT.mono};letter-spacing:.14em;color:${C.alarm}`, html: ep }, body);
  const head = el('div', { style: `font:900 ${big}px/1.05 ${FONT.sans};color:${C.bone};margin-top:18px;transform-origin:0 50%`, html: title }, body);
  el('div', { style: `font:700 ${Math.round(big * .36)}px ${FONT.display};letter-spacing:.06em;color:${C.steel};margin-top:14px`, html: en }, body);
  el('div', { style: `width:${PORTRAIT ? 220 : 260}px;height:10px;background:${accent};margin-top:36px` }, body);
  const tailEl = el('div', { style: `font:500 ${PORTRAIT ? 34 : 28}px ${FONT.sans};color:${C.boneS};margin-top:30px`, html: tail }, body);
  return { el: card, set(t, t0) { card.style.opacity = t >= t0 ? 1 : 0; head.style.transform = `scale(${1 + .08 * (1 - back(r01(t, t0, t0 + .35)))})`; tailEl.style.opacity = r01(t, t0 + .9, t0 + 1.3); } };
}
/** 人物档案卡（风格指南 06 · DossierCard）：从左滑入 0.3s，状态格每 2 帧亮一格。.set(t, t0, t1) */
function dossier(sc, { who, name, en = '', rows = [], status = 'STATUS', level = 3, accent = C.alarm, file = 'FILE 01', clearance = '', x = PORTRAIT ? 60 : 80, y = PORTRAIT ? 300 : 90 }) {
  const w = PORTRAIT ? 760 : 640, ph = PORTRAIT ? 210 : 180;
  const card = el('div', { class: 'abs', 'data-overlay': 'card', style: `left:${x}px;top:${y}px;width:${w}px;background:${C.carbon};padding:22px 26px 24px;z-index:30;clip-path:polygon(0 0,calc(100% - 22px) 0,100% 22px,100% 100%,22px 100%,0 calc(100% - 22px))` }, sc);
  const bar = `font:600 ${PORTRAIT ? 20 : 16}px ${FONT.mono};letter-spacing:.14em;color:${C.steel};display:flex;justify-content:space-between`;
  el('div', { style: bar, html: `<span>${clearance || 'CASE FILE'}</span><span>${file}</span>` }, card);
  const row = el('div', { style: 'display:flex;gap:26px;margin-top:16px' }, card);
  const frame = el('div', { style: `width:${ph}px;height:${ph}px;background:${C.graphite};position:relative;flex:none;overflow:hidden` }, row);
  const info = KIT_CHARACTERS[who];
  if (info) {
    const { svg } = kitArtwork(who);
    const top = 760 - info.figureHeight;
    svg.setAttribute('viewBox', `${200 - 100} ${top - 14} 200 200`);
    svg.removeAttribute('width'); svg.removeAttribute('height');
    Object.assign(svg.style, { width: '100%', height: '100%', display: 'block' });
    frame.append(svg);
  }
  const rim = el('div', { class: 'abs', style: `right:0;top:0;bottom:0;width:4px;background:${accent}` }, frame);
  const text_ = el('div', {}, row);
  el('div', { style: `font:900 ${PORTRAIT ? 50 : 40}px/1.1 ${FONT.sans};color:${C.bone}`, html: name }, text_);
  el('div', { style: `font:600 ${PORTRAIT ? 26 : 22}px ${FONT.display};letter-spacing:.08em;color:${C.steel};margin:4px 0 14px`, html: en }, text_);
  for (const [k, v] of rows) el('div', { style: `font:500 ${PORTRAIT ? 22 : 18}px/1.6 ${FONT.mono};color:${C.steel}`, html: `<span style="display:inline-block;width:5.2em">${k}</span><span style="color:${C.bone}">${v}</span>` }, text_);
  const foot = el('div', { style: `${bar};margin-top:18px`, html: `<span>${status}</span><span style="color:${accent}">${level}/5</span>` }, card);
  const cells = el('div', { style: 'display:flex;gap:6px;margin-top:8px' }, card);
  const cell = Array.from({ length: 5 }, () => el('div', { style: `flex:1;height:12px;background:${C.ash}` }, cells));
  void foot;
  return { el: card, set(t, t0, t1 = Infinity) {
    const k = out(r01(t, t0, t0 + .3)) - out(r01(t, t1, t1 + .3));
    card.style.opacity = t >= t0 && t < t1 + .3 ? 1 : 0;
    card.style.transform = `translateX(${(k - 1) * (w + x + 40)}px)`;
    rim.style.opacity = r01(t, t0 + .3, t0 + .45);
    cell.forEach((c, i) => { c.style.background = i < level && t > t0 + .45 + i * .067 ? accent : C.ash; });
  } };
}
/** 警告标题卡（风格指南 06 · AlertTitle）：kind 'crisis' 危机（暗红 + 警戒带 + 病毒）/ 'hope' 希望（青色）。硬切进场 + 2 帧闪光。 */
function alertTitle(sc, { kind = 'crisis', tag = '', en = '', cn = '', note = '', top = PORTRAIT ? 560 : 300, x = 0, w = STAGE_W }) {
  const crisis = kind === 'crisis';
  const main = crisis ? C.blood : C.serum, base = crisis ? C.dried : C.carbon;
  const h = PORTRAIT ? 380 : 300;
  const box = el('div', { class: 'abs', 'data-overlay': 'card', style: `left:${x}px;width:${w}px;top:${top}px;height:${h}px;z-index:35;opacity:0` }, sc);
  const tape = crisis ? `repeating-linear-gradient(135deg,${C.blood} 0 24px,${C.void} 24px 48px)` : C.serum;
  const strips = [el('div', { class: 'abs', style: `left:0;right:0;top:0;height:28px;background:${tape};background-size:68px 28px` }, box),
    el('div', { class: 'abs', style: `left:0;right:0;bottom:0;height:28px;background:${tape};background-size:68px 28px` }, box)];
  el('div', { class: 'abs', style: `left:0;right:0;top:28px;bottom:28px;background:${base}` }, box);
  const icon = el('div', { class: 'abs', style: `left:${PORTRAIT ? 60 : 90}px;top:${h / 2 - 80}px;width:160px;height:160px` }, box);
  if (crisis) { const { svg } = kitArtwork('prop.virion'); svg.removeAttribute('width'); svg.removeAttribute('height'); Object.assign(svg.style, { width: '100%', height: '100%' }); icon.append(svg); }
  else el('div', { style: `width:100%;height:100%;border:16px solid ${C.serum};border-radius:50%;box-sizing:border-box;display:grid;place-items:center`, html: `<div style="width:56px;height:56px;border-radius:50%;background:${C.serum}"></div>` }, icon);
  const text_ = el('div', { class: 'abs', style: `left:${PORTRAIT ? 250 : 300}px;right:40px;top:${h / 2 - 104}px` }, box);
  el('div', { style: `font:600 ${PORTRAIT ? 24 : 20}px ${FONT.mono};letter-spacing:.14em;color:${crisis ? C.alarm : C.serum}`, html: tag }, text_);
  el('div', { style: `font:700 ${PORTRAIT ? 92 : 84}px/1.05 ${FONT.display};color:${C.bone};margin-top:8px`, html: `${en} <span style="font-family:${FONT.sans};font-weight:900;color:${main}">${cn}</span>` }, text_);
  el('div', { style: `font:500 ${PORTRAIT ? 26 : 22}px ${FONT.sans};color:${C.steel};margin-top:10px`, html: note }, text_);
  return { el: box, set(t, t0, t1 = Infinity) {
    box.style.opacity = t >= t0 && t < t1 ? 1 : 0;
    strips.forEach((s, i) => { s.style.backgroundPosition = `${(i ? -1 : 1) * t * 200}px 0`; });
    if (crisis) icon.style.transform = `rotate(${t * 20}deg)`;
    flashAt(t, t0, 2 / 30, crisis ? C.alarm : C.serum, .85);
  } };
}
/** 扫描光：锥形光 + 来回扫的亮线。.set(t, t0, dur) */
function scanBeam(parent, { x, y, angle = 90, len = 520, spread = 22, color = C.sky }) {
  const layer = fxLayer(parent);
  const g = sv('g', { transform: `translate(${x},${y}) rotate(${angle})`, opacity: 0 }, layer);
  const a = spread * Math.PI / 180;
  sv('polygon', { points: `0,0 ${len},${-Math.tan(a) * len} ${len},${Math.tan(a) * len}`, fill: color, opacity: .18 }, g);
  const sweep = sv('line', { x1: 0, y1: 0, x2: len, y2: 0, stroke: color, 'stroke-width': 5 }, g);
  return { layer, set(t, t0 = 0, dur = .8) {
    const on = t >= t0 && t <= t0 + dur;
    g.setAttribute('opacity', on ? 1 : 0);
    const k = Math.sin(r01(t, t0, t0 + dur) * Math.PI * 2) * spread * .85;
    sweep.setAttribute('transform', `rotate(${k})`);
  } };
}
/** 旋转警示灯光束。.set(t, on) */
function alarmBeam(parent, { x, y, len = 900, color = C.alarm }) {
  const layer = fxLayer(parent);
  const g = sv('g', { opacity: 0 }, layer);
  sv('polygon', { points: `0,0 ${len},-90 ${len},90`, fill: color, opacity: .16 }, g);
  sv('circle', { cx: 0, cy: 0, r: 20, fill: color }, g);
  return { layer, set(t, on = true) { g.setAttribute('opacity', on ? 1 : 0); g.setAttribute('transform', `translate(${x},${y}) rotate(${t * 220})`); } };
}
/** 病毒放大转场：virion 从中心放大铺满，0.6s。放在 sc 层。 */
function virionZoom(sc) {
  const { svg } = kitArtwork('prop.virion');
  svg.removeAttribute('width'); svg.removeAttribute('height');
  const box = el('div', { class: 'abs', style: `left:${STAGE_W / 2 - 100}px;top:${STAGE_H / 2 - 100}px;width:200px;height:200px;z-index:45;opacity:0` }, sc);
  Object.assign(svg.style, { width: '100%', height: '100%' });
  box.append(svg);
  return { set(t, t0 = 0, dur = .6) { const k = r01(t, t0, t0 + dur); box.style.opacity = t >= t0 && k < 1 ? 1 : 0; box.style.transform = `rotate(${k * 90}deg) scale(${.2 + inn(k) * 16})`; } };
}
/** 拖尾粒子：第 i 个粒子在 t0 + i*interval 出生，从出生时刻的位置飘出。
    from 可以是 [x, y]，也可以是函数 birth => [x, y]（跟随走动的角色）。P 来自 pool()。 */
function trail(P, t, t0, from, { interval = .24, life = 2.6, drift = [60, -140] } = {}) {
  P.forEach((g, i) => {
    const birth = t0 + i * interval, k = t - birth;
    const [x, y] = typeof from === 'function' ? from(birth) : from;
    if (k < 0 || k > life) { place(g, x, y, 0, 0); return; }
    const u = k / life;
    place(g, x + drift[0] * u + Math.sin(k * 2 + i) * 30, y + drift[1] * u, .5 + rnd(i) * .7, (1 - u) * .9);
  });
}


/* ---------------- 伸手与接触（references/action-breakdown.md）----------------
   角色的手臂是整条绕肩转的刚体：长度永远不变、不能弯肘。所以「够不够得着」只取决于人站在哪。
   绝对不要为了伸手另画一张手臂更长的 SVG。 */
const ARMS = { left: ['armL', 'alp', 'hand_left'], right: ['armR', 'arp', 'hand_right'] };
function armOf(c, side) {
  const [part, pivot, anchor] = ARMS[side] || [];
  if (!part || !c[part]) throw new Error(`${c.label} 没有 ${side} 手臂图层（side 只能是 'left' 或 'right'）`);
  const [hx, hy] = assetAnchor(c, anchor);
  const P = c[pivot];
  return { P, H: [hx, hy], len: Math.hypot(hx - P[0], hy - P[1]), anchor };
}
function localOf(c, [x, y], p = {}) { const q = new DOMPoint(x, y).matrixTransform(bodyMatrix(c, p).inverse()); return [q.x, q.y]; }
function rotatePoint([x, y], [px, py], deg) {
  const a = deg * Math.PI / 180, dx = x - px, dy = y - py;
  return [px + dx * Math.cos(a) - dy * Math.sin(a), py + dx * Math.sin(a) + dy * Math.cos(a)];
}
/** 让手指向目标需要的手臂角度。返回 { deg, gap }：deg 直接给 pose 的 al / ar；
    gap = 目标离手的距离（世界 px，正 = 太远够不着，负 = 太近手会穿过去）。p 传本帧 pose 里的 x / y。 */
function reachArm(c, side, target, p = {}) {
  const { P, H, len } = armOf(c, side);
  const T = localOf(c, target, p);
  let deg = (Math.atan2(T[1] - P[1], T[0] - P[0]) - Math.atan2(H[1] - P[1], H[0] - P[0])) * 180 / Math.PI;
  deg = ((deg + 540) % 360) - 180;
  return { deg, gap: (Math.hypot(T[0] - P[0], T[1] - P[1]) - len) * c.s * (p.s ?? 1) };
}
/** 算人该站在哪：手臂向外转 angle 度（默认 25°，最大 40°）时手正好落在目标上。
    返回 { x, deg, heightGap }。heightGap ≠ 0 说明目标太高或太低，挪目标或改用手部特写。 */
function standFor(c, side, target, { angle = 25, y = c.y } = {}) {
  const { P, H } = armOf(c, side);
  const out = H[0] < 200 ? 1 : -1;
  const s = c.s;
  const wantY = (target[1] - y) / s + 760;
  let best = null;
  for (let a = 0; a <= 40.001; a += .5) {
    const hand = rotatePoint(H, P, out * a);
    const err = Math.abs(hand[1] - wantY);
    if (!best || err < best.err - 1e-6 || (Math.abs(err - best.err) < .5 && Math.abs(a - angle) < Math.abs(best.a - angle))) best = { a, hand, err };
  }
  const x = target[0] - (best.hand[0] - 200) * s * c.flip;
  return { x, deg: out * best.a, heightGap: Math.round(best.err * s) };
}
/** 看向目标：返回 { ex, hr }，展开进 pose。伸手前 0.2–0.3 秒先看。 */
function lookAt(c, target, amount = 1) {
  const dir = Math.sign(target[0] - c.x) || 1;
  return { ex: 5 * dir * c.flip * amount, hr: 3 * dir * c.flip * amount };
}
/** 登记一次接触：t0–t1（镜内秒）之间，角色的锚点必须贴着目标。target 可以是 [x, y] 或 t => [x, y]。
    check.mjs 会逐帧量距离，超过 tol（世界 px）报错。 */
const CONTACTS = [];
function touch(sceneName, t0, t1, c, anchor, target, tol = 18) {
  CONTACTS.push({ sceneName, t0, t1, c, anchor: ARMS[anchor] ? ARMS[anchor][2] : anchor, target, tol });
}
let SCENE_T = 0, SCENE_NAME = '';

/** 手部特写（插入镜头）：现成的袖子 + 手，抓、按、指、摊都用它，不要自己画手。
    在 fxLayer 里建：const h = handInsert(layer, {...})；接着画被抓的道具；再 h.front(layer) 盖上弯曲的手指。
    每帧 h.set({ x, y, angle, form })：(x, y) 是手掌握点，angle 是前臂方向（度，0 = 手朝右伸）。
    form：'open' 摊开 / 'grip' 握住 / 'point' 指 / 'press' 按。flip: true 让手从右边伸进画面。
    袖子：传 of: 'char.xxx'（和广角里同一个角色），自动取原画里的袖子、轮廓光和肤色。不要手填颜色。 */
/** 从角色原画里读出袖子、阴影、轮廓光和肤色，保证特写里的手和广角镜头是同一个人。 */
function sleeveOf(key, side = 'left') {
  const { svg } = kitArtwork(key);
  const arm = svg.querySelector(`[data-part="arm-${side}"]`) || svg.querySelector('[data-part="arms"]');
  if (!arm) throw new Error(`${key} 没有手臂图层，无法取袖子颜色`);
  const skins = ['skin-1', 'skin-1-shade', 'skin-2', 'skin-2-shade', 'skin-3', 'skin-3-shade', 'skin-pale'].map(n => Crimson.color(n).toLowerCase());
  const rims = [C.sky, C.alarm].map(v => v.toLowerCase());
  const count = new Map();
  const holder = el('div', { style: 'position:absolute;left:-9999px;top:0;width:400px;height:800px' }, document.body);
  holder.append(svg);                                   // 必须挂进页面，getBBox 才量得出面积
  for (const node of arm.querySelectorAll('[fill]')) {
    const f = node.getAttribute('fill').toLowerCase();
    if (!f.startsWith('#')) continue;
    const box = node.getBBox();
    count.set(f, (count.get(f) || 0) + Math.max(1, box.width * box.height));
  }
  holder.remove();
  const ranked = [...count.entries()].sort((a, b) => b[1] - a[1]).map(([f]) => f);
  const cloth = ranked.filter(f => !skins.includes(f) && !rims.includes(f));
  const skin = ranked.filter(f => skins.includes(f));
  const lum = h => parseInt(h.slice(1, 3), 16) + parseInt(h.slice(3, 5), 16) + parseInt(h.slice(5, 7), 16);
  const sleeve = cloth[0] || C.graphite;                 // 面积最大的布料色就是袖子
  const darker = cloth.slice(1).filter(f => lum(f) < lum(sleeve));
  const shade = darker[0] || Object.values(C).filter(v => lum(v) < lum(sleeve)).sort((x, y) => lum(y) - lum(x))[0] || C.void;
  const skinLight = skin.sort((x, y) => lum(y) - lum(x));
  return {
    sleeve, sleeveShade: shade,
    rim: ranked.find(f => rims.includes(f)) || (svg.innerHTML.toLowerCase().includes(C.sky.toLowerCase()) ? C.sky : C.alarm),
    skin: skinLight[0] || Crimson.color('skin-2'), skinShade: skinLight[1] || Crimson.color('skin-2-shade'),
  };
}
function handInsert(layer, options = {}) {
  const from = options.of ? sleeveOf(options.of, options.side) : {};
  const { sleeve = C.ice, sleeveShade = C.iceS, rim = C.sky, skin = Crimson.color('skin-2'), skinShade = Crimson.color('skin-2-shade'), scale = 1, form = 'open' } = { ...from, ...options };
  const g = sv('g', {}, layer);
  const back = sv('g', {}, g);
  sv('polygon', { points: '-900,-62 -40,-58 -28,-46 -28,46 -40,58 -900,62', fill: sleeve }, back);
  sv('polygon', { points: '-900,22 -28,20 -28,46 -40,58 -900,62', fill: sleeveShade }, back);
  sv('rect', { x: -900, y: -66, width: 860, height: 7, fill: rim }, back);
  sv('rect', { x: -62, y: -60, width: 22, height: 120, fill: sleeveShade }, back);
  sv('polygon', { points: '-30,-40 64,-46 92,-26 92,26 70,40 -30,36', fill: skin }, back);
  sv('polygon', { points: '-30,14 92,12 92,26 70,40 -30,36', fill: skinShade }, back);
  const thumb = sv('polygon', { points: '30,-42 60,-82 82,-76 60,-36', fill: skin }, back);
  const fingersBack = sv('g', {}, back);
  let frontG = null;
  const shapes = {
    open: [[92, -40, 64, 15], [92, -21, 72, 15], [92, -2, 68, 15], [92, 17, 54, 14]],
    point: [[92, -30, 78, 16]],
    press: [[92, -30, 60, 16], [140, -30, 18, 16, 'bend']],
  };
  function drawFingers(group, f) {
    while (group.firstChild) group.firstChild.remove();
    for (const [x, y, w, h, bend] of shapes[f] || []) {
      if (bend) sv('polygon', { points: `${x},${y} ${x + w},${y + 6} ${x + w},${y + h + 10} ${x},${y + h}`, fill: skin }, group);
      else {
        sv('polygon', { points: `${x},${y} ${x + w - 6},${y} ${x + w},${y + 6} ${x + w},${y + h} ${x},${y + h}`, fill: skin }, group);
        sv('rect', { x, y: y + h - 4, width: w, height: 4, fill: skinShade }, group);
      }
    }
    if (f === 'point' || f === 'press') {
      sv('polygon', { points: '92,-12 118,-12 126,-4 126,34 118,40 92,40', fill: skin }, group);
      sv('rect', { x: 92, y: 26, width: 34, height: 14, fill: skinShade }, group);
    }
  }
  function drawFist(group) {
    while (group.firstChild) group.firstChild.remove();
    for (const [i, y] of [-38, -19, 0, 19].entries()) {
      sv('polygon', { points: `86,${y} ${112 - i * 2},${y} ${122 - i * 2},${y + 8} ${122 - i * 2},${y + 15} 86,${y + 17}`, fill: i > 1 ? skinShade : skin }, group);
    }
  }
  let current = null;
  function apply(f) {
    if (f === current) return;
    current = f;
    if (f === 'grip') { drawFingers(fingersBack, null); drawFist(frontG || fingersBack); thumb.setAttribute('points', '30,-42 74,-58 96,-50 58,-30'); }
    else { if (frontG) while (frontG.firstChild) frontG.firstChild.remove(); drawFingers(fingersBack, f); thumb.setAttribute('points', '30,-42 60,-82 82,-76 60,-36'); }
  }
  const api = {
    front(parentLayer) { frontG = sv('g', {}, parentLayer); const f = current; current = null; apply(f || form); return api; },
    set({ x = 0, y = 0, angle = 0, form: f = form, op = 1, flip = false } = {}) {
      apply(f);
      const tr = `translate(${x},${y}) rotate(${angle}) scale(${flip ? -scale : scale},${scale})`;
      g.setAttribute('transform', tr); g.setAttribute('opacity', op);
      if (frontG) { frontG.setAttribute('transform', tr); frontG.setAttribute('opacity', op); }
    },
  };
  apply(form);
  return api;
}

/* ---------------- 声音（scripts/render.mjs 合成并混入 MP4）----------------
   sfx(场景名, 镜内秒, 名字, { gain, ... })：一次性音效。
   bed(场景名, 名字, { gain, from, to })：整场或一段氛围底（drone / pad_hope / pad_dark / city / alarm / heartbeat / steps）。 */
const SOUND_NAMES = ['drone', 'pad_hope', 'pad_dark', 'city', 'beep', 'beep_low', 'boom', 'whoosh', 'crack', 'glitch', 'cough', 'pluck',
  'bell', 'bell_low', 'alarm', 'heartbeat', 'steps', 'melody', 'riser', 'hum_rise', 'sweep', 'buzz'];
const CUES = [];
function sfx(sceneName, t, name, opts = {}) { CUES.push({ sceneName, t, name, ...opts }); }
function bed(sceneName, name, opts = {}) { CUES.push({ sceneName, t: opts.from ?? 0, name, bed: true, ...opts }); }

/* ---------------- 字幕 ---------------- */
const SUBS = [];
/** 台词里用 \n 换行；说话人为空时隐藏标签。口播同步用 {typewriter:false}。 */
function sub(sceneName, t0, t1, who, line, col = C.bone, { typewriter = true } = {}) {
  SUBS.push({ sceneName, t0, t1, who, line, col, typewriter });
}
function drawSubs(sceneName, t) {
  const s = SUBS.find(s => sceneName === s.sceneName && t >= s.t0 && t < s.t1);
  if (!s) {
    subBox.style.opacity = 0;
    return;
  }
  const k = Math.min(r01(t, s.t0, s.t0 + .25), 1 - r01(t, s.t1 - .2, s.t1));
  subBox.style.opacity = k;
  subBox.style.transform = `translateY(${(1 - out(r01(t, s.t0, s.t0 + .3))) * 12}px)`;
  subWho.textContent = s.who; subWho.style.display = s.who ? 'table' : 'none'; subWho.style.background = s.col; subWho.style.color = [C.ice, C.bone, C.serum, C.sky].includes(s.col) ? C.void : C.ice;
  const chars = Array.from(s.line);
  const n = s.typewriter ? Math.max(1, Math.floor(r01(t, s.t0, s.t0 + Math.min(1.2, chars.length * .07)) * chars.length)) : chars.length;
  subLine.textContent = chars.slice(0, n).join('');
}

/* ---------------- 驱动 ---------------- */
function start(title) {
  const byName = new Map();
  const scenes = SCENES.map(s => {
    if (byName.has(s.name) || !s.name || !Number.isFinite(s.dur) || s.dur <= 0 ||
        typeof s.setup !== 'function' || typeof s.render !== 'function') {
      throw new Error(`场景需要唯一名称、正数时长以及 setup 和 render 函数  ${s.name}`);
    }
    byName.set(s.name, s);
    s.setup.call(s);
    return { s, element: S.lastElementChild };
  });
  const elements = S.querySelectorAll(':scope > .scene');
  if (elements.length !== scenes.length || scenes.some((shot, i) => shot.element !== elements[i])) {
    throw new Error('每次 addScene 的 setup 需调用一次 scene() 创建场景');
  }
  for (const subtitle of SUBS) {
    const s = byName.get(subtitle.sceneName);
    if (!s || !Number.isFinite(subtitle.t0) || !Number.isFinite(subtitle.t1) ||
        subtitle.t0 < 0 || subtitle.t0 >= subtitle.t1 || subtitle.t1 > s.dur) {
      throw new Error(`字幕的起止时间需落在场景内  ${subtitle.sceneName}`);
    }
  }

  let startAt = 0;
  const starts = new Map(scenes.map(({ s }) => { const at = startAt; startAt += s.dur; return [s.name, at]; }));
  window.__scenes = scenes.map(({ s }) => ({ name: s.name, dur: s.dur, start: starts.get(s.name) }));
  window.__subs = SUBS.map(s => ({ ...s, at: starts.get(s.sceneName) + s.t0, until: starts.get(s.sceneName) + s.t1 }));
  window.__format = { w: STAGE_W, h: STAGE_H, portrait: PORTRAIT, safe: SAFE };
  window.__touches = CONTACTS.map(k => ({ sceneName: k.sceneName, t0: k.t0, t1: k.t1, label: k.c.label, anchor: k.anchor }));
  window.__cues = CUES.map(c => {
    const s = byName.get(c.sceneName);
    if (!s) throw new Error(`音效指向了不存在的场景  ${c.sceneName}`);
    if (!SOUND_NAMES.includes(c.name)) throw new Error(`没有这个音效：${c.name}。可用：${SOUND_NAMES.join(' ')}`);
    if (!(c.t >= 0 && c.t <= s.dur)) throw new Error(`音效时间需落在场景内  ${c.sceneName} ${c.name} ${c.t}`);
    const at = starts.get(c.sceneName) + c.t;
    return { ...c, at, until: c.bed ? starts.get(c.sceneName) + (c.to ?? s.dur) : undefined };
  });
  window.__inspect = () => {
    const sceneEl = [...S.querySelectorAll(':scope > .scene')].find(e => e.style.visibility === 'visible');
    const camEl = sceneEl?.querySelector('.cam');
    const box = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(v => Math.round(v)); };
    const chars = CHARS.filter(c => c.sceneElement === sceneEl && Number(c.w.style.opacity || 1) > .05).map(c => ({
      key: c.key, label: c.label, head: c.head ? box(c.head) : null, body: box(c.svg),
      sig: [c.w.style.transform, ...[c.head, c.eyes, c.armL, c.armR, c.torso].map(p => p?.getAttribute('transform') || '')].join('|'),
    }));
    const subOn = Number(subBox.style.opacity || 0) > .05 && subLine.textContent;
    const overlays = sceneEl ? [...sceneEl.querySelectorAll('[data-overlay]')].filter(e => Number(getComputedStyle(e).opacity) > .05).map(box) : [];
    const contacts = CONTACTS.filter(k => k.sceneName === SCENE_NAME && SCENE_T >= k.t0 && SCENE_T <= k.t1).map(k => {
      const at = anchorWorld(k.c, k.anchor);
      const goal = typeof k.target === 'function' ? k.target(SCENE_T) : k.target;
      return { label: k.c.label, anchor: k.anchor, gap: Math.hypot(at[0] - goal[0], at[1] - goal[1]), tol: k.tol };
    });
    const armAngles = CHARS.filter(c => c.sceneElement === sceneEl).flatMap(c => [['左', c.armL], ['右', c.armR]].filter(([, a]) => a).map(([side, a]) => {
      const m = /rotate\(([-\d.e]+)/.exec(a.getAttribute('transform') || '');
      return { label: c.label, side, deg: m ? Number(m[1]) : 0 };
    }));
    return { contacts, armAngles, scene: sceneEl?.id, cam: camEl?.dataset.cam || camEl?.style.transform || '', chars, overlays, sub: subOn ? box(subLine) : null, who: subOn ? box(subWho) : null };
  };

  let active;
  const shots = scenes.map(({ s, element }) => ({
    name: s.name,
    duration: s.dur,
    draw({ t, totalTime }) {
      if (active !== element) {
        if (active) active.style.visibility = 'hidden';
        element.style.visibility = 'visible';
        active = element;
      }
      flashMax = 0;
      FLASH.style.opacity = 0;
      SCENE_T = t; SCENE_NAME = s.name;
      s.render.call(s, t, totalTime);
      drawSubs(s.name, t);
    },
  }));
  Crimson.mount({ title, shots }, { animationKit: true, format: KIT_FORMAT });
}
