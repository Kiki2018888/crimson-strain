// 第 0 集《零号样本》—— 参考样片。逐场对应 script.yaml。
// 写新片子时照这个结构：setup 只建元素，render 只按时间 t 改属性；每场都有 setCam 推镜、idle 待机、声音。
window.crimsonTitle = '零号样本';

/* s1 冷开场：心电线 → 徽记亮起 → HUD */
addScene('s1_cold', 4, function () {
  const { sc, cam } = scene('s1', C.void);
  this.cam = cam;
  bgData(cam, { hex: .2 });
  hudCorners(sc);
  this.ecg = ecgLine(cam, { x: 90, y: 820, w: 900, amp: 120 });
  this.sigil = img('prop.sigil', cam, 'left:440px;top:1010px;width:200px;height:200px;opacity:0');
  const fx = fxLayer(cam);
  this.halo = sv('circle', { cx: 540, cy: 1110, r: 170, fill: C.alarm, opacity: 0 }, fx);
  this.hud = hudText(sc, { x: 100, y: 300, text: 'NOX BIOTECH · LAB-07 · 03:12' });
  this.hud2 = hudText(sc, { x: 100, y: 348, text: 'SUBJECT CS-0 / STATUS: UNKNOWN', color: C.alarm });
}, function (t) {
  setCam(this.cam, K(t, [[0, 1], [4, 1.06]]), 540, 960);
  this.ecg.set(t, .2, 2);
  const fl = r01(t, 2.4, 2.7) * (1 - r01(t, 2.7, 3.4) * .6) + (t > 3.4 ? .4 + .1 * Math.sin(t * 6) : 0);
  this.sigil.style.opacity = r01(t, 2.4, 2.6);
  this.sigil.style.transform = `scale(${.8 + .2 * back(r01(t, 2.4, 2.9))})`;
  this.halo.setAttribute('opacity', fl * .3);
  this.halo.setAttribute('r', 150 + 30 * fl);
  this.hud.set(t, .4);
  this.hud2.set(t, 1.6);
});
bed('s1_cold', 'drone');
for (const at of [.62, 1.29, 1.96]) sfx('s1_cold', at, 'beep');
sfx('s1_cold', 2.4, 'hum_rise', { dur: 1.2 });
sfx('s1_cold', 3.85, 'boom');

/* s2 实验室：林澈看样本 → 样本加速跳动 → 管子裂开（冲击推镜 + 震动 + 粒子 + 闪光 + 警报框） */
addScene('s2_lab', 7, function () {
  const { sc, cam } = scene('s2', C.void);
  this.cam = cam;
  bgLab(cam, { floor: 1500 });
  img('prop.monitor.red', cam, 'left:40px;top:360px;width:520px;height:390px');
  bench(cam, -300, 1500, 1700);
  this.sci = mkChar('char.linche', cam, { x: 600, y: 2230, s: 2.35, label: '林澈' });
  const [vx, vy, vg] = assetAnchor(this.sci, 'vial');
  this.vial = attachGlow(this.sci, vg, vx, vy, { r: 46, core: 14 });
  this.P = pool(fxLayer(cam), 40, C.alarm);
  this.border = alarmBorder(sc);
}, function (t) {
  const [dx, dy] = shake(t, 4.4, 1, 24);
  setCam(this.cam, K(t, [[0, 1], [4.3, 1.08], [4.45, 1.16], [7, 1.12]]), 600, 900, dx, dy);
  const id = idle(t, .3);
  const scared = t > 4.2 && t < 6.4;
  pose(this.sci, {
    ...id,
    ar: K(t, [[.6, 0], [1.6, -12], [4.2, -12], [4.35, -20], [4.6, 4], [4.9, -6]]),
    hr: K(t, [[2.6, 0], [3.4, 5], [4.2, 5], [4.4, 0]]),
    y: K(t, [[4.2, 0], [4.35, 14], [4.5, -30], [4.85, 0]]),
    es: K(t, [[4.2, 1], [4.35, 1.3], [6.4, 1.3], [7, 1.12]]),
    blink: scared ? 1 : id.blink,
  });
  const beat = r01(t, 1.2, 1.6) * (.35 + .65 * pulse(t, t < 3 ? .8 : 1.9, 3));
  this.vial.set(t < 4.4 ? beat : 0, 1 + .3 * beat);
  burst(this.P, t, 4.4, ...anchorWorld(this.sci, 'vial'));
  flashAt(t, 4.4, .35, C.alarm, .9);
  this.border.set(t > 4.5, t);
});
sub('s2_lab', 1.1, 4.35, '林澈', '……它在自己变异？', C.blood);
bed('s2_lab', 'drone');
bed('s2_lab', 'heartbeat', { from: 1.2, to: 4.4, bpm: 84 });
sfx('s2_lab', 4.4, 'crack');
sfx('s2_lab', 4.45, 'boom');
bed('s2_lab', 'alarm', { from: 4.6 });

