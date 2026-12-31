import { CFG } from './config.js?v=7';
import { POSE as K, solve, com, inertia, hipFromAnkle, hipFromWrist, ankleAt, track, mix, lerp, clamp, ease, arch, L } from './body.js?v=7';

const D = Math.PI / 180, HEEL = -0.06, TOE = L.toe;
const B = CFG.bridge, guideOf = skill => skill === 'bridge' ? B.guide : CFG.guide;
export const guidePoint = (s, skill) => { const G = guideOf(skill); const a = lerp(G.start, 180, s) * D; return [G.cx + G.rx * Math.cos(a), G.ry * Math.sin(a)]; };
export const SPOT = guidePoint(1)[0];
const MOVES = { bridge: ['lift', 'arch', 'still', 'down'], hand: ['swing', 'release', 'arch', 'hold', 'flick', 'land'], tuck: ['swing', 'release', 'wait', 'tuck', 'open', 'land'] };
const U = CFG.tuck, g0 = 9.8;
const posed = q => solve([0, ...q.slice(1)], [0, 0]);
const I_RISE = inertia(posed(K.rise2)), I_TUCK = inertia(posed(K.tuck)), I_OPEN = inertia(posed(K.open));

export class Game {
  constructor(on) { this.on = on; this.speed = 0; this.skill = 'hand'; this.level = 3; this.part = null; this.fault = null; this.t = 0; this.reset(); }
  get lv() { return CFG.levels[this.level]; }
  gy(x) { return Math.max(-this.lv.h, this.lv.slope * x); } // 坂の高さ
  // いまの補助での、離す時の幅
  get win() { const w = this.lv.wide, X = CFG.widen; return this.skill === 'tuck' ? { from: U.from, to: U.to + w * X.tuckTo } : { from: CFG.release.from - w * X.from, to: CFG.release.to + w * X.to, early: CFG.release.early }; }
  get flickFrom() { return CFG.flick.from - this.lv.wide * CFG.widen.flick; }
  get holdMin() { return CFG.holdMin - this.lv.wide * CFG.widen.hold; }
  // 先生が手を出しているか。補助が減るほど、出す場面が少なくなる
  get near() {
    if (this.skill === 'bridge') return this.st !== 'done' && this.assistOn;
    const st = this.st; if (st === 'done' || this.fault) return false; if (st === 'catch') return true;
    if (this.level === 0) return this.assistOn || !['up', 'sit'].includes(st) && !(st === 'land' && this.pt > .35);
    return this.assistOn && (this.level === 1 || (this.level === 2 && ['push', 'land', 'flip'].includes(st)));
  }
  get lo() { return U.landFrom - U.loose[this.speed] - this.lv.wide * CFG.widen.turn; }
  get hi() { return U.landTo + U.loose[this.speed] + this.lv.wide * CFG.widen.turn; }
  get moves() { return MOVES[this.skill]; }
  get sp() { return CFG.speeds[this.speed]; }

  reset() {
    this.st = 'ready'; this.pt = 0;
    this.q = K.ready.slice(); this.hip = hipFromAnkle(this.q, [0, L.ankle]);
    this.oq = K.ready.map(() => 0); this.oh = [0, 0];
    this.down = false; this.f = null; this.hist = [];
    this.stroke = []; this.s = 0; this.cov = 0; this.rs = 0; this.rn = 0; this.arch = 1;
    this.arrived = false; this.over = 0; this.lx = SPOT; this.p = 0; this.qh = 0;
    this.res = {}; this.assist = 0; this.assistOn = false; this.sink = 0; this.sinkX = 0;
    this.squat = false; this.tapAt = -9; this.contact = false; this.flat = 0; this.carry = false;
    this.liftT = this.downT = undefined; this.rest0 = null; this.lastFall = null; this.fl = null; this.pressed = false; this.opened = false; this.zone = null; this.auto = false; this.ly = this.xl = undefined;
    if (this.part?.from === 'support') { this.st = 'wait'; this.q = K.touch.slice(); this.hip = hipFromWrist(this.q, [SPOT, L.wrist + this.gy(SPOT)]); this.flat = 1; this.arrived = true; }
    this.bu = 0; this.bs = 1; this.wait2 = 0;
    if (this.skill === 'bridge') { [this.q, this.hip] = arch(0, B); this.flat = 1; }
    this.pose();
  }

