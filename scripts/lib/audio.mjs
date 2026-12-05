// 赤疫音效合成：零依赖，纯 JS 生成 44.1kHz 单声道。名字与 references/01 第 5.7 节音效词表一致。
// render.mjs 从页面读出 window.__cues（由 film.js 里的 sfx()/bed() 登记），合成后混进 MP4。
import { writeFile } from 'node:fs/promises';

export const RATE = 44100;
const TAU = Math.PI * 2;

function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296 * 2 - 1;
  };
}
const buf = dur => new Float32Array(Math.max(1, Math.round(dur * RATE)));
const env = (i, n, attack, release) => {
  const t = i / RATE, end = n / RATE;
  return Math.min(1, t / Math.max(attack, 1e-4), (end - t) / Math.max(release, 1e-4));
};
function lowpass(x, cutoff) {
  const a = 1 - Math.exp(-TAU * cutoff / RATE);
  let y = 0;
  for (let i = 0; i < x.length; i++) { y += a * (x[i] - y); x[i] = y; }
  return x;
}
function highpass(x, cutoff) {
  const a = 1 - Math.exp(-TAU * cutoff / RATE);
  let low = 0;
  for (let i = 0; i < x.length; i++) { low += a * (x[i] - low); x[i] -= low; }
  return x;
}
const saw = p => 2 * (p - Math.floor(p + .5));

// —— 氛围底 ——
export function drone(dur, f = 46, amp = .24) {
  const x = buf(dur), n = x.length;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const lfo = .75 + .25 * Math.sin(TAU * .11 * t);
    x[i] = (saw(f * t) * .5 + saw(f * 1.006 * t) * .5 + Math.sin(TAU * f * 2 * t) * .3) * lfo * env(i, n, 1.2, 1.5) * amp;
  }
  return lowpass(lowpass(x, 420), 600);
}
export function pad(freqs, dur, amp = .5) {
  const x = buf(dur), n = x.length;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    let v = 0;
    for (const f of freqs) v += Math.sin(TAU * f * t) + .5 * Math.sin(TAU * f * 1.003 * t + 1) + .2 * Math.sin(TAU * f * 2 * t);
    x[i] = v / freqs.length * env(i, n, 1, 1.6) * amp * .35;
  }
  return lowpass(x, 2400);
}
export const padHope = (dur, amp = .5) => pad([220, 277.18, 329.63, 440], dur, amp);
export const padDark = (dur, amp = .6) => pad([55, 82.4, 110], dur, amp);
export function city(dur, amp = .5) {
  const r = rng(7), x = buf(dur), n = x.length;
  let b = 0;
  for (let i = 0; i < n; i++) {
    b = (b + .02 * r()) * .995;
    const t = i / RATE;
    x[i] = (b * 2.6 + .05 * Math.sin(TAU * 58 * t) * (.6 + .4 * Math.sin(TAU * .07 * t))) * env(i, n, 1, 1) * amp;
  }
  return lowpass(x, 900);
}
export function alarm(dur, amp = .22) {
  const x = buf(dur), n = x.length;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const f = Math.floor(t / .4) % 2 ? 720 : 960;
    x[i] = Math.sign(Math.sin(TAU * f * t)) * amp * env(i, n, .02, .1) * (.85 + .15 * Math.sin(TAU * 4 * t));
  }
  return lowpass(x, 3000);
}
export function heartbeat(dur, bpm = 72, amp = .9) {
  const x = buf(dur), beat = 60 / bpm;
  for (let start = 0; start < dur; start += beat) {
    for (const [off, gain] of [[0, 1], [.18, .7]]) addInto(x, thump(.22, 60, gain * amp), start + off);
  }
  return x;
}
export function steps(dur, interval = .55, amp = .6) {
  const x = buf(dur);
  for (let t = 0, k = 0; t < dur; t += interval, k++) addInto(x, thump(.12, 90 + (k % 2) * 14, amp, 3), t);
  return x;
}