/* s3 办公室：档案卡介绍诺克斯 → 义眼亮起（下决定）→ 一句封锁令；镜头推到脸上 */
addScene('s3_boss', 7, function () {
  const { sc, cam } = scene('s3', C.void);
  this.cam = cam;
  bgOffice(cam, { floor: 1560 });
  this.boss = mkChar('char.boss', cam, { x: 560, y: 1800, s: 1.55, label: '诺克斯' });
  const [ex, ey, eg] = assetAnchor(this.boss, 'cyber_eye');
  this.eye = attachGlow(this.boss, eg, ex, ey, { r: 24, core: 7 });
  this.card = dossier(sc, { who: 'char.boss', name: '维克多·诺克斯', en: 'VICTOR NOX', rows: [['ROLE', 'NOX 生物 CEO'], ['AGE', '58'], ['NOTE', '右眼为义眼']], status: 'THREAT · EXTREME', level: 5, file: 'FILE 01', y: 230 });
}, function (t) {
  setCam(this.cam, K(t, [[0, 1.04], [7, 1.3]]), K(t, [[0, 560], [7, 590]]), K(t, [[0, 980], [7, 800]]));
  pose(this.boss, { ...idle(t, .7), hr: K(t, [[3.3, 0], [3.8, -3]]) });
  const fl = r01(t, 3.6, 3.9) * (1 - r01(t, 3.9, 4.8) * .6) + (t > 4.8 ? .4 + .2 * Math.sin(t * 6) : 0);
  this.eye.set(fl, 1 + .5 * fl);
  this.card.set(t, .3, 2.4);
});
sub('s3_boss', 2.6, 6.95, '诺克斯', '封锁消息。\n今晚什么都没发生。', C.blood);
bed('s3_boss', 'drone', { f: 41 });
sfx('s3_boss', .3, 'whoosh');
sfx('s3_boss', 2.4, 'whoosh', { gain: .25 });
sfx('s3_boss', 3.6, 'beep_low');
sfx('s3_boss', 6.85, 'boom');

/* s4 街头：零号病人拖步走进人群、身后飘孢子 → 刘芳擦肩后咳嗽 → 陈默回头 → 感染数飙升 → 爆发标题卡 */
addScene('s4_street', 8, function () {
  const { sc, cam } = scene('s4', C.void);
  this.cam = cam;
  this.street = bgStreet(cam, { floor: 1500 });
  this.chen = mkChar('char.chenmo', cam, { x: 880, y: 1690, s: 1.1, label: '陈默' });
  this.liu = mkChar('char.liufang', cam, { x: 1200, y: 1740, s: 1.2, flip: -1, label: '刘芳' });
  this.zero = mkChar('char.zero', cam, { x: -150, y: 1770, s: 1.25, label: '零号病人' });
  this.P = pool(fxLayer(cam), 24, C.alarm);
  this.count = counter(sc, { x: 90, y: 110, label: 'INFECTED · 感染', to: 1284 });
  this.alert = alertTitle(sc, { kind: 'crisis', tag: 'BSL-4 · CONTAINMENT BREACH', en: 'OUTBREAK', cn: '爆发', note: '第七实验室 · 03:12 · 样本 CS-0', top: 300 });
}, function (t) {
  setCam(this.cam, K(t, [[0, 1], [8, 1.05]]), 540, 1100);
  this.street.far.style.transform = `translateX(${-t * 6}px)`;
  this.street.near.style.transform = `translateX(${-t * 14}px)`;
  const zx = b => lerp(-150, 300, r01(b, 0, 6));
  this.zero.x = zx(t);
  const w = walk(t, .8, 3);
  pose(this.zero, t < 6 ? { ...w, rot: w.rot * 1.8 + 3, bob: w.bob * .6, hr: 4 + w.hr } : { ...idle(t, 3), rot: 3, hr: 4 });
  trail(this.P, t, .5, b => [zx(b) + 26 * 1.25, 1770 - 564 * 1.25], { interval: .3, drift: [-80, -220] });
  this.liu.x = lerp(1200, 610, r01(t, .6, 4.6));
  const coughing = t > 4.8 && t < 5.8;
  pose(this.liu, t < 4.6 ? walk(t, 1.9, 5) : {
    ...idle(t, 5),
    rot: K(t, [[4.8, 0], [4.95, -7], [5.1, 2], [5.25, -6], [5.4, 1], [5.8, 0]]),
    hr: coughing ? -6 : 0, blink: coughing ? .15 : 1,
  });
  pose(this.chen, { ...idle(t, 1.4), hr: K(t, [[5.0, 0], [5.5, 6]]), ex: K(t, [[5.0, 0], [5.3, -5]]) });
  this.count.set(t, 1.0, 5.5);
  this.alert.set(t, 6.2);
});
bed('s4_street', 'city');
bed('s4_street', 'steps', { to: 6, interval: .62 });
sfx('s4_street', 4.9, 'cough');
sfx('s4_street', 6.2, 'boom');
bed('s4_street', 'alarm', { from: 6.2 });