  // ---- 入力。x,y は体の面での位置(m)、sy は画面の高さとの比（下が正）
  press(x, y, sy) {
    if (this.st === 'done') this.reset();
    this.down = true; this.hist = [[this.t, sy]];
    this.f = [x, y];
    if (this.skill === 'bridge') { if (this.st === 'ready') { this.go('lift'); this.traceStart(x, y); } return; }
    if (this.st === 'ready') this.go('hold');
    else if (this.st === 'wait') { this.go('support'); this.on('hands'); }
    else if (this.skill === 'tuck' && ['takeoff', 'flip'].includes(this.st)) this.tuckStart();
    else if (this.st === 'takeoff' || this.st === 'air') this.traceStart(x, y);
    else if (this.st === 'push') this.tapAt = this.t;
    else if (this.st === 'land') this.touchLand();
  }
  move(x, y, sy) {
    if (!this.down) return;
    if (['takeoff', 'air', 'lift'].includes(this.st)) this.trace(x, y);
    if (this.st === 'down') { this.bs = Math.min(this.bs, this.polar(x, y)[0]); if (this.stroke.length < 90) this.stroke.push([x, Math.max(.02, y)]); }
    if (this.st === 'still' && this.pt < B.settle) this.rest0 = [x, y]; // 指が落ち着くまで待つ
    if (this.st === 'still' && Math.hypot(x - this.rest0[0], y - this.rest0[1]) > B.still) { this.judge('still', false, 1.2, 'v_still'); this.lower(x, y); }
    this.f = [x, y];
    this.hist.push([this.t, sy]);
    while (this.hist.length > 2 && this.t - this.hist[0][0] > CFG.flick.within) this.hist.shift();
    if (this.st === 'support' && !this.carry && this.flicked()) this.flick();
  }
  release() {
    if (!this.down) return;
    this.down = false;
    if (this.skill === 'bridge') { this.letGoBridge(); return; }
    if (this.st === 'hold') this.letGo();
    else if (this.st === 'flip' || (this.st === 'takeoff' && this.pressed)) this.openUp();
    else if (this.st === 'support' && !this.carry) {
      if (this.qh < this.holdMin) {
        this.judge('hold', false, 1 + (this.holdMin - this.qh) * 3, 'a_hold');
        this.judge('flick', false, 1, 'a_fearly');
        this.carry = true; this.help();
      } else {
        this.judge('hold', true); this.judge('flick', false, 1.2, 'a_flate');
        this.squat = true; this.go('push');
      }
    }
  }
  cancel() { if (['ready', 'hold', 'lift'].includes(this.st)) this.reset(); else this.release(); }

  // ---- 判定
  judge(k, ok, dev = 0, tip = null) { if (!(k in this.res)) { this.res[k] = { ok, dev, tip }; this.on('judge', k, ok); if (this.part?.k === k) this.auto = true; } }
  help() { this.assistOn = true; }

  // ---- ブリッジ
  letGoBridge() {
    if (this.st === 'lift') {
      if (this.bu < .12) { this.reset(); return; }
      this.judge('lift', false, 1.3, 'a_floor'); this.judge('arch', false, 1, 'a_floor'); this.judge('still', false, .8, 'v_still');
    } else if (this.st === 'still') this.judge('still', false, 1.2, 'v_still');
    else if (this.st !== 'down' || this.bs < .1) return;
    this.judge('down', false, 1.1, 'v_down'); this.help(); this.carry = true; if (this.st !== 'down') this.lower(0, 0); // 先生が背中を支えて下ろす
  }
  lower(x, y) { this.go('down'); this.on('lower'); this.bs = 1; this.stroke = this.down ? [[x, y]] : []; }

  behind() { return HEEL - com(this.j)[0]; } // 重心がかかとからどれだけ後ろか
  inZone() { const b = this.behind(); if (this.skill === 'tuck') return b >= U.from && b <= this.win.to && this.pt / this.sp.hold >= U.swingMin; return b >= this.win.from && b <= this.win.to; }

  letGo() {
    if (this.pt < CFG.tapIgnore) { this.reset(); return; }
    if (this.skill === 'tuck') { this.letGoTuck(); return; }
    const R = this.win, b = this.behind(), h = this.pt / this.sp.hold;
    this.judge('swing', h >= CFG.swingMin, 1, 'a_early');
    const ok = this.inZone();
    this.judge('release', ok, 1 + (b < R.from ? R.from - b : b - R.to) * 6, b < R.from ? 'a_early' : 'a_late');
    if (b < R.from - R.early) { this.go('up'); return; }
    if (!ok) this.help();
    this.go('takeoff');
  }