// —— 一次性音效 ——
function thump(dur, f, amp = 1, seed = 1) {
  const x = buf(dur), n = x.length, r = rng(seed);
  for (let i = 0; i < n; i++) {
    const t = i / RATE, e = Math.exp(-t * 26);
    x[i] = (Math.sin(TAU * f * t * (1 - t * 1.5)) * e + r() * .15 * Math.exp(-t * 80)) * amp;
  }
  return lowpass(x, 700);
}
export function beep(f = 1000, dur = .12, amp = .5) {
  const x = buf(dur), n = x.length;
  for (let i = 0; i < n; i++) x[i] = Math.sin(TAU * f * i / RATE) * env(i, n, .004, .04) * amp;
  return x;
}
export const beepLow = () => {
  const x = buf(1.2), n = x.length;
  for (let i = 0; i < n; i++) { const t = i / RATE; x[i] = (Math.sin(TAU * 320 * t) + .3 * Math.sin(TAU * 640 * t)) * Math.exp(-t * 2.6) * env(i, n, .005, .2) * .6; }
  return x;
};
export function boom(dur = 1.4, f0 = 55, amp = 1) {
  const x = buf(dur), n = x.length, r = rng(3);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const f = f0 * (1 + 2.2 * Math.exp(-t * 18));
    phase += f / RATE;
    x[i] = (Math.sin(TAU * phase) * Math.exp(-t * 3.2 / dur) + r() * .5 * Math.exp(-t * 30)) * amp * env(i, n, .002, .3);
  }
  return lowpass(x, 1200);
}
export function whoosh(dur = .6, amp = .6) {
  const x = buf(dur), n = x.length, r = rng(11);
  for (let i = 0; i < n; i++) x[i] = r() * Math.sin(Math.PI * i / n) ** 2 * amp;
  return highpass(lowpass(x, 2600), 300);
}
export function crack(dur = 1.2, amp = .8) {
  const x = buf(dur), n = x.length, r = rng(5);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const pops = r() > .995 - .02 * Math.exp(-t * 4) ? r() * 1.5 : 0;
    x[i] = (r() * Math.exp(-t * 22) + pops * Math.exp(-t * 3)) * amp;
  }
  return highpass(x, 600);
}
export function glitch(dur = .35, amp = .5) {
  const x = buf(dur), n = x.length, r = rng(13);
  let hold = 0, v = 0;
  for (let i = 0; i < n; i++) {
    if (hold-- <= 0) { hold = 200 + Math.floor((r() + 1) * 900); v = Math.sign(r()) * (r() + 1) * .5; }
    const t = i / RATE;
    x[i] = (Math.round((v + .4 * Math.sign(Math.sin(TAU * (300 + 900 * (r() + 1)) * t))) * 4) / 4) * amp * env(i, n, .002, .03);
  }
  return lowpass(x, 5000);
}
export function cough(amp = .6) {
  const x = buf(.9);
  for (const [at, g] of [[0, 1], [.38, .8]]) {
    const r = rng(17 + at * 10), part = buf(.28), n = part.length;
    for (let i = 0; i < n; i++) part[i] = r() * Math.exp(-i / RATE * 14) * g * amp;
    addInto(x, lowpass(highpass(part, 250), 1800), at);
  }
  return x;
}
export function pluck(f = 660, dur = .8, amp = .5) {
  const x = buf(dur), r = rng(19), period = Math.max(2, Math.round(RATE / f));
  const line = Float32Array.from({ length: period }, () => r());
  for (let i = 0; i < x.length; i++) {
    const j = i % period, next = (j + 1) % period;
    x[i] = line[j] * amp;
    line[j] = (line[j] + line[next]) * .4975;
  }
  return x;
}
export function bell(f = 1760, dur = 2, amp = .4) {
  const x = buf(dur), n = x.length;
  const partials = [[1, 1, 1.2], [2.76, .5, 2], [5.4, .25, 3.4], [8.93, .12, 5]];
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    let v = 0;
    for (const [ratio, g, decay] of partials) v += Math.sin(TAU * f * ratio * t) * g * Math.exp(-t * decay * 2 / dur);
    x[i] = v * amp * .5 * env(i, n, .002, .3);
  }
  return x;
}
export function melody(notes, amp = .45) {
  const end = Math.max(...notes.map(([t]) => t)) + 1.5;
  const x = buf(end);
  for (const [t, f] of notes) addInto(x, bell(f, 1.2, amp), t);
  return x;
}
export function riser(dur = 2, amp = .5) {
  const x = buf(dur), n = x.length, r = rng(23);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    phase += (200 + 1400 * u * u) / RATE;
    x[i] = (r() * .5 + Math.sin(TAU * phase) * .5) * u ** 2 * amp * env(i, n, .01, .05);
  }
  return highpass(x, 120);
}
export function humRise(dur = 2, amp = .5) {
  const x = buf(dur), n = x.length;
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    phase += (80 + 160 * u) / RATE;
    x[i] = (Math.sin(TAU * phase) + .4 * saw(phase * 2)) * u * amp * env(i, n, .05, .08);
  }
  return lowpass(x, 1500);
}
export function sweep(dur = .8, amp = .35) {
  const x = buf(dur), n = x.length;
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    phase += (400 + 2000 * u) / RATE;
    x[i] = Math.sin(TAU * phase) * Math.sin(Math.PI * u) * amp;
  }
  return x;
}
export function buzz(dur = 1.5, amp = .3) {
  const x = buf(dur), n = x.length;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    x[i] = saw(120 * t) * (.7 + .3 * Math.sin(TAU * 31 * t)) * env(i, n, .1, .2) * amp;
  }
  return lowpass(x, 1800);
}

