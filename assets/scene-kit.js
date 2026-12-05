window.Crimson = (() => {
  const { colors, drawings, animation } = JSON.parse(document.getElementById('crimson-art').textContent);
  const parser = new DOMParser();
  const originals = new Map();
  let serial = 0;

  const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
  const ramp = (t, start, end) => clamp((t - start) / (end - start));
  const smooth = (t, start, end) => {
    const p = ramp(t, start, end);
    return p * p * (3 - 2 * p);
  };
  const mix = (from, to, p) => from + (to - from) * p;
  const escape = str => String(str).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const color = name => Object.hasOwn(colors, name) ? colors[name] : name;

  function original(name) {
    if (!Object.hasOwn(drawings, name)) throw new Error('找不到素材  ' + name);
    if (!originals.has(name)) {
      const src = parser.parseFromString(drawings[name], 'image/svg+xml').documentElement;
      const box = (src.getAttribute('viewBox') || '').trim().split(/[ ,]+/).map(Number);
      if (src.localName !== 'svg' || box.length !== 4 || box.some(n => !Number.isFinite(n)) ||
          box[2] <= 0 || box[3] <= 0) throw new Error('素材的 SVG 或 viewBox 无效  ' + name);
      originals.set(name, { src, box });
    }
    return originals.get(name);
  }

  function cloneArtwork(name, pose = {}) {
    const { src, box } = original(name);
    const copy = src.cloneNode(true);
    const ids = new Map();
    const prefix = 'art-' + (++serial) + '-';
    for (const node of [copy, ...copy.querySelectorAll('[id]')]) {
      if (!node.id) continue;
      const part = node.id;
      ids.set(part, prefix + part);
      node.id = ids.get(part);
      node.setAttribute('data-part', part);
      const edit = Object.hasOwn(pose, part) ? pose[part] : null;
      if (!edit) continue;
      for (const [attribute, value] of Object.entries(edit)) {
        const initial = node.getAttribute(attribute);
        node.setAttribute(attribute, attribute === 'transform' && initial ? value + ' ' + initial : String(value));
      }
    }
    for (const part of Object.keys(pose)) {
      if (!ids.has(part)) throw new Error(`素材 ${name} 没有图层 ${part}`);
    }
    if (ids.size) {
      for (const node of [copy, ...copy.querySelectorAll('*')]) {
        for (const attribute of node.attributes) {
          const value = attribute.value;
          const localRef = attribute.localName === 'href' && value.startsWith('#');
          attribute.value = localRef && ids.has(value.slice(1)) ? '#' + ids.get(value.slice(1)) :
            value.replace(/url\(#([^)]+)\)/g, (whole, id) => ids.has(id) ? 'url(#' + ids.get(id) + ')' : whole);
        }
      }
    }
    copy.setAttribute('width', box[2]);
    copy.setAttribute('height', box[3]);
    return { svg: copy, box };
  }

  function art(name, options = {}) {
    const { x = 0, y = 0, scale = 1, angle = 0, opacity = 1, anchor, pose = {} } = options;
    const { svg, box } = cloneArtwork(name, pose);
    const [ax, ay] = anchor || box;
    const transform = `translate(${x} ${y}) rotate(${angle}) scale(${scale}) translate(${box[0] - ax} ${box[1] - ay})`;
    return `<g data-asset="${escape(name)}" transform="${transform}" opacity="${opacity}">${svg.outerHTML}</g>`;
  }

  function actor(name, { x, feet, anchor = [200, 760], ...options }) {
    return art(name, { x, y: feet, anchor, ...options });
  }

  function text(value, { x, y, size = 32, ink = 'bone', weight = 700, align = 'start', font = 'sans' }) {
    const stack = {
      sans: "'Noto Sans SC','Microsoft YaHei','PingFang SC',sans-serif",
      display: "'Oswald','Bahnschrift Condensed','Arial Narrow','Noto Sans SC','Microsoft YaHei',sans-serif",
      mono: "'JetBrains Mono',Consolas,monospace",
    };
    return `<text x="${x}" y="${y}" text-anchor="${align}" fill="${color(ink)}" font-size="${size}" font-weight="${weight}" font-family="${stack[font]}">${escape(value)}</text>`;
  }

  function mount(film, { animationKit = false, format = { w: 1080, h: 1920 } } = {}) {
    if (!film?.title || !Array.isArray(film.shots) || !film.shots.length) {
      throw new Error('剧情需要 title 和至少一个镜头');
    }
    let duration = 0;
    const shots = film.shots.map(shot => {
      if (!Number.isFinite(shot.duration) || shot.duration <= 0 || typeof shot.draw !== 'function') {
        throw new Error('镜头需要正数 duration 和 draw 函数');
      }
      const start = duration;
      duration += shot.duration;
      return { ...shot, start, end: duration };
    });

    const q = new URLSearchParams(location.search);
    const capture = q.get('cap') === '1';
    const landscape = { w: 1280, h: 720, width: 1920, height: 1080, portrait: false };
    const portrait = { w: 720, h: 1280, width: 1080, height: 1920, portrait: true };
    const kitFrame = { w: format.w, h: format.h, width: format.w, height: format.h, portrait: format.h > format.w };
    const stage = document.getElementById('stage');
    const play = document.getElementById('play');
    const seekbar = document.getElementById('seekbar');
    const position = document.getElementById('position');
    const chapters = document.getElementById('shots');
    const layout = document.getElementById('aspect');
    let frame, now = 0, playing = false, origin, animationFrame;

    document.title = film.title;
    document.body.toggleAttribute('data-capture', capture);
    stage.setAttribute('aria-label', film.title);
    seekbar.max = duration;
    layout.value = animationKit || q.get('aspect') === '9x16' ? '9x16' : '16x9';
    layout.hidden = animationKit;
    for (const [i, shot] of shots.entries()) {
      chapters.add(new Option(shot.name || `镜头 ${i + 1}`, String(i)));
    }

    function seek(seconds) {
      now = clamp(Number.isFinite(seconds) ? seconds : 0, 0, duration);
      const active = shots.findIndex(shot => now < shot.end);
      const index = active < 0 ? shots.length - 1 : active;
      const shot = shots[index];
      const t = now - shot.start;
      stage.setAttribute('data-shot', String(index + 1));
      const frameAtTime = { ...frame, t, p: t / shot.duration, duration: shot.duration, totalTime: now };
      if (animationKit) shot.draw(frameAtTime);
      else {
        serial = 0;
        stage.innerHTML = shot.draw(frameAtTime);
      }
      if (!capture) {
        position.value = `${now.toFixed(2)} / ${duration.toFixed(2)} s`;
        seekbar.value = now;
        chapters.value = String(index);
      }
    }

    function configureAspect() {
      frame = animationKit ? kitFrame : layout.value === '9x16' ? portrait : landscape;
      stage.setAttribute('viewBox', `0 0 ${frame.w} ${frame.h}`);
      stage.style.setProperty('--ratio', `${frame.w}/${frame.h}`);
      window.__size = { width: frame.width, height: frame.height };
      seek(now);
    }

    function toggle(value) {
      playing = value;
      play.textContent = playing ? '暂停' : '播放';
      cancelAnimationFrame(animationFrame);
      if (!playing) return;
      if (now >= duration) seek(0);
      origin = performance.now() - now * 1000;
      animationFrame = requestAnimationFrame(tick);
    }

    function tick(stamp) {
      if (!playing) return;
      seek((stamp - origin) / 1000);
      if (now < duration) animationFrame = requestAnimationFrame(tick);
      else toggle(false);
    }

    window.__dur = duration;
    window.__seek = seconds => {
      toggle(false);
      seek(seconds);
    };
    configureAspect();
    if (capture) return;
    play.addEventListener('click', () => toggle(!playing));
    seekbar.addEventListener('input', () => window.__seek(seekbar.valueAsNumber));
    chapters.addEventListener('change', () => window.__seek(shots[Number(chapters.value)].start));
    layout.addEventListener('change', configureAspect);
    if (q.get('play') !== '0') document.fonts.ready.then(() => toggle(true));
  }

  return { actor, art, clamp, color, mix, ramp, smooth, text, mount, cloneArtwork, animation };
})();