  // ---- バク宙
  letGoTuck() {
    const b = this.behind(), h = this.pt / this.sp.hold, swing = h >= U.swingMin;
    this.judge('swing', swing, 1.5, 'b_early');
    const ok = swing && b <= this.win.to;
    this.judge('release', ok, swing ? 1 + (b - this.win.to) * 8 : 1, swing ? 'b_late' : 'b_early');
    if (h < U.tooEarly) { this.go('up'); return; }
    if (!ok) this.help();
    this.go('takeoff');
  }
  // 空中の体を、本当の秒で dt だけ進める。丸まり具合 c で回る速さが決まる
  fly2(f, hold, dt) {
    f.c = hold ? Math.min(1, f.c + dt / U.fold) : Math.max(0, f.c - dt / U.unfold);
    const I = lerp(f.used ? I_OPEN : I_RISE, I_TUCK, ease(f.c));
    f.w = U.spin * I_RISE / I; f.P += f.w * dt; f.y += f.vy * dt - g0 * dt * dt / 2; f.vy -= g0 * dt; f.t += dt;
  }
  landY() { return this.ly ??= com(solve(K.land, hipFromAnkle(K.land, ankleAt(U.back + TOE, K.land[7]))))[1] + this.gy(U.back); }
  // いま開いたら、どの向きで足が着くか
  predict(from) { const f = { ...from, used: true }; for (let i = 0; i < 260 && (f.vy > 0 || f.y > this.landY()); i++) this.fly2(f, false, 0.004); return f.P; }
  tuckStart() {
    if (this.pressed) { if (this.opened) this.tapAt = this.t; return; }
    this.pressed = true; this.tuckT = this.t; const f = this.fl;
    if (this.st === 'takeoff') { this.preTuck = true; return; }
    const pad = U.pad / this.sp.slow + this.lv.wide * CFG.widen.wait, early = f.t < U.waitFrom - pad, late = f.t > U.waitTo + pad;
    this.judge('wait', !early && !late, 1.2 + (early ? U.waitFrom - f.t : f.t - U.waitTo) * 5, early ? 'b_wait' : 'b_slow');
    if (early) f.vy *= 1 - 0.3 * (1 - f.t / U.waitFrom); // 早く丸まると、伸び上がる力が逃げて高さが出ない
    this.on('tuck');
    // 金色の帯：開くと足から立てる向き
    const s = { ...f, used: true }; let a = null, b = null;
    for (let i = 0; i < 160 && (s.vy > 0 || s.y > this.landY()); i++) { this.fly2(s, true, 0.004); const e = this.predict(s); if (e >= this.lo && e <= this.hi) { a ??= s.P; b = s.P; } }
    this.zone = a === null ? null : [a, Math.max(b, a + 6)];
  }
  openNow() { return this.pressed && !this.opened && this.fl.c > .6 && (e => e >= this.lo + 4 && e <= this.hi)(this.predict(this.fl)); }
  openUp() {
    if (!this.pressed || this.opened) return;
    if (this.st === 'takeoff') { this.pressed = this.preTuck = false; return; }
    this.opened = true; const f = this.fl, e = this.predict(f), long = (this.t - this.tuckT) / this.sp.slow >= U.minHold;
    this.judge('tuck', long, 1.6, 'b_short');
    const ok = e >= this.lo && e <= this.hi;
    this.judge('open', ok, 1 + (e < this.lo ? this.lo - e : e - this.hi) / 40, e < this.lo ? 'b_short' : 'b_long');
    this.on('open'); if (!ok) this.help();
    if (e < U.safeFrom || e > U.safeTo) { this.go('catch'); this.on('catch'); }
    this.fix = clamp(e, this.lo, this.hi) - e;
  }

