/* =====================================================================
   CRIMSON STRAIN · 改编自用户提供的动画套件 engine/engine.js
   每帧按绝对时间求值，播放和逐帧定位由 Crimson.mount 负责。
   ===================================================================== */
const STAGE_W = 1080, STAGE_H = 1920;            // 9:16 竖屏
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
const S = el('div', { id: 'kit-stage' }, canvas);
el('div', { id: 'kit-flash' }, S);
const subBox = el('div', { id: 'kit-subs' }, S);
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
function scene(name, bg = C.void) { const sc = el('div', { class: 'scene', id: name, style: `background:${bg}` }, S); const cam = el('div', { class: 'cam' }, sc); return { sc, cam }; }
/** 镜头：把世界坐标 (cx,cy) 放到画面中心，缩放 s，附加偏移 (dx,dy)（用于震动） */
function setCam(cam, s, cx = 540, cy = 960, dx = 0, dy = 0) { cam.style.transform = `translate(${540 + dx}px,${960 + dy}px) scale(${s}) translate(${-cx}px,${-cy}px)`; }
/** 注册场景：setup 只运行一次（建元素），render(t,T) 每帧运行（t=场景内时间，T=全片时间） */
function addScene(name, dur, setup, render) { SCENES.push({ name, dur, setup, render }); }

/* ---------------- 角色骨架 ---------------- */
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
function wipe(sc, color = C.sky) { const w = el('div', { class: 'abs', style: `top:0;bottom:0;width:1400px;background:${color};z-index:9` }, sc);
  return { set(t, t0 = 0, dur = .55) { w.style.left = `${lerp(-1400, 1100, io(r01(t, t0, t0 + dur)))}px`; w.style.opacity = t >= t0 && t <= t0 + dur + .05 ? 1 : 0; } }; }
/** 红色警告横幅（上下警戒带 + 标题），.set(t,t0) 从左侧弹入 */
function hazardBanner(sc, { top = 300, tag = 'BSL-4<br>BREACH', title = '警告' } = {}) {
  const tape = `repeating-linear-gradient(135deg,${C.blood} 0 24px,${C.void} 24px 48px)`;
  const b = el('div', { class: 'abs', style: `left:0;right:0;top:${top}px;height:170px;z-index:5`, html:
    `<div style="position:absolute;left:0;right:0;top:0;height:22px;background:${tape}"></div>
     <div style="position:absolute;left:0;right:0;top:22px;height:126px;background:${C.dried};display:flex;align-items:center;padding-left:70px;gap:28px">
     <div class="mono" style="font-size:26px;color:${C.alarm};line-height:1.3">${tag}</div><div style="font-weight:900;font-size:66px">${title}</div></div>
     <div style="position:absolute;left:0;right:0;top:148px;height:22px;background:${tape}"></div>` }, sc);
  return { el: b, set(t, t0) { b.style.opacity = t >= t0 ? 1 : 0; b.style.transform = `translateX(${(1 - back(r01(t, t0, t0 + .5))) * -1100}px)`; } };
}
/** 滚动警戒带横条 + 中间文字（全城封锁类字幕卡） */
function tapeBanner(parent, { top = 1200, text = '' } = {}) {
  const tape = el('div', { class: 'abs', style: `left:-300px;right:-300px;top:${top}px;height:150px;background:repeating-linear-gradient(135deg,${C.blood} 0 34px,${C.void} 34px 68px)` }, parent);
  const bn = el('div', { class: 'abs', style: `left:150px;right:150px;top:${top + 18}px;height:114px;background:${C.void};text-align:center;font-weight:900;font-size:58px;line-height:114px`, html: text }, parent);
  return { set(t, t0) { const k = r01(t, t0, t0 + .4); tape.style.backgroundPosition = `${t * 120}px 0`; tape.style.opacity = k; bn.style.opacity = k; bn.style.transform = `scale(${.8 + .2 * back(k)})`; } };
}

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
      s.render.call(s, t, totalTime);
      drawSubs(s.name, t);
    },
  }));
  Crimson.mount({ title, shots }, { animationKit: true });
}