function addInto(target, source, at, gain = 1) {
  const offset = Math.round(at * RATE);
  for (let i = 0; i < source.length; i++) {
    const j = offset + i;
    if (j >= 0 && j < target.length) target[j] += source[i] * gain;
  }
}

// cue → 音频。默认增益取自 references/02 第 6 节。
const DEFAULT_GAIN = {
  drone: 1, pad_hope: 1, pad_dark: 1, city: .45, alarm: .45, heartbeat: .9, steps: .7,
  beep: .3, beep_low: .5, boom: .9, whoosh: .4, crack: .5, glitch: .4, cough: .5, pluck: .4,
  bell: .2, bell_low: .25, melody: .5, riser: .4, hum_rise: .4, sweep: .3, buzz: .3,
};
export function render(cue) {
  const len = cue.bed ? Math.max(.1, cue.until - cue.at) : cue.dur;
  switch (cue.name) {
    case 'drone': return drone(len, cue.f ?? 46);
    case 'pad_hope': return padHope(len);
    case 'pad_dark': return padDark(len);
    case 'city': return city(len);
    case 'alarm': return alarm(len ?? 2);
    case 'heartbeat': return heartbeat(len ?? 3, cue.bpm ?? 72);
    case 'steps': return steps(len ?? 2, cue.interval ?? .55);
    case 'beep': return beep(cue.f ?? 1000, cue.dur ?? .12);
    case 'beep_low': return beepLow();
    case 'boom': return boom(cue.dur ?? 1.4, cue.f ?? 55);
    case 'whoosh': return whoosh(cue.dur ?? .6);
    case 'crack': return crack(cue.dur ?? 1.2);
    case 'glitch': return glitch(cue.dur ?? .35);
    case 'cough': return cough();
    case 'pluck': return pluck(cue.f ?? 660);
    case 'bell': return bell(cue.f ?? 1760, cue.dur ?? 2);
    case 'bell_low': return bell(330, 3.5, .5);
    case 'melody': return melody(cue.notes ?? [[0, 523.3], [.4, 659.3], [.8, 784]]);
    case 'riser': return riser(cue.dur ?? 2);
    case 'hum_rise': return humRise(cue.dur ?? 2);
    case 'sweep': return sweep(cue.dur ?? .8);
    case 'buzz': return buzz(cue.dur ?? 1.5);
    default: throw new Error('没有这个音效 ' + cue.name);
  }
}

export async function mixToWav(cues, duration, path) {
  const out = buf(duration);
  for (const cue of cues) addInto(out, render(cue), cue.at, cue.gain ?? DEFAULT_GAIN[cue.name] ?? .5);
  let peak = 0;
  for (let i = 0; i < out.length; i++) { out[i] = Math.tanh(out[i] * 1.1); peak = Math.max(peak, Math.abs(out[i])); }
  const scale = peak > .89 ? .89 / peak : 1;
  const data = Buffer.alloc(44 + out.length * 2);
  data.write('RIFF', 0); data.writeUInt32LE(36 + out.length * 2, 4); data.write('WAVE', 8);
  data.write('fmt ', 12); data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(RATE, 24); data.writeUInt32LE(RATE * 2, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34);
  data.write('data', 36); data.writeUInt32LE(out.length * 2, 40);
  for (let i = 0; i < out.length; i++) data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, out[i] * scale)) * 32767), 44 + i * 2);
  await writeFile(path, data);
  return { peak, samples: out.length };
}