  polar(x, y) {
    const G = guideOf(this.skill);
    const u = (x - G.cx) / G.rx, v = Math.max(0, y) / G.ry;
    let a = Math.atan2(v, u) / D; if (v === 0) a = u < 0 ? 180 : 0;
    return [clamp((a - G.start) / (180 - G.start)), Math.hypot(u, v)];
  }
  traceStart(x, y) {
    if (this.arrived) return;
    if (!this.stroke.length) this.s = this.polar(x, y)[0];
    this.stroke.push([x, y]); this.trace(x, y); this.on('trace');
  }
  trace(x, y) {
    if (!this.stroke.length) return;
    const a = this.stroke[this.stroke.length - 1], d = Math.hypot(x - a[0], y - a[1]);
    if (d < 0.012) return;
    const n = Math.min(12, Math.ceil(d / 0.05));
    for (let i = 1; i <= n; i++) {
      const px = lerp(a[0], x, i / n), py = lerp(a[1], y, i / n), [s, r] = this.polar(px, py);
      if (!this.arrived) {
        const ds = s - this.s;
        if (ds > 0 && r > 0.35 && r < 2) { this.cov += ds; if (s > 0.1 && s < 0.92) { this.rs += r * ds; this.rn += ds; } }
        this.s = Math.max(this.s, s);
        if (this.s >= 0.94 || (py < 0.12 + Math.max(0, this.gy(px)) && this.s > 0.72)) this.arrived = true;
      }
    }
    if (this.rn > 0.03) this.arch = this.rs / this.rn;
    if (this.stroke.length < 90) this.stroke.push([x, Math.max(0.02, y)]);
    this.f = [x, y];
  }

  contactHands() {
    const X = CFG.widen, wd = this.lv.wide, T = { cover: CFG.trace.cover - wd * X.cover, rMin: CFG.trace.rMin - wd * X.r, rMax: CFG.trace.rMax + wd * X.r, spot: CFG.trace.spot + wd * X.spot }, r = this.arch, off = Math.abs(this.lx - SPOT);
    let ok = true, dev = 0, tip = null;
    const bad = (d, k) => { ok = false; if (d > dev) { dev = d; tip = k; } };
    if (this.cov < T.cover) bad(1 + (T.cover - this.cov) * 2, 'a_floor');
    if (r < T.rMin) bad(1 + (T.rMin - r) * 4, 'a_shallow');
    if (r > T.rMax) bad(1 + (r - T.rMax) * 4, 'a_deep');
    if (off > T.spot) bad(1 + (off - T.spot) * 3, 'a_spot');
    this.judge('arch', ok, dev, tip);
    if (!ok) this.help();
    this.go('support'); this.on('hands');
    if (!this.down) {
      this.judge('hold', false, 2, 'a_hold'); this.judge('flick', false, 1, 'a_fearly');
      this.carry = true; this.help();
    }
  }

  flicked() { const h = this.hist; return h.length > 1 && h[0][1] - h[h.length - 1][1] > CFG.flick.dist; }
  flick() {
    const F = CFG.flick, pad = F.pad / (CFG.support * this.sp.slow), q = this.qh;
    this.judge('hold', q >= this.holdMin - pad, 1 + (this.holdMin - q) * 2, 'a_hold');
    if (q < this.flickFrom - pad) {
      this.judge('flick', false, 1.1 + (this.flickFrom - q) * 3, 'a_fearly'); this.carry = true; this.help();
    } else {
      const ok = q <= F.to + pad + this.lv.wide * CFG.widen.flick;
      this.judge('flick', ok, 1 + (q - F.to) * 3, 'a_flate');
      this.squat = !ok; this.go('push'); this.on('push');
    }
  }
  touchLand() { if (!this.contact) return; if (this.pt <= this.sp.landAfter) this.judge('land', true); }

  // ---- 進行
  go(st) {
    this.st = st; this.pt = 0; this.q0 = this.q.slice(); this.h0 = this.hip.slice(); this.smooth = true;
    this.on('state', st);
  }
  finish() {
    const all = this.moves.length;
    this.st = 'done'; this.pt = 0;
    const miss = this.moves.filter(m => !this.res[m]?.ok);
    let tip = 'a_all', best = -1, at = null;
    for (const m of miss) { const r = this.res[m]; if (r?.tip && r.dev > best) { best = r.dev; tip = r.tip; at = m; } }
    this.on('done', { n: all - miss.length, of: all, oks: this.moves.map(m => !!this.res[m]?.ok), tip, at });
  }

  update(dt) {
    this.t += dt; this.pt += dt;
    const pq = this.q, ph = this.hip, sp = this.sp; this.smooth = false;
    this.step(dt, sp);
    const [q, hip] = this.target();
    if (this.smooth) { // 場面が変わっても、体が飛ばないようにつなぐ
      this.oq = pq.map((v, i) => v - q[i]); this.oh = [ph[0] - hip[0], ph[1] - hip[1]];
    } else {
      const d = Math.exp(-dt / clamp(0.035 * sp.slow, 0.03, 0.12));
      this.oq = this.oq.map(v => v * d); this.oh = this.oh.map(v => v * d);
    }
    this.q = q.map((v, i) => v + this.oq[i]);
    this.hip = [hip[0] + this.oh[0], hip[1] + this.oh[1]];
    const wantFlat = this.skill === 'bridge' || this.st === 'support' || this.st === 'wait' ? 1 : 0;
    this.flat += (wantFlat - this.flat) * (1 - Math.exp(-dt * 14));
    this.assist += ((this.near ? 1 : 0) - this.assist) * (1 - Math.exp(-dt * 9));
    this.pose();
  }
  pose() { this.j = solve(this.q, this.hip); this.j.fd += Math.atan(this.lv.slope) / D; }

