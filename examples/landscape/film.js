// 横屏示例（1920×1080）：构建时加 --aspect 16x9。演示横屏站位——人物放左 1/3 或右 1/3，另一侧放档案卡和 HUD。
window.crimsonTitle = '横屏示例';

addScene('l1_lab', 6, function () {
  const { sc, cam } = scene('l1', C.void);
  this.cam = cam;
  bgLab(cam, { floor: 880 });
  img('prop.microscope.red', cam, 'left:1180px;top:430px;width:420px;height:315px');
  bench(cam, 1050, 745, 900, 200);
  this.sci = mkChar('char.linche', cam, { x: 520, y: 1260, s: 1.4, label: '林澈' });
  const [vx, vy, vg] = assetAnchor(this.sci, 'vial');
  this.vial = attachGlow(this.sci, vg, vx, vy, { r: 46, core: 14 });
  this.card = dossier(sc, { who: 'char.linche', name: '林澈', en: 'DR. LIN CHE', rows: [['ROLE', '首席病毒学家'], ['LAB', 'NOX · 07']], status: 'EXPOSURE', level: 2, file: 'FILE 02', x: 1180, y: 110 });
  this.hud = hudText(sc, { x: 1180, y: 960, text: 'SAMPLE CS-0 · 03:12' });
  hudCorners(sc);
}, function (t) {
  setCam(this.cam, K(t, [[0, 1], [6, 1.05]]), 760, 560);
  pose(this.sci, { ...idle(t, .3), ar: K(t, [[.8, 0], [1.8, -12]]), hr: K(t, [[2.4, 0], [3.2, 4]]) });
  this.vial.set(r01(t, 1.6, 2.0) * (.4 + .6 * pulse(t, 1.4, 3)));
  this.card.set(t, .4, 5.2);
  this.hud.set(t, 1.2);
});
sub('l1_lab', 1.4, 5.95, '林澈', '样本的心跳……\n比昨天快了一倍。', C.blood);
bed('l1_lab', 'drone');
sfx('l1_lab', .4, 'whoosh');
bed('l1_lab', 'heartbeat', { from: 1.6, bpm: 96 });

addScene('l2_alert', 5, function () {
  const { sc, cam } = scene('l2', C.void);
  this.cam = cam;
  bgOffice(cam, { floor: 900 });
  this.boss = mkChar('char.boss', cam, { x: 1440, y: 1020, s: .98, label: '诺克斯' });
  const [ex, ey, eg] = assetAnchor(this.boss, 'cyber_eye');
  this.eye = attachGlow(this.boss, eg, ex, ey, { r: 24, core: 7 });
  this.alert = alertTitle(sc, { kind: 'crisis', tag: 'NOX · LEVEL 5 · LOCKDOWN', en: 'SEALED', cn: '封锁', note: '所有出口在 03:15 关闭', top: 140, w: 960 });
  this.border = alarmBorder(sc);
}, function (t) {
  setCam(this.cam, K(t, [[0, 1], [5, 1.08]]), 1300, 560);
  pose(this.boss, { ...idle(t, .7), hr: K(t, [[1.0, 0], [1.5, -3]]) });
  const fl = r01(t, 1.2, 1.5) * (1 - r01(t, 1.5, 2.4) * .6) + (t > 2.4 ? .4 + .2 * Math.sin(t * 6) : 0);
  this.eye.set(fl, 1 + .5 * fl);
  this.alert.set(t, 2.4);
  this.border.set(t > 2.4, t);
});
bed('l2_alert', 'drone', { f: 41 });
sfx('l2_alert', 1.2, 'beep_low');
sfx('l2_alert', 2.4, 'boom');
bed('l2_alert', 'alarm', { from: 2.4 });
