// 技能样例明确使用阿哲的原画。动作从同一个扫描器屏幕锚点取坐标。
window.crimsonTitle = '门禁扫描';

addScene('s1_scan', 4.2, function () {
  const { cam } = scene('scan', C.navyD);
  this.cam = cam;
  rect(cam, -150, 1240, 1400, 800, C.deep);
  rect(cam, -150, 1240, 1400, 5, C.navy);
  rect(cam, 670, 285, 325, 960, C.deep, 'border:8px solid #253960;border-radius:28px');
  rect(cam, 830, 320, 6, 890, C.navy);
  rect(cam, 666, 920, 80, 178, C.navy, 'border:5px solid #253960;border-radius:14px');
  this.indicator = rect(cam, 688, 951, 36, 7, C.sky, 'border-radius:4px');
  this.actor = mkChar('char.azhe', cam, { x: 372, y: 1465, s: 1.3 });
  const [x, y, group] = assetAnchor(this.actor, 'scanner_screen');
  this.light = attachGlow(this.actor, group, x, y, { r: 16, core: 5, color: C.sky });
  this.ring = ring(fxLayer(cam), C.sky, 5, 24, 102);
}, function (t) {
  const responseAt = 2.0;
  setCam(this.cam, K(t, [[0, 1], [4.2, 1.08]]), 535, 945);
  pose(this.actor, {
    ...idle(t, .4),
    x: K(t, [[0, 0], [.6, 0], [1.7, 40]]),
    hr: K(t, [[0, 0], [1.1, 1.5], [2.5, 1.5], [3.8, -2]]),
    ar: K(t, [[0, 0], [.6, 0], [1.7, -22], [2.7, -22], [3.8, 0]]),
  });
  const scan = r01(t, 1.55, 1.85) * (1 - r01(t, 2.65, 2.95));
  this.light.set(scan * (.65 + .35 * pulse(t, 1.8)));
  this.ring.set(t, responseAt, .5, ...anchorWorld(this.actor, 'scanner_screen'));
  this.indicator.style.opacity = .25 + .75 * r01(t, responseAt, responseAt + .2);
});
bed('s1_scan', 'drone', { f: 55, gain: .6 });
sfx('s1_scan', .6, 'whoosh', { gain: .25 });
sfx('s1_scan', 1.55, 'sweep');
sfx('s1_scan', 2.0, 'beep', { f: 1320 });
