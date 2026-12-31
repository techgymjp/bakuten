import { CFG } from './config.js?v=3';
import { POSE as K, solve, com, hipFromAnkle, hipFromWrist, ankleAt, track, mix, lerp, clamp, ease, L } from './body.js?v=3';

const D = Math.PI / 180, HEEL = -0.06, TOE = L.toe;
const G = CFG.guide;
export const guidePoint = s => { const a = lerp(G.start, 180, s) * D; return [G.cx + G.rx * Math.cos(a), G.ry * Math.sin(a)]; };
export const SPOT = guidePoint(1)[0];
const MOVES = ['swing', 'release', 'arch', 'hold', 'flick', 'land'];

export class Game {
  constructor(on) { this.on = on; this.speed = 0; this.t = 0; this.reset(); }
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
    this.lastFall = null;
    this.pose();
  }

  // ---- 入力。x,y は体の面での位置(m)、sy は画面の高さとの比（下が正）
  press(x, y, sy) {
    if (this.st === 'done') this.reset();
    this.down = true; this.hist = [[this.t, sy]];
    this.f = [x, y];
    if (this.st === 'ready') this.go('hold');
    else if (this.st === 'takeoff' || this.st === 'air') this.traceStart(x, y);
    else if (this.st === 'push') this.tapAt = this.t;
    else if (this.st === 'land') this.touchLand();
  }
  move(x, y, sy) {
    if (!this.down) return;
    if (this.st === 'takeoff' || this.st === 'air') this.trace(x, y);
    this.f = [x, y];
    this.hist.push([this.t, sy]);
    while (this.hist.length > 2 && this.t - this.hist[0][0] > CFG.flick.within) this.hist.shift();
    if (this.st === 'support' && !this.carry && this.flicked()) this.flick();
  }
  release() {
    if (!this.down) return;
    this.down = false;
    if (this.st === 'hold') this.letGo();
    else if (this.st === 'support' && !this.carry) {
      if (this.qh < CFG.holdMin) {
        this.judge('hold', false, 1 + (CFG.holdMin - this.qh) * 3, 'a_hold');
        this.judge('flick', false, 1, 'a_fearly');
        this.carry = true; this.help();
      } else {
        this.judge('hold', true); this.judge('flick', false, 1.2, 'a_flate');
        this.squat = true; this.go('push');
      }
    }
  }
  cancel() { if (['ready', 'hold'].includes(this.st)) this.reset(); else this.release(); }

  // ---- 判定
  judge(k, ok, dev = 0, tip = null) { if (!(k in this.res)) { this.res[k] = { ok, dev, tip }; this.on('judge', k, ok); } }
  help() { this.assistOn = true; }

  behind() { return HEEL - com(this.j)[0]; } // 重心がかかとからどれだけ後ろか
  inZone() { const b = this.behind(); return b >= CFG.release.from && b <= CFG.release.to; }

  letGo() {
    if (this.pt < CFG.tapIgnore) { this.reset(); return; }
    const R = CFG.release, b = this.behind(), h = this.pt / this.sp.hold;
    this.judge('swing', h >= CFG.swingMin, 1, 'a_early');
    const ok = this.inZone();
    this.judge('release', ok, 1 + (b < R.from ? R.from - b : b - R.to) * 6, b < R.from ? 'a_early' : 'a_late');
    if (b < R.from - R.early) { this.go('up'); return; }
    if (!ok) this.help();
    this.go('takeoff');
  }

  polar(x, y) {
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
        if (this.s >= 0.94 || (py < 0.12 && this.s > 0.72)) this.arrived = true;
      }
    }
    if (this.rn > 0.03) this.arch = this.rs / this.rn;
    if (this.stroke.length < 90) this.stroke.push([x, Math.max(0.02, y)]);
    this.f = [x, y];
  }

  contactHands() {
    const T = CFG.trace, r = this.arch, off = Math.abs(this.lx - SPOT);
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
    this.judge('hold', q >= CFG.holdMin - pad, 1 + (CFG.holdMin - q) * 2, 'a_hold');
    if (q < F.from - pad) {
      this.judge('flick', false, 1.1 + (F.from - q) * 3, 'a_fearly'); this.carry = true; this.help();
    } else {
      const ok = q <= F.to + pad;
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
    this.st = 'done'; this.pt = 0;
    const miss = MOVES.filter(m => !this.res[m]?.ok);
    let tip = 'a_all', best = -1;
    for (const m of miss) { const r = this.res[m]; if (r?.tip && r.dev > best) { best = r.dev; tip = r.tip; } }
    this.on('done', { n: 6 - miss.length, oks: MOVES.map(m => !!this.res[m]?.ok), tip });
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
    const wantFlat = this.st === 'support' ? 1 : 0;
    this.flat += (wantFlat - this.flat) * (1 - Math.exp(-dt * 14));
    this.assist += ((this.assistOn && this.st !== 'done' ? 1 : 0) - this.assist) * (1 - Math.exp(-dt * 9));
    this.pose();
  }
  pose() { this.j = solve(this.q, this.hip); }

  step(dt, sp) {
    switch (this.st) {
      case 'hold':
        if (this.pt >= sp.hold * CFG.sitAt) {
          this.judge('swing', true); this.judge('release', false, 2, 'a_late'); this.go('sit');
        } break;
      case 'takeoff':
        if (this.pt >= sp.takeoff) { this.go('air'); this.p = 0; this.on('kick'); } break;
      case 'air': {
        let v = 1 / (CFG.air * sp.slow);
        if (this.arrived) v *= 2.6; else if (this.s > this.p && this.down) v *= 1 + 2 * (this.s - this.p);
        this.p += v * dt;
        if (this.arrived && this.down) this.lx = clamp(this.f[0], CFG.hand.min, CFG.hand.max);
        if (this.p >= 1 && this.arrived) this.contactHands();
        else if (!this.arrived && this.p > 0.9) {
          this.p = 0.9; this.over += dt;
          if (this.over > CFG.trace.grace) { this.judge('arch', false, 2, 'a_floor'); this.help(); this.go('catch'); this.on('catch'); }
        } break;
      }
      case 'support':
        this.qh += dt / (CFG.support * sp.slow) * (this.carry ? 1.5 : 1);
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
    switch (this.st) {
      case 'ready': {
        const q = K.ready.slice(), b = Math.sin(this.t * 2); q[4] += b * 2; q[1] += b;
        return [q, hipFromAnkle(q, stand)];
      }
      case 'hold': {
        const h = this.pt / sp.hold;
        const q = h < 1 ? mix(K.ready, K.sit, h ** 2.1) : mix(K.sit, K.over, clamp((h - 1) / (CFG.sitAt - 1)) ** 1.3);
        if (h < 1) q[4] = lerp(K.ready[4], K.sit[4], ease(h * 1.5));
        return [q, hipFromAnkle(q, stand)];
      }
      case 'takeoff': {
        const u = clamp(this.pt / sp.takeoff), w = u ** 1.35;
        const q = track([[0, this.q0], [0.5, K.drive], [1, K.takeoff]], w); // 先に倒れ、最後に膝と足首が伸びる
        q[4] = lerp(this.q0[4], K.takeoff[4], ease(w * 1.05));
        this.oq = this.oq.map(() => 0); this.oh = [0, 0];
        return [q, hipFromAnkle(q, ankleAt(TOE, q[7]))];
      }
      case 'air': {
        const p = clamp(this.p), end = this.shape(K.touch.slice(), 1);
        const q = this.shape(track([[0, K.takeoff], [0.5, K.flight], [1, K.touch]], p), ease(p * 1.6));
        const h0 = hipFromAnkle(K.takeoff, ankleAt(TOE, K.takeoff[7])), h1 = hipFromWrist(end, [this.lx, L.wrist]);
        const hip = this.fly(q, com(solve(K.takeoff, h0)), com(solve(end, h1)), p, CFG.air);
        if (this.down && this.s > 0.3) { // 腕が指先を追う
          const j = solve(q, hip); let a = Math.atan2(this.f[1] - j.sh[1], this.f[0] - j.sh[0]) / D; if (a < 0) a += 360;
          const w = 0.6 * ease((this.s - 0.3) / 0.25) * (1 - p ** 3);
          q[4] = lerp(q[4], clamp(clamp(a, 105, 268) - j.T + 90, 80, 205), w);
        }
        return [q, hip];
      }
      case 'support': {
        const s = this.qh, t = this.shape(K.touch.slice(), 1);
        const q = track([[0, t], [0.26, this.shape(K.rise.slice(), 0.5)], [0.52, K.hand], [0.77, K.pike], [1, K.press], [1.35, K.hang]], s);
        q[5] += 22 * Math.sin(Math.PI * clamp(s / 0.45)) ** 2 * (this.carry ? 1.3 : 1); // 肘と肩で受ける
        return [q, hipFromWrist(q, [this.lx, L.wrist])];
      }
      case 'push': {
        const u = clamp(this.pt / (CFG.push * sp.slow)), end = mix(K.land, K.squat, this.squat ? 0.55 : 0);
        const q = track([[0, this.q0], [0.5, mix(mix(this.q0, end, 0.5), K.fly, 0.4)], [1, end]], u);
        const h1 = hipFromAnkle(end, ankleAt(this.lx - CFG.step + TOE, end[7]));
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
        return [q, hipFromAnkle(q, [this.lx - CFG.step, L.ankle])];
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
    const x = sit ? -0.78 : lerp(this.h0[0], -0.9, 0.7), y = 0.13 - this.sink;
    if (!sit) q[4] = lerp(this.q0[4], 60, u);
    return [q, [lerp(this.h0[0], x, u), lerp(this.h0[1], y, sit ? u * u : u)]];
  }
  // 描いた線の深さを、背中の反りへ移す
  shape(q, w) {
    const a = this.arch, curl = clamp((0.98 - a) * 1.7), deep = clamp((a - 1.08) * 1.4);
    q[1] += w * (-52 * curl + 26 * deep); q[2] += w * 74 * curl; q[3] += w * (70 * curl + 16 * deep); q[6] -= w * 20 * curl;
    return q;
  }
}
const stand0 = [0, L.ankle];
