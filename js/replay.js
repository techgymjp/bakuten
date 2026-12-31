// お手本の動き、よくある動き、見くらべの再生
import { CFG } from './config.js?v=12';
import { solve, clamp } from './body.js?v=12';
import { Game, guidePoint } from './game.js?v=12';

// 人の代わりに操作する。fault を渡すと、よくある動きをわざとする
export function pilot(g) {
  const st = g.st, h = g.pt / g.sp.hold, tuck = g.up2, F = g.fault;
  if (st === 'ready' && g.ei && g.down) { g.release(); return; }
  if (g.el === 'bridge') {
    const at = u => guidePoint(clamp(u), 'bridge');
    if (st === 'ready') g.press(...at(0), .5); else if (st === 'lift') g.move(...at(g.pt / 2.2), .5); else if (st === 'down' && g.down) { g.move(...at(1 - g.pt / 2.2), .5); if (g.bs < .02) g.release(); }
    return;
  }
  if (g.el === 'kick') {
    const at = u => guidePoint(clamp(u), 'kick'); if (st === 'ready') g.press(CFG.kick.x, .1, .5); else if (st === 'over') { if (g.down && !g.stroke.length) g.release(); else if (!g.stroke.length) { if (g.pt > .2) g.press(...at(0), .5); } else g.move(...at((g.pt - .2) / 2.4), .5); } return;
  }
  if (g.el === 'macaco' && st !== 'land') {
    const at = u => guidePoint(clamp(u), 'macaco'); if (st === 'ready') g.press(0, 1, .5); else if (st === 'msq') { if (h >= 1) g.release(); } else if (st === 'mair') { if (!g.stroke.length) g.press(...at(0), .5); else if (g.res.low) { if (g.down) g.release(); } else g.move(...at(g.p * 2.6 + .06), .5); } return;
  }
  if (g.el === 'round' && ['ready', 'rin'].includes(st)) {
    const R = CFG.round; if (st === 'ready') g.press(R.x + R.gap, .1, .5); else if (g.p > .3 && g.down && !g.res.two) g.down = false; else if (g.p > .8 && !g.res.two) g.press(R.x - R.gap, .1, .5); return;
  }
  if (st === 'flip' && g.el !== 'tuck') {
    const Y = CFG.layout, t = g.fl.t; if (g.res.reach || g.res.spin) { if (g.down) g.release(); } else if (!g.lead) { if (t > .1) g.press(Y.x, Y.y, .5); } else if (g.el === 'layout') g.move(Y.x, Y.y - Y.len * clamp((t - .1) / .4), .5);
    else { const s = clamp((t - .1) / .2); g.move(Y.x - (s >= 1 ? clamp((t - .3) / .08) * .5 : 0), Y.y - Y.len * .53 * s, .5); } return;
  }
  if (st === 'ready') g.press(0, 1, .5);
  else if (st === 'hold') { if (F === 'up' ? h >= .4 : F === 'knee' ? h >= .95 : tuck ? h >= .6 : g.behind() >= .12) { F === 'knee' ? kneeGo(g) : g.release(); if (F === 'up') g.go('up'); } }
  else if ((st === 'takeoff' || st === 'air') && !tuck) {
    const s = F === 'knee' ? .8 : 1, at = u => { const p = guidePoint(u); return [p[0], p[1] * s]; };
    if (!g.stroke.length) { if (st === 'air') g.press(...at(0), .5); } else g.move(...at(Math.min(1, g.p * 1.35 + .06)), .5);
  }
  else if (st === 'support' && !g.carry && F !== 'push' && g.qh >= .82) { g.flick(); g.down = false; }
  else if (st === 'flip') { if (!g.pressed && g.fl.t >= .28) g.press(0, 1, .5); else if (g.pressed && !g.opened && g.zone && g.fl.P >= (g.zone[0] + g.zone[1]) / 2) g.release(); }
  else if (st === 'land' && !g.res.land) g.press(0, 1, .5);
}
function kneeGo(g) { g.down = false; g.judge('swing', false, 1, 'x2'); g.judge('release', false, 2, 'x2'); g.go('takeoff'); }

const KEYS = ['q', 'hip', 'st', 'pt', 't', 'lx', 'qh', 'p', 'sink', 'sinkX', 'assist', 'assistOn', 'flat', 'pressed', 'opened', 'zone', 'lastFall', 'top', 'bu', 'wait2', 'ei', 'ox', 'tw', 'split', 'spread', 'hw', 'spinAt', 'contact', 'res', 'hands', 'rest0', 'arrived', 'liftT'];
export function snap(g) { const s = {}; for (const k of KEYS) s[k] = g[k]; s.fl = g.fl && { ...g.fl }; s.sk = g.stroke; s.sl = g.stroke.length; s.lead = g.lead && { ...g.lead }; return s; }

// 1回分を、画面に出さずに動かして記録する
export function film(skill, speed, level, fault = null, list = null) {
  const marks = {}, A = [], g = new Game((k, m, ok, e) => { if (k === 'judge') marks[e + m] = A.length; });
  if (list) g.list = list; Object.assign(g, { skill, speed, level, fault }); g.reset();
  for (let i = 0; i < 6000 && g.st !== 'done'; i++) { pilot(g); if (g.st !== 'ready') A.push(snap(g)); g.update(1 / 60); }
  return { A, marks, g, stroke: g.stroke };
}

const segs = A => { const S = []; A.forEach((f, i) => { const l = S[S.length - 1]; if (l && l.st === f.st && A[l.a].ei === f.ei) l.b = i; else S.push({ st: f.st, ei: f.ei, a: i, b: i }); }); return S; };

// 2つの動きを、場面ごとに時間を合わせて重ねる
export class Compare {
  constructor(mine, model, stop) {
    this.m = mine; this.o = model; this.i = 0; this.stop = Math.min(mine.A.length - 1, stop ?? 1e9); this.held = false; this.done = false;
    const O = segs(model.A); this.map = []; let last = 0;
    for (const s of segs(mine.A)) {
      const o = O.find(v => v.st === s.st && v.ei === s.ei && v.b >= last), n = Math.max(1, s.b - s.a);
      for (let i = s.a; i <= s.b; i++) this.map[i] = o ? o.a + (i - s.a) / n * (o.b - o.a) : Math.min(model.A.length - 1, last + i - s.a);
      last = this.map[s.b];
    }
  }
  // 進める。止まる所に来たら true
  step(dt, rate) {
    if (this.held || this.done) return false;
    const n = this.i + dt * 60 * rate;
    if (this.i < this.stop && n >= this.stop) { this.i = this.stop; this.held = true; return true; }
    this.i = Math.min(n, this.m.A.length - 1); this.done = this.i >= this.m.A.length - 1; return false;
  }
  view(src, i) {
    const f = src.A[Math.round(i)], v = Object.create(src.g); Object.assign(v, f); v.stroke = f.sk.slice(0, f.sl);
    v.j = solve(f.q, f.hip); v.j.fd += Math.atan(v.lv.slope) * 180 / Math.PI; return v;
  }
  get mine() { return this.view(this.m, this.i); }
  get model() { return this.view(this.o, this.map[Math.round(this.i)]); }
}
