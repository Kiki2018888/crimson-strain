// 动作拆解示例：伸手 → 碰到把手 → 落锁（横屏，构建加 --aspect 16x9）。
// 对照 references/action-breakdown.md：看 → 走近 → 伸（刚体手臂小角度）→ 接触（touch 登记）→ 特写里抓和拧 → 物件响应 → 反应。
window.crimsonTitle = '落锁';

const PIVOT = [800, 690];           // 把手转轴（广角镜头）
const HANDLE = [900, 690];          // 手要握的位置：把手末端，不是转轴
const FEET = 1000;

/* 蔚蓝风格资料柜：圆角、深蓝、右侧 sky 轮廓光。lockOn 0..1 控制锁灯。 */
function cabinet(parent, { x = 250, top = 430, w = 590, h = 550 } = {}) {
  const box = el('div', { class: 'abs', style: `left:${x}px;top:${top}px;width:${w}px;height:${h}px` }, parent);
  el('div', { class: 'abs', style: `inset:0;background:${C.navy};border-radius:22px` }, box);
  el('div', { class: 'abs', style: `right:0;top:22px;bottom:22px;width:8px;background:${C.sky}` }, box);
  el('div', { class: 'abs', style: `left:30px;right:30px;top:26px;height:46px;background:${C.navyD};border-radius:10px;color:${C.iceS};font:700 26px/46px ${FONT.sans};text-align:center`, html: '非公开实验数据' }, box);
  for (const [l, r] of [[30, w / 2 + 6], [w / 2 + 6, 30]]) el('div', { class: 'abs', style: `left:${l}px;right:${r}px;top:94px;bottom:30px;background:#46526a;border-radius:14px` }, box);
  el('div', { class: 'abs', style: `left:${w / 2 + 6}px;right:30px;top:94px;bottom:${h * .62}px;background:#5d6b82;border-radius:14px 14px 0 0` }, box);
  const lock = el('div', { class: 'abs', style: `left:${w / 2 - 34}px;top:${h * .45}px;width:56px;height:70px;border-radius:12px;background:${C.navyD};border:4px solid #5d6b82` }, box);
  const lockCore = el('div', { class: 'abs', style: `left:14px;top:22px;width:20px;height:22px;border-radius:4px;background:#5d6b82` }, lock);
  return { box, lock, lockCore, set(on) {
    lockCore.style.background = on > .5 ? C.sky : '#5d6b82';
    lock.style.boxShadow = on > .5 ? `0 0 0 ${10 * on}px rgba(92,200,255,.25)` : 'none';
  } };
}
function handleBar(parent, x, y, deg, s = 1) {
  return `<g transform="translate(${x},${y}) rotate(${deg}) scale(${s})"><circle r="22" fill="#46526a"/><circle r="12" fill="${C.navyD}"/>
    <rect x="0" y="-9" width="120" height="18" rx="9" fill="${C.ice}"/><rect x="0" y="3" width="120" height="6" fill="${C.iceS}"/></g>`;
}

/* 广角：走近 → 看 → 伸手碰到把手 */
addScene('r1_reach', 6, function () {
  const { sc, cam } = scene('r1', C.deep);
  this.cam = cam;
  bgBlueRoom(cam, { floor: 860 });
  this.cab = cabinet(cam);
  this.handle = fxLayer(cam);
  this.prof = mkChar('char.zhonglao', cam, { x: 1700, y: FEET, s: 1.02, label: '钟老' });
  // 站位不靠目测：算出手臂外转约 22° 时手正好落在把手上的位置
  this.stand = standFor(this.prof, 'left', HANDLE, { angle: 22 });
  if (this.stand.heightGap > 12) throw new Error('把手高度够不着，挪把手或改用特写：差 ' + this.stand.heightGap + 'px');
  touch('r1_reach', 4.25, 6, this.prof, 'left', HANDLE);
  this.hud = hudText(sc, { x: 1240, y: 110, text: 'ARCHIVE B-07 · UNLOCKED' });
  hudCorners(sc);
}, function (t) {
  setCam(this.cam, K(t, [[0, 1.3], [6, 1.38]]), 960, 660);
  this.handle.innerHTML = handleBar(this.handle, ...PIVOT, 0);
  const walking = t < 2.9;
  this.prof.x = K(t, [[.3, 1700], [2.9, this.stand.x]], lin);
  const look = K(t, [[2.9, 0], [3.25, 1]]);
  const { ex, hr } = lookAt(this.prof, HANDLE, look);
  const reach = K(t, [[3.4, 0], [3.6, -.12], [4.25, 1]], out);   // 先往回收一点（预备），再伸出去
  pose(this.prof, walking ? walk(t, 1.2, .8) : {
    ...idle(t, .8), ex, hr: hr + idle(t, .8).hr * .3,
    al: reach * this.stand.deg,
    rot: -1.2 * reach,                      // 身体跟着手微微倾向目标：不是只有手臂在动
  });
  this.hud.set(t, .4);
});
bed('r1_reach', 'drone', { f: 55, gain: .55 });
bed('r1_reach', 'steps', { from: .3, to: 2.9, interval: .55 });
sfx('r1_reach', 4.25, 'beep', { f: 880 });