  step(dt, sp) {
    switch (this.st) {
      case 'lift': {
        if (this.arrived) this.liftT ??= this.pt; // 指がなぞり終えるまでの時間
        this.bu = Math.min(this.bu + dt * B.rate, Math.max(this.bu, this.arrived ? 1 : this.s / .97));
        if (this.arrived && this.bu > .985) {
          const r = this.arch, T = CFG.trace;
          this.judge('lift', this.liftT >= B.liftMin, 1.2, 'v_fast');
          this.judge('arch', r >= T.rMin && r <= T.rMax && this.cov >= T.cover, 1.1, this.cov < T.cover ? 'a_floor' : r < T.rMin ? 'a_shallow' : 'a_deep');
          this.go('still'); this.rest0 = this.f.slice(); this.on('up2');
        }
        break;
      }
      case 'still':
        this.wait2 = clamp(this.pt / B.hold);
        if (this.pt >= B.hold) { this.judge('still', true); this.lower(...this.f); } break;
      case 'down': {
        const to = this.carry ? 0 : this.bs < .1 ? 0 : this.bs; if (to === 0) this.downT ??= this.pt;
        this.bu = Math.max(to, this.bu - dt * (this.carry ? .7 : B.rate));
        if (this.bu < .01 && to === 0) { this.judge('down', this.downT >= B.downMin, 1, 'v_down'); this.on('soft2'); this.finish(); } break;
      }
      case 'hold':
        if (this.pt >= sp.hold * CFG.sitAt) {
          this.judge('swing', true); this.judge('release', false, 2, this.skill === 'tuck' ? 'b_late' : 'a_late'); this.go('sit');
        } break;
      case 'takeoff':
        if (this.pt >= sp.takeoff && this.skill === 'tuck') {
          const c = com(this.j), T = U.flight; this.go('flip'); this.on('kick');
          this.fl = { t: 0, y: c[1], vy: (this.landY() - c[1]) / T + g0 * T / 2, P: K.spring[0], c: 0, w: U.spin, used: false }; this.x0 = c[0]; this.fix = 0; this.fixed = 0;
          this.top = c[1] + this.fl.vy ** 2 / 2 / g0;
          if (this.preTuck) { this.pressed = false; this.tuckStart(); }
          break;
        }
        if (this.pt >= sp.takeoff) { this.go('air'); this.p = 0; this.on('kick'); } break;
      case 'air': {
        let v = 1 / (CFG.air * sp.slow);
        if (this.arrived) v *= 2.6; else if (this.s > this.p && this.down) v *= 1 + 2 * (this.s - this.p);
        this.p += v * dt;
        if (this.arrived && this.down) this.lx = clamp(this.f[0], CFG.hand.min, CFG.hand.max);
        if (this.p >= 1 && this.arrived) this.contactHands();
        else if (!this.arrived && this.p > 0.9) {
          this.p = 0.9; this.over += dt;
          if (this.over > CFG.trace.grace + this.lv.wide * CFG.widen.grace) { this.judge('arch', false, 2, 'a_floor'); this.help(); this.go('catch'); this.on('catch'); }
        } break;
      }
      case 'flip': {
        const f = this.fl, d = dt / sp.slow; if (this.pressed) f.used = true;
        this.fly2(f, this.pressed && !this.opened, d);
        if (this.opened) this.fixed += (this.fix - this.fixed) * (1 - Math.exp(-d * 9)); // 先生が手を添えて、足へ向ける
        if (!this.pressed && f.t > U.waitTo + 0.06 + U.pad / sp.slow) { // 抱えないまま落ち始めた
          this.judge('wait', false, 2, 'b_slow'); this.help(); this.go('catch'); this.on('catch'); break;
        }
        if (this.pressed && !this.opened && f.P > 318) { // 回りすぎる前に受け止める
          this.judge('tuck', true); this.judge('open', false, 2, 'b_long'); this.opened = true; this.help(); this.go('catch'); this.on('catch'); break;
        }
        if (f.vy < 0 && f.y <= this.landY()) {
          this.lx = U.back + CFG.step; this.go('land'); this.contact = true; this.on('feet', false);
          if (this.t - this.tapAt <= sp.landBefore) this.judge('land', true);
        } break;
      }
      case 'support':
        this.qh += dt / (CFG.support * sp.slow) * (this.carry ? 1.5 : 1);
        if (this.part?.k === 'hold' && this.down && this.qh >= CFG.partHold) this.judge('hold', true);
        if (this.carry) { if (this.qh >= 0.95) this.go('push'); }
        else if (this.qh >= CFG.flick.limit) {
          this.judge('hold', true); this.judge('flick', false, 1.6, 'a_flate'); this.squat = true; this.go('push');
        } break;
      case 'push':
        if (this.pt >= CFG.push * sp.slow) {
          this.go('land'); this.contact = true; this.on('feet', this.squat);
          if (this.t - this.tapAt <= sp.landBefore) this.judge('land', true);
        } break;
      case 'land':
        if (this.pt > sp.landAfter && !this.res.land) this.judge('land', false, 1, 'a_land');
        if (this.pt > 0.95) this.finish();
        break;
      case 'up':
        if (this.pt > 0.62 && !this.contact) { this.contact = true; this.on('feet'); }
        if (this.pt > 1.15) this.finish();
        break;
      case 'sit': case 'catch': {
        const d = this.st === 'sit' ? 0.32 : 0.95;
        if (this.pt > d && !this.contact) { this.contact = true; this.sinkX = this.hip[0]; this.on('soft'); }
        if (this.contact) { const u = this.pt - d; this.sink = 0.13 * (1 - Math.exp(-u * 16)) * (0.62 + 0.38 * Math.exp(-u * 4) * Math.cos(u * 13)); }
        if (this.pt > d + 0.75) this.finish();
        break;
      }
    }
  }

