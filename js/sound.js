import { compose, SONGS } from './music.js?v=14';

// 音はすべて、このファイルの計算で作る（録音や配布素材は使っていない）。
// 遊び始める前に全部作り終えるので、途中で読み込みは起きない。
const R = 22050;
let ctx, buf = {}, out, far, air, on = true, mus, songs = {}, tune = 'light', now, musOn = true;
const MUS = 1.1;

function make(sec, fn) {
  const b = ctx.createBuffer(1, Math.ceil(sec * R), R), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = fn(i / R, i) * Math.min(1, (d.length - i) / 200);
  return b;
}
const noise = k => { let y = 0; return () => (y += (Math.random() * 2 - 1 - y) * k); }; // k が小さいほどこもる
const sin = (f, t) => Math.sin(2 * Math.PI * f * t);

const RECIPES = {
  // 床を蹴る「ダン」
  kick: () => { const n = noise(.25); return make(.45, t => sin(95 - 60 * Math.min(1, t * 5), t) * Math.exp(-t * 13) * .95 + n() * Math.exp(-t * 34) * 1.1); },
  // 手が着く「パン」
  hands: () => { const n = noise(.75), m = noise(.3); return make(.3, t => n() * (Math.exp(-t * 60) + .55 * Math.exp(-Math.abs(t - .012) * 90)) * .8 + m() * Math.exp(-t * 26) * .7 + sin(180, t) * Math.exp(-t * 32) * .4); },
  // 着地の「トン」
  feet: () => { const n = noise(.2); return make(.4, t => sin(150 - 60 * Math.min(1, t * 8), t) * Math.exp(-t * 19) * .8 + n() * Math.exp(-t * 40) * .9); },
  // マットに沈む「ぼふっ」
  soft: () => { const n = noise(.07); return make(.8, t => n() * 3.2 * Math.min(1, t * 40) * Math.exp(-t * 7) + sin(58, t) * Math.exp(-t * 11) * .5); },
  // 腕の振り
  swing: () => { const n = noise(.16); return make(.42, t => n() * 1.1 * Math.sin(Math.PI * t / .42) ** 3); },
  ok: () => make(.35, t => (sin(880, t) + .4 * sin(1760, t)) * Math.exp(-t * 15) * .22 * Math.min(1, t * 300)),
  all: () => make(1.2, t => [523.25, 659.25, 783.99, 1046.5].reduce((a, f, i) => { const u = t - i * .09; return u < 0 ? a : a + (sin(f, u) + .3 * sin(2 * f, u)) * Math.exp(-u * 5) * .17 * Math.min(1, u * 200); }, 0)),
  tap: () => make(.08, t => sin(520, t) * Math.exp(-t * 60) * .3),
  // 体育館の空気
  room: () => { const n = noise(.02), N = 3 * R; const b = make(3, () => n() * 1.6), d = b.getChannelData(0); for (let i = 0; i < R / 2; i++) { const k = i / (R / 2); d[i] = d[i] * k + d[N - R / 2 + i | 0] * (1 - k); } return b; },
};

export async function loadSound(step) {
  const names = Object.keys(RECIPES), AC = window.AudioContext || window.webkitAudioContext;
  try {
    ctx = new AC({ latencyHint: 'interactive' });
    out = ctx.createGain(); out.gain.value = on ? 1 : 0; out.connect(ctx.destination);
    far = ctx.createBiquadFilter(); far.type = 'lowpass'; far.frequency.value = 18000; far.connect(out);
    mus = ctx.createGain(); mus.gain.value = musOn ? MUS : 0; mus.connect(far);
  } catch { ctx = null; }
  for (let i = 0; i < names.length; i++) {
    if (ctx) buf[names[i]] = RECIPES[names[i]]();
    step((i + 1) / names.length * .4);
    await new Promise(r => setTimeout(r));
  }
  const K = Object.keys(SONGS); if (ctx) for (const [i, k] of K.entries()) songs[k] = await compose(ctx, k, v => step(.4 + .6 * (i + v) / K.length));
  step(1);
}
// 最初に触れた時に、音を出せる状態にする
export function unlock() {
  if (!ctx) return;
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  if (!air) {
    air = ctx.createBufferSource(); air.buffer = buf.room; air.loop = true; air.loopEnd = 2.5;
    const g = ctx.createGain(); g.gain.value = .12; air.connect(g); g.connect(far); air.start();
    start();
  }
}
// 曲を替える。前の曲を小さくしながら、次の曲を頭から始める
function start() {
  const t = ctx.currentTime, m = ctx.createBufferSource(), g = ctx.createGain(); m.buffer = songs[tune]; m.loop = true;
  if (now) { now.g.gain.setTargetAtTime(0, t, .25); now.m.stop(t + 1.5); g.gain.value = 0; g.gain.setTargetAtTime(1, t + .3, .2); }
  m.connect(g); g.connect(mus); m.start(t + (now ? .3 : 0)); now = { m, g };
}
export function setTune(k) { if (k === tune) return; tune = k; if (ctx && now) start(); }
export function play(name, vol = 1, rate = 1, direct = false) {
  if (!ctx || !on || ctx.state !== 'running') return;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = buf[name]; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); g.connect(direct ? out : far); s.start();
}
// 飛んでいる間だけ、音を遠くする
export function distant(v) { if (ctx) far.frequency.setTargetAtTime(v ? 420 : 18000, ctx.currentTime, v ? .05 : .02); }
export function setSound(v) { on = v; if (ctx) out.gain.setTargetAtTime(v ? 1 : 0, ctx.currentTime, .02); }
export function setMusic(v) { musOn = v; if (ctx) mus.gain.setTargetAtTime(v ? MUS : 0, ctx.currentTime, .15); }
export function sleep(v) { if (ctx && air) (v ? ctx.suspend() : ctx.resume()).catch(() => {}); }