/* 特写：手握住把手 → 拧下 → 锁灯亮（物件比手晚 0.1 秒响应） */
addScene('r2_insert', 3.4, function () {
  const { sc, cam } = scene('r2', C.navyD);
  this.cam = cam;
  el('div', { class: 'abs', style: `left:-300px;top:-300px;right:-300px;bottom:-300px;background:#46526a` }, cam);
  el('div', { class: 'abs', style: `left:660px;top:-300px;width:16px;height:1800px;background:${C.navyD}` }, cam);
  this.lock = el('div', { class: 'abs', style: `left:560px;top:430px;width:110px;height:140px;border-radius:22px;background:${C.navyD};border:8px solid #5d6b82` }, cam);
  this.core = el('div', { class: 'abs', style: `left:30px;top:44px;width:34px;height:40px;border-radius:6px;background:#5d6b82` }, this.lock);
  const fx = fxLayer(cam);
  this.glow = sv('circle', { cx: 615, cy: 500, r: 120, fill: C.sky, opacity: 0 }, fx);
  this.hand = handInsert(fx, { of: 'char.zhonglao', side: 'left', scale: 1.5 });   // 袖子颜色自动和广角一致
  this.bar = sv('g', {}, fx);
  this.hand.front(fx);
  this.ring = ring(fx, C.sky, 6, 40, 200);
}, function (t) {
  setCam(this.cam, K(t, [[0, 1.02], [3.4, 1.08]]), 960, 560);
  const pivot = [960, 540];
  const turn = K(t, [[1.0, 0], [1.55, 55]], out);
  this.bar.innerHTML = handleBar(this.bar, ...pivot, turn, 2.6);
  const a = turn * Math.PI / 180;
  const grip = [pivot[0] + Math.cos(a) * 230, pivot[1] + Math.sin(a) * 230];
  const enter = K(t, [[0, 0], [.6, 1]], out);
  this.hand.set({
    x: lerp(1900, grip[0] + 60, enter), y: lerp(760, grip[1], enter),
    angle: turn * .8, flip: true, form: t < .7 ? 'open' : 'grip',
  });
  const on = r01(t, 1.65, 1.8);
  this.core.style.background = on > .5 ? C.sky : '#5d6b82';
  this.glow.setAttribute('opacity', on * (.18 + .1 * pulse(t, 1.2)));
  this.ring.set(t, 1.65, .6, 615, 500);
});
sfx('r2_insert', 0, 'whoosh', { gain: .3 });
sfx('r2_insert', .72, 'pluck', { f: 440 });
sfx('r2_insert', 1.0, 'sweep', { dur: .5 });
sfx('r2_insert', 1.65, 'beep', { f: 1320 });
bed('r2_insert', 'drone', { f: 55, gain: .45 });

/* 广角：收手 → 锁灯常亮 → 点头（反应） */
addScene('r3_locked', 4, function () {
  const { sc, cam } = scene('r3', C.deep);
  this.cam = cam;
  bgBlueRoom(cam, { floor: 860 });
  this.cab = cabinet(cam);
  this.handle = fxLayer(cam);
  this.prof = mkChar('char.zhonglao', cam, { x: 1700, y: FEET, s: 1.02, label: '钟老' });
  this.stand = standFor(this.prof, 'left', HANDLE, { angle: 22 });
  this.prof.x = this.stand.x;
  this.hud = hudText(sc, { x: 1240, y: 110, text: 'ARCHIVE B-07 · LOCKED', color: C.sky });
  hudCorners(sc);
}, function (t) {
  setCam(this.cam, K(t, [[0, 1.38], [4, 1.44]]), 960, 660);
  this.handle.innerHTML = handleBar(this.handle, ...PIVOT, 55);
  this.cab.set(1);
  const back = K(t, [[.2, 1], [.9, 0]]);
  const nod = t > 1.4 && t < 2.4 ? Math.max(0, Math.sin((t - 1.4) * Math.PI * 2)) * 5 : 0;
  const { ex, hr } = lookAt(this.prof, HANDLE, back);
  pose(this.prof, { ...idle(t, .8), ex, hr: hr + nod, hy: nod * 1.2, al: back * this.stand.deg, rot: -1.2 * back });
  this.hud.set(t, .3);
});
bed('r3_locked', 'drone', { f: 55, gain: .5 });
sfx('r3_locked', 1.4, 'beep_low', { gain: .3 });