  // いまの場面での、体の形と腰の位置
  target() {
    const sp = this.sp, stand = [0, L.ankle];
    if (this.skill === 'bridge') { const e = this.arch, d = e < .9 ? clamp((.95 - e) * 1.1, 0, .35) : 0, b = Math.sin(this.t * 1.8) * .006 * (1 - this.bu); const r = arch(clamp(this.bu * (1 - d) + b), B, clamp((e - 1.1) * 40, 0, 12)); return r; }
    switch (this.st) {
      case 'ready': {
        const q = K.ready.slice(), b = Math.sin(this.t * 2); q[4] += b * 2; q[1] += b;
        return [q, hipFromAnkle(q, stand)];
      }
      case 'wait': { const q = K.touch.slice(); q[2] += Math.sin(this.t * 2) * 1.5; return [q, hipFromWrist(q, [SPOT, L.wrist + this.gy(SPOT)])]; }
      case 'hold': {
        const h = this.pt / sp.hold;
        if (this.skill === 'tuck') { // まっすぐ沈み、それでも押し続けると後ろへ倒れていく
          const q = track([[0, K.ready], [0.5, K.dip], [0.72, mix(K.dip, K.lean, 0.12)], [1.05, K.lean], [CFG.sitAt, K.over]], h);
          return [q, hipFromAnkle(q, stand)];
        }
        if (this.fault === 'knee') { const q = mix(K.ready, K.knee, ease(h * 1.15)); return [q, hipFromAnkle(q, stand)]; } // 膝が前に出る形
        const q = h < 1 ? mix(K.ready, K.sit, h ** 2.1) : mix(K.sit, K.over, clamp((h - 1) / (CFG.sitAt - 1)) ** 1.3);
        if (h < 1) q[4] = lerp(K.ready[4], K.sit[4], ease(h * 1.5));
        return [q, hipFromAnkle(q, stand)];
      }
      case 'takeoff': {
        const u = clamp(this.pt / sp.takeoff), w = u ** 1.35;
        if (this.skill === 'tuck') {
          const q = mix(this.q0, K.spring, w ** 1.15); q[4] = lerp(this.q0[4], K.spring[4], ease(w)); q[7] = lerp(0, K.spring[7], clamp((w - 0.45) / 0.55));
          this.oq = this.oq.map(() => 0); this.oh = [0, 0];
          return [q, hipFromAnkle(q, ankleAt(TOE, q[7]))];
        }
        const q = track([[0, this.q0], [0.5, K.drive], [1, K.takeoff]], w); // 先に倒れ、最後に膝と足首が伸びる
        q[4] = lerp(this.q0[4], K.takeoff[4], ease(w * 1.05));
        this.oq = this.oq.map(() => 0); this.oh = [0, 0];
        return [q, hipFromAnkle(q, ankleAt(TOE, q[7]))];
      }
      case 'air': {
        const p = clamp(this.p), end = this.shape(K.touch.slice(), 1);
        const q = this.shape(track([[0, K.takeoff], [0.5, K.flight], [1, K.touch]], p), ease(p * 1.6));
        const h0 = hipFromAnkle(K.takeoff, ankleAt(TOE, K.takeoff[7])), h1 = hipFromWrist(end, [this.lx, L.wrist + this.gy(this.lx)]);
        const hip = this.fly(q, com(solve(K.takeoff, h0)), com(solve(end, h1)), p, CFG.air);
        if (this.down && this.s > 0.3) { // 腕が指先を追う
          const j = solve(q, hip); let a = Math.atan2(this.f[1] - j.sh[1], this.f[0] - j.sh[0]) / D; if (a < 0) a += 360;
          const w = 0.6 * ease((this.s - 0.3) / 0.25) * (1 - p ** 3);
          q[4] = lerp(q[4], clamp(clamp(a, 105, 268) - j.T + 90, 80, 205), w);
        }
        return [q, hip];
      }
      case 'flip': {
        const f = this.fl, c = ease(f.c), late = clamp((f.t - 0.1) / 0.2), base = f.used ? K.open : mix(K.rise2, [0, 2, 4, 10, 168, 8, 0, 0], late);
        const q = mix(base, K.tuck, c); q[0] = f.P + this.fixed;
        if (c > 0.02) { // 手で、すねを抱える
          const j = solve(q, [0, 0]), tx = lerp(j.kn[0], j.an[0], .34), ty = lerp(j.kn[1], j.an[1], .34), dx = tx - j.sh[0], dy = ty - j.sh[1];
          const r = Math.min(Math.hypot(dx, dy), L.uarm + L.farm - .004), e = Math.acos(clamp((r * r - L.uarm ** 2 - L.farm ** 2) / (2 * L.uarm * L.farm), -1, 1)) / D;
          let a = Math.atan2(dy, dx) / D - Math.atan2(L.farm * Math.sin(e * D), L.uarm + L.farm * Math.cos(e * D)) / D - j.T + 90; a = ((a % 360) + 540) % 360 - 180;
          q[4] = lerp(base[4], a, c); q[5] = lerp(base[5], e, c);
        }
        const down = f.used && f.vy < 0 ? clamp((f.y - this.landY()) / 0.35) : 1; // 着く直前に、つま先を起こす
        q[7] = q[0] + q[2] - q[3] - lerp(4, 55, down);
        const cc = com(solve(q, [0, 0])), xl = this.xl ??= com(solve(K.land, hipFromAnkle(K.land, ankleAt(U.back + TOE, K.land[7]))))[0];
        return [q, [lerp(this.x0, xl, clamp(f.t / U.flight)) - cc[0], f.y - cc[1]]];
      }
      case 'support': {
        const s = this.qh, t = this.shape(K.touch.slice(), 1);
        const q = track([[0, t], [0.26, this.shape(K.rise.slice(), 0.5)], [0.52, K.hand], [0.77, K.pike], [1, K.press], [1.35, K.hang]], s);
        q[5] += 22 * Math.sin(Math.PI * clamp(s / 0.45)) ** 2 * (this.fault === 'arm' ? 3.2 : this.carry ? 1.3 : 1); // 肘と肩で受ける
        return [q, hipFromWrist(q, [this.lx, L.wrist + this.gy(this.lx)])];
      }
      case 'push': {
        const u = clamp(this.pt / (CFG.push * sp.slow)), end = mix(K.land, K.squat, this.squat ? 0.55 : 0);
        const q = track([[0, this.q0], [0.5, mix(mix(this.q0, end, 0.5), K.fly, 0.4)], [1, end]], u);
        const h1 = hipFromAnkle(end, ankleAt(this.lx - CFG.step + TOE, end[7])); h1[1] += this.gy(this.lx - CFG.step);
        return [q, this.fly(q, com(solve(this.q0, this.h0)), com(solve(end, h1)), u, CFG.push)];
      }
      case 'land': case 'done': {
        if (this.lastFall) return this.rest();
        const t = this.st === 'land' ? this.pt : 0.95 + this.pt, soft = this.res.land?.ok;
        const low = this.squat ? K.squat : K.absorb, up = t < 0.2 ? 0 : ease((t - 0.2) / (this.squat ? 0.75 : 0.55));
        const q = mix(mix(this.squat ? mix(K.land, K.squat, 0.55) : K.land, low, ease(t / 0.18)), K.finish, up);
        if (soft === false || (soft === undefined && t > sp.landAfter)) { // よろける
          const w = 9 * Math.exp(-Math.max(0, t - 0.3) * 1.9) * Math.sin((t - 0.2) * 9) * clamp((t - 0.2) * 5);
          q[0] += w; q[2] -= w * 1.2; q[4] -= Math.abs(w) * 5; q[1] -= w;
        }
        return [q, hipFromAnkle(q, [this.lx - CFG.step, L.ankle + this.gy(this.lx - CFG.step)])];
      }
      default: return this.rest();
    }
  }
  // 床を離れている間、重心は本当の重力の放物線を通る。体はその重心のまわりで回る
  fly(q, a, b, u, sec) {
    const c = com(solve(q, [0, 0]));
    return [lerp(a[0], b[0], u) - c[0], lerp(a[1], b[1], u) + 9.8 * sec * sec / 2 * u * (1 - u) - c[1]];
  }
  // 途中で止まった時の形
  rest() {
    const st = this.st === 'done' ? this.lastFall : this.st;
    if (this.st !== 'done') this.lastFall = st;
    const pt = this.st === 'done' ? 9 : this.pt;
    if (st === 'catch' && this.skill === 'tuck') return this.cradle(pt);
    if (st === 'up') {
      if (pt < 0.62) {
        const u = pt / 0.62, q = mix(this.q0, K.jump, ease(u * 2.6)); q[7] = u > 0.75 ? lerp(-60, 0, (u - 0.75) * 4) : q[7];
        const h = hipFromAnkle(q, ankleAt(TOE, q[7])), a = clamp((u - 0.22) / 0.78);
        return [q, [h[0], h[1] + 0.3 * 4 * a * (1 - a)]];
      }
      const u = pt - 0.62, fin = K.finish.slice(); fin[0] = 0; fin[7] = 0; fin[4] = 20;
      const q = mix(mix(K.jump, [-14, -8, 58, 62, 90, 10, 0, 0], ease(u / 0.16)), fin, ease((u - 0.16) / 0.4)); q[7] = 0;
      return [q, hipFromAnkle(q, stand0)];
    }
    const sit = st === 'sit', d = sit ? 0.32 : 0.95, u = ease(pt / d), q = mix(this.q0, K.bum, u);
    q[2] += this.sink * 135; q[3] += this.sink * 135; // 腰が沈んでも、足はマットの上に残す
    const x = sit ? -0.78 : lerp(this.h0[0], -0.9, 0.7), y = 0.13 - this.sink + this.gy(x);
    if (!sit) q[4] = lerp(this.q0[4], 60, u);
    return [q, [lerp(this.h0[0], x, u), lerp(this.h0[1], y, sit ? u * u : u)]];
  }
  // バク宙で先生が受け止める。頭が下を通る間は高いまま支え、足側が下になってから下ろす
  cradle(pt) {
    const around = this.q0[0] > 125, end = K.bum.slice(), u = ease(pt / 0.95); if (around) { end[0] += 360; end[7] += 360; }
    const q = mix(this.q0, end, u); if (around) { const k = Math.sin(Math.PI * u); q[2] = lerp(q[2], 118, k * .7); q[3] = lerp(q[3], 120, k * .7); }
    q[2] += this.sink * 135; q[3] += this.sink * 135; q[7] = lerp(q[0] + q[2] - q[3] - 30, end[7], u);
    return [q, [lerp(this.h0[0], -0.45, u), lerp(Math.max(this.h0[1], .7), 0.13 + this.gy(-0.45), around ? u ** 2.6 : u) - this.sink]];
  }
  // 描いた線の深さを、背中の反りへ移す
  shape(q, w) {
    const a = this.arch, curl = clamp((0.98 - a) * 1.7), deep = clamp((a - 1.08) * 1.4);
    q[1] += w * (-52 * curl + 26 * deep); q[2] += w * 74 * curl; q[3] += w * (70 * curl + 16 * deep); q[6] -= w * 20 * curl;
    return q;
  }
}
const stand0 = [0, L.ankle];
