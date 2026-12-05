window.crimsonFilm = (() => {
  const { actor, art, mix, ramp, smooth, text } = Crimson;
  const box = (x, y, w, h, fill, opacity = 1) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" opacity="${opacity}"/>`;
  const poly = (points, fill, opacity = 1) =>
    `<polygon points="${points.join(' ')}" fill="${fill}" opacity="${opacity}"/>`;
  const line = (x1, y1, x2, y2, stroke, width = 1) =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${width}"/>`;

  function station(frame, floor) {
    const { w, h } = frame;
    const rail = floor - (frame.portrait ? 58 : 39);
    const ceiling = frame.portrait ? 156 : 95;
    const beams = [0.09, 0.32, 0.60, 0.84].map(p => {
      const x = w * p;
      return poly([`${x},0`, `${x + 32},0`, `${x + 155},${ceiling}`, `${x + 111},${ceiling}`], '#24242a') +
        box(x + 100, ceiling, 20, floor - ceiling, '#24242a', 0.64);
    }).join('');
    return box(0, 0, w, h, '#0b0b0d') + box(0, ceiling, w, rail - ceiling, '#16161a') +
      poly(['0,0', `${w},0`, `${w},${ceiling * 0.47}`, `0,${ceiling}`], '#1e1e23') + beams +
      box(0, rail, w, floor - rail, '#0b0b0d') +
      box(0, floor, w, h - floor, '#16161a') +
      poly([`0,${floor}`, `${w},${floor}`, `${w},${floor + 18}`, `0,${floor + 38}`], '#24242a') +
      [0.10, 0.35, 0.61, 0.83].map(p =>
        line(w * p, floor + 24, w * (p - 0.14), h, '#24242a', 2)).join('') +
      line(0, rail + 14, w, rail + 14, '#3a3a42', 2);
  }

  function trainSide(x, y, scale, open = 0) {
    const windows = [46, 159, 529, 657, 789, 921].map((left, i) =>
      `<path d="M${left} 71h84l10 12v66l-10 10h-84z" fill="#0b0b0d"/>
       <path d="M${left + 9} 81h60l10 10v49h-70z" fill="${i % 2 ? '#24242a' : '#3a3a42'}"/>
       <path d="M${left + 48} 81h21l10 10v49h-10z" fill="#16161a"/>`).join('');
    const door = `
      <path d="M268 59h194l18 18v177H250V77z" fill="#16161a"/>
      <path d="M274 74h182l12 13v156H262V87z" fill="#77736c"/>
      ${box(285, 92, 158, 107, '#bdb4a6')}
      ${box(285, 192, 158, 44, '#8a8278')}
      ${box(286, 241, 158, 9, '#ece6dc')}
      <g clip-path="url(#door-opening)">
        <g transform="translate(${-open * 102} 0)">
          ${box(262, 74, 104, 170, '#3a3a42')}
          ${poly(['281,91', '353,91', '353,153', '281,153'], '#16161a')}
          ${box(360, 89, 5, 150, '#16161a')}
        </g>
        <g transform="translate(${open * 102} 0)">
          ${box(366, 74, 102, 170, '#24242a')}
          ${poly(['378,91', '450,91', '450,153', '378,153'], '#16161a')}
          ${box(367, 89, 4, 150, '#0b0b0d')}
        </g>
      </g>`;
    return `<g transform="translate(${x} ${y}) scale(${scale})">
      <defs><clipPath id="door-opening"><path d="M274 74h182l12 13v156H262V87z"/></clipPath></defs>
      <path d="M32 27h967v248H13l-13-24V70z" fill="#24242a"/>
      <path d="M32 27h967v17H22z" fill="#3a3a42"/>
      <path d="M14 249h985v26H13l-13-24z" fill="#16161a"/>
      ${windows}
      ${box(16, 180, 983, 7, '#7d0a1e')}
      ${box(16, 192, 983, 2, '#3a3a42')}
      ${door}
      ${box(18, 201, 8, 29, '#ff3347', open > 0 ? 0.35 : 0.92)}
      ${box(16, 196, 13, 38, '#ff3347', 0.15)}
    </g>`;
  }

  function departureBoard({ portrait }, outage) {
    const x = portrait ? 57 : 104;
    const y = portrait ? 252 : 130;
    const span = portrait ? 330 : 396;
    return `<g transform="translate(${x} ${y})">
      <path d="M0 0h${span - 16}l16 16v106H0z" fill="#0b0b0d" stroke="#3a3a42" stroke-width="2"/>
      ${box(0, 0, 5, 122, outage ? '#ff3347' : '#7d0a1e')}
      ${text('23:59', { x: 22, y: 33, size: 20, font: 'mono', ink: 'steel' })}
      ${text(outage ? '站台照明中断' : '末班车', { x: 20, y: 94, size: portrait ? 36 : 44, ink: outage ? 'alarm' : 'bone' })}
    </g>`;
  }

  function blackout(frame) {
    const { w, h, t, portrait } = frame;
    const floor = portrait ? 904 : 558;
    const x = portrait ? 228 : 460;
    const trainX = mix(w * 0.86, w * 0.43, smooth(t, 0, 1.52));
    const outage = t >= 1.1;
    const fixtures = [0.12, 0.42, 0.74].map((p, i) => {
      const alpha = 1 - ramp(t, 0.54 + i * 0.16, 0.61 + i * 0.16);
      const left = w * p;
      const top = portrait ? 170 : 107;
      return poly([`${left},${top}`, `${left + w * 0.2},${top}`, `${left + w * 0.18},${top + 13}`, `${left - 11},${top + 13}`], '#ece6dc', alpha) +
        box(left, top + 18, w * 0.18, 4, '#7d0a1e', 1 - alpha);
    }).join('');
    return station(frame, floor) +
      trainSide(trainX, floor - (portrait ? 320 : 255), portrait ? 1.05 : 0.92) +
      box(0, 0, w, h, '#0b0b0d', 0.23 * smooth(t, 0.64, 1.08)) + fixtures +
      departureBoard(frame, outage) +
      art('hazard-tape', { x: w - 214, y: floor + 28, scale: 0.56, opacity: 0.58 }) +
      actor('civ-03', { x, feet: floor + 84, scale: portrait ? 0.76 : 0.61,
        pose: { eyes: { transform: `translate(${outage ? 2 : 0} 0)` } } });
  }

  function lightPose(power, lid = 0, press = 0) {
    return {
      cover: { transform: `translate(${lid * 166} 0)` },
      switch: { transform: `translate(0 ${press * 7})` },
      'lamp-core': { opacity: power },
      'lamp-halo': { opacity: power * 0.24 },
      'lamp-red': { opacity: 1 - power },
    };
  }

  function phonePoint(x, feet, scale, angle) {
    const radians = angle * Math.PI / 180;
    const handX = 5.5 * Math.cos(radians) - 167 * Math.sin(radians);
    const handY = 5.5 * Math.sin(radians) + 167 * Math.cos(radians);
    return [x + (52 + handX) * scale, feet + (284 + handY - 760) * scale];
  }

  function reach(frame) {
    const { w, h, portrait, t } = frame;
    const girl = { x: portrait ? 178 : 318, feet: portrait ? 978 : 666, scale: portrait ? 1.07 : 0.87 };
    const tech = { x: portrait ? 574 : 1029, feet: girl.feet + 7, scale: portrait ? 0.72 : 0.78 };
    const lift = smooth(t, 0.22, 1.23);
    const angle = -72 * lift;
    const [phoneX, phoneY] = phonePoint(girl.x, girl.feet, girl.scale, angle);
    const lampX = portrait ? 388 : 744;
    const lampY = portrait ? 350 : 270;
    const lampScale = portrait ? 0.49 : 0.56;
    const wallGlow = 0.17 * smooth(t, 0.75, 1.25);
    const beam = poly([`${phoneX},${phoneY - 4}`, `${lampX + 220 * lampScale},${lampY + 48 * lampScale}`,
      `${lampX + 220 * lampScale},${lampY + 230 * lampScale}`, `${phoneX},${phoneY + 5}`], '#ff3347', wallGlow);
    return station(frame, portrait ? 918 : 597) +
      poly([`${w * 0.40},0`, `${w},0`, `${w},${h * 0.78}`, `${w * 0.45},${h * 0.74}`], '#16161a') +
      line(w * 0.46, portrait ? 357 : 166, w, portrait ? 434 : 219, '#3a3a42', 3) +
      line(w * 0.46, portrait ? 370 : 179, w, portrait ? 447 : 232, '#7d0a1e', 2) +
      beam + art('platform-lamp', { x: lampX, y: lampY, scale: lampScale, pose: lightPose(0) }) +
      actor('technician', { ...tech,
        pose: { head: { transform: `rotate(${-4 * smooth(t, 1.28, 2.08)} 200 136)` },
          eyes: { transform: 'translate(-3 0)' },
          'arm-left': { transform: `rotate(${23 * smooth(t, 1.84, 3.2)} 107 222)` } } }) +
      actor('civ-03', { ...girl, pose: {
        'arm-right': { transform: `rotate(${angle} 252 284)` },
        eyes: { transform: 'translate(2 0)' },
      } });
  }

  function glove(x, y, grip) {
    return `<g transform="translate(${x} ${y})">
      <path d="M123-3 208-60 1150-194V151L173 67l-50-16z" fill="#3a3a42"/>
      <path d="M147 17l53 8 950 41v85L173 67l-50-16z" fill="#24242a"/>
      <path d="M125-4l27-18 19 79-29 16z" fill="#8a8a94"/>
      <path d="M154-22 208-60 1150-194v8L212-52l-56 38z" fill="#ff3347"/>
      <path d="M143-5l-32-18-41 3-31 23-39 ${grip ? 0 : 9}v13l62 1-16 18 11 14 32-8 54-1z" fill="#3a3a42"/>
      <path d="M62 21l27 5 54-9v24l-54 1-30 8-13-11z" fill="#24242a"/>
      <path d="M3 ${grip ? 0 : 9}l38-7 16 2-15 7-40 4z" fill="#8a8a94"/>
    </g>`;
  }

  function ignite(frame) {
    const { w, h, portrait, t } = frame;
    const scale = portrait ? 1.84 : 1.82;
    const x = w * (portrait ? 0.48 : 0.46) - 130 * scale;
    const y = h * 0.51 - 143 * scale;
    const arrive = smooth(t, 0.05, 0.47);
    const lid = smooth(t, 0.47, 1.08);
    const release = smooth(t, 1.09, 1.38);
    const press = smooth(t, 1.38, 1.71);
    const withdraw = smooth(t, 2.24, 2.78);
    const power = smooth(t, 1.62, 1.77);
    const handX = x + (mix(321, 128, arrive) + 166 * (lid - release) + 4 * press + 410 * withdraw) * scale;
    const handY = y + (225 - 30 * release + 8 * press - 24 * withdraw) * scale;
    return box(0, 0, w, h, '#16161a') +
      poly(['0,0', `${w * 0.34},0`, `${w * 0.80},${h}`, `0,${h}`], '#0b0b0d') +
      box(0, h * 0.77, w, 2, '#3a3a42') + box(0, h * 0.79, w, 5, '#7d0a1e', 0.7) +
      poly([`${x + 40},${y + 43}`, `${x + 440},${y + 43}`, `${x + 468},${y + 601}`, `${x},${y + 601}`], '#24242a') +
      art('platform-lamp', { x, y, scale, pose: lightPose(power, lid, press) }) +
      glove(handX, handY, lid < 0.95) +
      text('备用照明', { x: x + 24, y: y - 20, size: portrait ? 26 : 30, ink: 'steel' });
  }

  function board(frame) {
    const { w, portrait, t } = frame;
    const floor = portrait ? 812 : 535;
    const center = w * (portrait ? 0.53 : 0.60);
    const trainY = portrait ? 455 : 227;
    const scale = portrait ? 1.39 : 1.20;
    const opening = smooth(t, 0.1, 1.04);
    const walking = smooth(t, 0.81, 3.12);
    const stride = Math.sin(walking * Math.PI * 6) * Math.sin(Math.PI * walking);
    const startFoot = floor + (portrait ? 148 : 140);
    const endFoot = trainY + 253 * scale;
    const steps = {
      'leg-left': { transform: `rotate(${stride * 8} 181 496) translate(0 ${-Math.max(stride, 0) * 12})` },
      'leg-right': { transform: `rotate(${-stride * 8} 217 496) translate(0 ${-Math.max(-stride, 0) * 12})` },
      'arm-left': { transform: `rotate(${-stride * 6} 143 286)` },
      'arm-right': { transform: `rotate(${stride * 6} 255 286)` },
    };
    const beaconX = portrait ? 77 : 312;
    const beaconY = portrait ? 377 : 181;
    return station(frame, floor) +
      trainSide(center - 365 * scale, trainY, scale, opening) +
      box(beaconX - 5, beaconY - 84, 36, floor - beaconY + 148, '#16161a') +
      line(beaconX - 5, beaconY - 84, beaconX - 5, floor + 64, '#3a3a42', 2) +
      art('platform-lamp', { x: beaconX, y: beaconY, scale: 0.40, pose: lightPose(1, 1, 1) }) +
      actor('xiaoyu-back', { x: mix(center - (portrait ? 186 : 228), center, walking),
        feet: mix(startFoot, endFoot, walking) - Math.abs(stride) * 4,
        scale: mix(portrait ? 0.74 : 0.52, portrait ? 0.49 : 0.37, walking), pose: steps });
  }

  return {
    title: '末班车的灯',
    shots: [
      { name: '站台熄灯', duration: 3, draw: blackout },
      { name: '借手机光', duration: 3.2, draw: reach },
      { name: '按下开关', duration: 2.8, draw: ignite },
      { name: '车门打开', duration: 3.6, draw: board },
    ],
  };
})();