/* s5 抗体：蓝色擦除转场 → 孢子飘向小满 → 腕带青光、冲击环把孢子弹开 → 希望标题卡 */
addScene('s5_hope', 6, function () {
  const { sc, cam } = scene('s5', C.deep);
  this.cam = cam;
  bgBlueRoom(cam, { floor: 1500 });
  this.kid = mkChar('char.xiaoman', cam, { x: 540, y: 1640, s: 1.55, label: '小满' });
  const [wx, wy, wg] = assetAnchor(this.kid, 'wristband');
  this.band = attachGlow(this.kid, wg, wx, wy, { r: 40, core: 10, color: C.serum });
  const fx = fxLayer(cam);
  this.ring = ring(fx, C.serum, 8, 30, 300);
  this.P = pool(fx, 14, C.alarm);
  this.alert = alertTitle(sc, { kind: 'hope', tag: 'SERUM · TRIAL 01 · CONFIRMED', en: 'CURE', cn: '血清', note: '抗体来源：免疫儿童 小满', top: 290 });
  this.wipe = wipe(sc, C.sky);
}, function (t) {
  setCam(this.cam, K(t, [[0, 1], [6, 1.1]]), 540, 1260);
  const id = idle(t, .5);
  pose(this.kid, {
    ...id, hr: 0,
    y: K(t, [[.7, 0], [.85, 10], [1.1, -12], [1.4, 0]]),
    es: K(t, [[1.2, 1], [1.4, 1.2], [2.4, 1.2], [2.8, 1]]),
    blink: t > 3.2 && t < 3.35 ? .1 : t > 1.2 && t < 2.6 ? 1 : id.blink,
  });
  const fl = r01(t, 2.4, 2.7) * (1 - r01(t, 2.7, 3.6) * .6) + (t > 3.6 ? .4 + .2 * Math.sin(t * 6) : 0);
  this.band.set(fl, 1 + .5 * fl);
  const [bx, by] = anchorWorld(this.kid, 'wristband');
  this.ring.set(t, 2.4, .9, bx, by);
  this.P.forEach((g, i) => {
    const a = -Math.PI * (.15 + .7 * rnd(i + 40)) + (i % 2 ? Math.PI : 0) * .0;
    const dir = [Math.cos(a) * (i % 2 ? -1 : 1), Math.sin(a)];
    const near = 90 + 30 * rnd(i);
    if (t < 2.4) {
      const u = io(r01(t, .2 + i * .07, 2.4));
      place(g, bx + dir[0] * lerp(760, near, u), by + dir[1] * lerp(760, near, u), .7 + .5 * rnd(i + 2), r01(t, .2 + i * .07, .5 + i * .07));
    } else {
      const u = out(r01(t, 2.4, 3.4));
      place(g, bx + dir[0] * (near + 650 * u), by + dir[1] * (near + 650 * u), .9, 1 - u);
    }
  });
  this.alert.set(t, 3.4);
  this.wipe.set(t, 0, .55);
});
bed('s5_hope', 'pad_hope');
sfx('s5_hope', 0, 'whoosh');
sfx('s5_hope', .8, 'pluck', { f: 523.3 });
sfx('s5_hope', 2.4, 'bell', { f: 1760 });
sfx('s5_hope', 3.4, 'bell', { f: 2217 });

/* s6 片名卡：黑场硬切 + 悬念 */
addScene('s6_title', 4, function () {
  const { sc, cam } = scene('s6', C.void);
  this.cam = cam;
  this.card = titleCard(sc, { title: '零号样本', en: 'PATIENT ZERO', ep: 'CRIMSON STRAIN · EP.00', tail: '它还在城里。' });
}, function (t) {
  setCam(this.cam, K(t, [[0, 1], [4, 1.03]]));
  this.card.set(t, 0);
});
bed('s6_title', 'pad_dark');
sfx('s6_title', 0, 'boom', { dur: 3.5, f: 60 });
sfx('s6_title', .2, 'bell_low');
