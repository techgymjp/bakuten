import { CFG } from './config.js?v=15';
import { POSE as K, solve, com, inertia, hipFromAnkle, hipFromWrist, ankleAt, track, mix, lerp, clamp, ease, arch, L } from './body.js?v=15';

const D = Math.PI / 180, HEEL = -0.06, TOE = L.toe;
import { kickOver, squatDown, macaco, hands, onFloor, PLACE, FEET, STAND0, riseUp } from './more.js?v=15';

const B = CFG.bridge, W = CFG.kick, C = CFG.macaco, GUIDE = { bridge: B.guide, kick: W.guide, macaco: C.guide }, guideOf = el => GUIDE[el] || CFG.guide;
const Y = CFG.layout, O = CFG.round;
export const guidePoint = (s, skill) => {
  if (skill === 'layout') return [Y.x, Y.y - s * Y.len];
  if (skill === 'twist') return s < .5 ? [Y.x, Y.y - s * 1.06 * Y.len] : [Y.x - (s - .5) * 1.3, Y.y - .53 * Y.len];
  const G = guideOf(skill); const a = lerp(G.start, 180, s) * D; return [G.cx + G.rx * Math.cos(a), G.ry * Math.sin(a)]; };
export const SPOT = guidePoint(1)[0];
const MOVES = { bridge: ['lift', 'arch', 'still', 'down'], hand: ['swing', 'release', 'arch', 'hold', 'flick', 'land'], tuck: ['swing', 'release', 'wait', 'tuck', 'open', 'land'],
  layout: ['swing', 'release', 'lead', 'line', 'reach', 'land'], twist: ['swing', 'release', 'lead', 'line', 'spin', 'land'], round: ['one', 'two', 'hold', 'flick', 'land'], kick: ['plant', 'stand', 'over', 'stay'], macaco: ['squat', 'kick', 'low', 'two', 'land'] };
// 技ごとの、動きの並び。前の着地が、次の技の長押しになる
export const SEQ = { bridge: ['bridge'], hand: ['hand'], tuck: ['tuck'], round: ['round'], kick: ['kick'], macaco: ['macaco'], layout: ['layout'], twist: ['twist'], rohand: ['round', 'hand'], series: ['hand', 'hand', 'hand'] };
export const UP = ['tuck', 'layout', 'twist'];
// ロンダートの前半。手を着く所を 0 とした、進む向きを前とする形：[腰x, 腰y, 骨盤, 反り, 股, 膝, 腕, 肘, 首, 足先, 前後の開き, 左右の開き]
const RIN = [[0, [-.96, .92, 0, 0, 0, 3, 168, 3, 2, 0, 0, 0]], [.36, [-.66, .82, -24, 0, 16, 26, 168, 3, 6, 0, 32, 0]], [.7, [-.44, .9, -88, 0, 46, 12, 172, 4, 14, -20, 52, 0]], [1, [-.2, 1.0, -148, 4, 34, 5, 176, 4, 18, -60, 62, 12]], [1.5, [0, 1.1, -178, 4, -2, 3, 178, 2, 14, -85, 22, 34]]];
const U = CFG.tuck, g0 = 9.8;
const F0 = W.x - FEET[0], F2 = W.x - FEET[1]; // 倒立ブリッジの、始めと終わりの足の場所
const posed = q => solve([0, ...q.slice(1)], [0, 0]);
const I_RISE = inertia(posed(K.rise2)), I_TUCK = inertia(posed(K.tuck)), I_OPEN = inertia(posed(K.open));

export class Game {
  constructor(on) { this.on = on; this.speed = 0; this.skill = 'hand'; this.level = 3; this.part = null; this.fault = null; this.t = 0; this.ei = 0; this.list = ['hand']; this.reset(); }
  get seq() { return this.skill === 'show' ? this.list : SEQ[this.skill]; }
  get el() { return this.seq[this.ei]; }        // いましている動き
  get up2() { return UP.includes(this.el); }     // 真上へ跳ぶ動きか
  get more() { return this.ei < this.seq.length - 1; }
  get hx() { return this.tw?.v ? this.tw.x + (this.hip[0] - this.tw.x) * Math.cos(this.tw.a * D) : this.hip[0]; } // 腰の、本当の場所
  get lv() { return CFG.levels[this.level]; }
  gy(x) { return Math.max(-this.lv.h, this.lv.slope * x); } // 坂の高さ
  // いまの補助での、離す時の幅
  get win() { const w = this.lv.wide, X = CFG.widen; return this.up2 ? { from: U.from, to: U.to + w * X.tuckTo } : { from: CFG.release.from - w * X.from, to: CFG.release.to + w * X.to, early: CFG.release.early }; }
  get flickFrom() { return CFG.flick.from - this.lv.wide * CFG.widen.flick; }
  get holdMin() { return CFG.holdMin - this.lv.wide * CFG.widen.hold; }
  // 先生が手を出しているか。補助が減るほど、出す場面が少なくなる
  get near() {
    if (this.el === 'bridge') return this.st !== 'done' && this.assistOn;
    if (this.el === 'kick') return this.st !== 'ready' && this.st !== 'done' && (this.assistOn || this.level === 0);
    const st = this.st; if (st === 'done' || this.fault) return false; if (st === 'catch') return true;
    if (this.level === 0) return this.assistOn || !['up', 'sit'].includes(st) && !(st === 'land' && this.pt > .35);
    return this.assistOn && (this.level === 1 || (this.level === 2 && ['push', 'land', 'flip'].includes(st)));
  }
  get lo() { return U.landFrom - U.loose[this.speed] - this.lv.wide * CFG.widen.turn; }
  get hi() { return U.landTo + U.loose[this.speed] + this.lv.wide * CFG.widen.turn; }
  get moves() { return MOVES[this.el]; }
  get sp() { return CFG.speeds[this.speed]; }

  reset() {
    this.ei = 0; this.all = []; this.ox = this.skill === 'show' ? CFG.show.start : this.seq.length > 1 ? CFG.chain.start : 0; this.linked = null; this.start();
  }
  // 着地したまま、次の動きの長押しに入る
  next() {
    const kick = this.seq[this.ei + 1] === 'kick', foot = this.lx - CFG.step - (kick ? F0 : 0), q = this.q.slice(), hip = [this.hip[0] - foot, this.hip[1]], { t, flat, f, hist, auto } = this;
    for (const i of [0, 7]) if (q[i] > 180) q[i] -= 360;
    this.all.push(this.res); this.ei++; this.ox += foot; this.start(); Object.assign(this, { q, hip, tw: null, linked: q.slice(), t, flat, f, hist, auto, down: true }); this.pose(); this.on('element', this.ei); this.go(kick ? 'turn' : this.el === 'macaco' ? 'msq' : 'hold');
  }
  // 転んだ技だけを、同じ場所からやり直す
  redo() { const { t } = this; this.start(); this.t = t; this.linked = null; this.on('element', this.ei); this.go('ready'); }
  // ブリッジから起き上がった後。立った形から、次の技を始める
  after() {
    const { t, auto, f, down } = this; this.all.push(this.res); this.ei++; this.ox += F2 - (this.el === 'kick' ? F0 : 0); this.start(); Object.assign(this, { t, auto, f, down, linked: null }); this.on('element', this.ei); this.go('ready'); this.cut = true;
  }
  start() {
    this.st = 'ready'; this.pt = 0; this.tw = null; this.split = this.spread = 0; this.hw = 0; this.twIn = 0; this.lead = null; this.dev = 0; this.spinAt = null; this.spinA = 0;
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
    if (this.el === 'bridge') { [this.q, this.hip] = arch(0, B); this.flat = 1; }
    if (this.el === 'kick') { this.lx = W.x; this.bu = 0; [this.q, this.hip] = this.overPose(0); }
    this.over2 = 0; this.hands = null; if (this.el === 'round') { this.lx = O.x; [this.q, this.hip] = this.rin(0); }
    this.pose();
  }

  // ---- 入力。x,y は体の面での位置(m)、sy は画面の高さとの比（下が正）
  press(x, y, sy) {
    if (this.st === 'done') this.reset();
    this.down = true; this.hist = [[this.t, sy]];
    this.f = [x, y];
    if (this.el === 'kick') { this.pressKick(x, y); return; }
    if (this.el === 'macaco') { if (this.st === 'ready') this.go('msq'); else if (this.st === 'mair') this.traceStart(x, y); else if (this.st === 'land') this.touchLand(); return; }
    if (this.el === 'bridge') { if (this.st === 'ready') { this.go('lift'); this.traceStart(x, y); } return; }
    if (this.el === 'round' && this.st === 'ready') { const d = Math.abs(x - (O.x + O.gap)); this.p = 0; this.go('rin'); this.judge('one', d <= O.near, 1 + d, 'r_one'); return; }
    if (this.st === 'rin') { this.two(x); return; }
    if (this.st === 'ready') this.go('hold');
    else if (this.st === 'wait') { this.go('support'); this.on('hands'); }
    else if (this.el === 'tuck' && ['takeoff', 'flip'].includes(this.st)) this.tuckStart();
    else if (this.up2 && ['takeoff', 'flip'].includes(this.st)) this.leadStart(x, y);
    else if (this.st === 'takeoff' || this.st === 'air') this.traceStart(x, y);
    else if (this.st === 'push') this.tapAt = this.t;
    else if (this.st === 'land') this.touchLand();
  }
  move(x, y, sy) {
    if (!this.down) return;
    if (this.lead && this.st === 'flip') this.leadMove(x, y);
    if (['takeoff', 'air', 'lift', 'mair', 'over'].includes(this.st)) this.trace(x, y);
    if (this.el === 'kick' && ['stand', 'stay'].includes(this.st)) this.keep(x, y);
    if (this.st === 'down') { this.bs = Math.min(this.bs, this.polar(x, y)[0]); if (this.stroke.length < 90) this.stroke.push([x, Math.max(.02, y)]); }
    if (this.st === 'still' && this.pt < B.settle) this.rest0 = [x, y]; // 指が落ち着くまで待つ
    if (this.st === 'still' && Math.hypot(x - this.rest0[0], y - this.rest0[1]) > B.still) { this.judge('still', false, 1.2, 'v_still'); this.lower(x, y); }
    this.f = [x, y];
    this.hist.push([this.t, sy]);
    while (this.hist.length > 2 && this.t - this.hist[0][0] > CFG.flick.gentle[this.speed]) this.hist.shift();
    if (this.st === 'support' && !this.carry && this.flicked()) this.flick();
  }
  release() {
    if (!this.down) return;
    this.down = false;
    if (this.el === 'bridge') { this.letGoBridge(); return; }
    if (this.el === 'kick') { this.letGoKick(); return; }
    if (this.el === 'macaco') { if (this.st === 'msq') this.letGoSquat(); return; }
    if (this.st === 'hold') this.letGo();
    else if (this.el === 'layout' || this.el === 'twist') { if (this.st === 'takeoff') this.lead = null; }
    else if (this.st === 'flip' || (this.st === 'takeoff' && this.pressed)) this.openUp();
    else if (this.st === 'support' && !this.carry) {
      if (this.qh < this.holdMin) {
        this.judge('hold', false, 1 + (this.holdMin - this.qh) * 3, 'a_hold');
        this.judge('flick', false, 1, 'a_fearly');
        this.carry = true; this.help();
      } else if (this.flicked(CFG.flick.lift)) this.flick();
      else {
        this.judge('hold', true); this.judge('flick', false, 1.2, 'a_flate');
        this.squat = true; this.go('push');
      }
    }
  }
  cancel() { if (['ready', 'hold', 'lift', 'msq'].includes(this.st)) this.reset(); else this.release(); }

  // ---- 判定
  judge(k, ok, dev = 0, tip = null) { if (!(k in this.res)) { this.res[k] = { ok, dev, tip }; this.on('judge', k, ok, this.ei); if (this.part?.k === k) this.auto = true; } }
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
  inZone() { const b = this.behind(); if (this.up2) return b >= U.from && b <= this.win.to && this.pt / this.sp.hold >= U.swingMin; return b >= this.win.from && b <= this.win.to; }

  letGo() {
    if (this.pt < CFG.tapIgnore) { if (!this.ei) this.reset(); return; } // つなげる途中の軽いタップは、もう一度押すのを待つ
    if (this.up2) { this.letGoTuck(); return; }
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
  // ---- 倒立ブリッジ。床を押さえて倒立し、待ってから、足をゆっくり下ろす
  overPose(u) { const [q, hip, split] = kickOver(u, this.lx); this.split = split; this.tw = { v: 1, x: this.lx, a: 180 }; return [q, hip]; }
  pressKick(x, y) {
    if (this.st === 'ready') { const d = Math.abs(x - W.x) + Math.max(0, y - .45); this.go('kick'); this.judge('plant', d <= W.near, 1 + d, 'v_spot'); return; }
    if (this.st === 'over') { if (!this.arrived) { this.stroke.length ? this.trace(x, y) : this.traceStart(x, y); this.carry = false; } }
    else if (this.st === 'stay') this.rest0 = [x, y];
  }
  // 指を動かさずに待つ間。動いた時は、合わなかったことにして先へ進む
  keep(x, y) {
    if (this.pt < B.settle) { this.rest0 = [x, y]; return; } if (Math.hypot(x - this.rest0[0], y - this.rest0[1]) <= B.still * 1.4) return;
    if (this.st === 'stand') { this.judge('stand', false, 1.2, 'v_hs'); this.fall(); } else this.judge('stay', false, 1.2, 'v_still');
  }
  fall() { this.go('over'); this.overT = 0; this.on('lower'); this.stroke = []; } // 一度指を離し、上の印から、なぞり直す
  letGoKick() {
    if (this.st === 'kick' || this.st === 'stand') { this.judge('stand', false, 1.4, 'v_hs'); this.help(); if (this.st === 'stand') this.fall(); }
    else if (this.st === 'over' && !this.arrived && this.stroke.length) { this.help(); this.carry = true; }
    else if (this.st === 'stay') this.judge('stay', false, 1.2, 'v_still');
  }
  // ---- マカコ。しゃがみ、離して跳び、低くなぞって2つ目の手を着く
  letGoSquat() {
    const h = this.pt / this.sp.hold; if (this.pt < CFG.tapIgnore) { this.reset(); return; }
    const ok = h >= C.squat * .85; this.judge('squat', ok, 1.4, 'o_sit'); this.judge('kick', ok && h <= C.late, 1.3, ok ? 'o_late' : 'o_sit'); if (!ok || h > C.late) this.help(); this.bu = clamp(h / C.squat);
    this.go('mair'); this.p = 0; this.on('kick');
  }
  low() {
    const r = this.arch, wd = this.lv.wide * .1, off = Math.abs(this.lx - C.two), ok = this.cov >= .55 && r >= C.rMin - wd && r <= C.rMax + wd;
    this.judge('low', ok, 1.1 + Math.abs(r - 1), 'o_low'); this.judge('two', off <= C.spot, 1 + off, 'a_spot'); if (!ok || off > C.spot) this.help();
  }
  // ---- ロンダート。1、2の順に手を着く
  two(x) {
    if (this.res.two) return; const d = Math.abs(x - (O.x - O.gap)), soon = this.p < O.two;
    this.judge('two', d <= O.near && !soon, 1 + d + (soon ? O.two - this.p : 0), 'r_two'); if (!this.res.two.ok) this.help();
  }
  // 前半の形。u=0 が立った所、1 が手の着いた所、1.5 が逆立ち
  rin(u) {
    const r = track(RIN, u), hip = [this.lx + r[0], r[1]], q = r.slice(2, 10); this.split = r[10]; this.spread = r[11]; this.tw = { v: 1, x: this.lx, a: 180 };
    return [q, hip];
  }
  // ---- 伸身と、1回ひねり。線をまっすぐなぞる
  leadStart(x, y) {
    if (this.lead) { if (this.res.reach || this.res.spin) this.tapAt = this.t; else this.lead = { ...this.lead, x, y: y + this.lead.s * Y.len }; return; }
    this.lead = { x, y, s: 0 }; this.stroke = [[x, y]]; if (this.st === 'takeoff') return;
    this.leadJudge();
  }
  leadJudge() {
    const t = this.fl.t, pad = Y.pad / this.sp.slow, early = t < Y.from - pad; this.judge('lead', !early && t <= Y.to + pad, 1.2 + (early ? Y.from - t : t - Y.to) * 4, early ? 's_early' : 's_late'); this.on('trace');
  }
  leadMove(x, y) {
    const l = this.lead, d = Math.abs(x - l.x), tw = this.el === 'twist'; if (this.stroke.length < 90) this.stroke.push([x, Math.max(.02, y)]);
    if (this.res.reach || this.spinAt !== null) return; l.s = clamp(Math.max(l.s, (l.y - y) / Y.len));
    if (tw && d > Y.side && this.fl.t > .08) { // 横へはじいた
      const t = this.fl.t, pad = Y.pad / this.sp.slow, early = l.s < Y.half * .8 || t < Y.spinFrom - pad, late = t > Y.spinTo + pad;
      this.judge('line', this.dev <= Y.bend && l.s > .2, 1.1 + this.dev, 's_bend'); this.judge('spin', !early && !late, 1.3 + (early ? .3 : t - Y.spinTo) * 3, early ? 't_early' : 't_late');
      if (early || late) this.help(); this.spinAt = t; this.spinT = Math.max(.12, Math.min(Y.spinTime, Y.flight - .05 - t)); this.on('tuck'); return;
    }
    if (!tw || d <= Y.bend * 1.2) this.dev = Math.max(this.dev, tw ? d * .8 : d);
    if (!tw && l.s >= .96) { this.judge('line', this.dev <= Y.bend, 1.1 + this.dev * 2, 's_bend'); this.judge('reach', true); this.on('open'); }
  }
  leadLand() {
    this.judge('lead', false, 2, 's_late'); const l = this.lead; this.judge('line', !!l && this.dev <= Y.bend && l.s > .4, 1.1 + this.dev, 's_bend');
    this.judge(this.el === 'twist' ? 'spin' : 'reach', false, 1.4, this.el === 'twist' ? 't_late' : 's_end');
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
    const G = guideOf(this.el);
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

  // 上へはじいたか。脚が越えるまでは、素早い動きだけをはじきとみなす。越えた後は、ゆっくりでもよい
  flicked(dist = CFG.flick.dist) {
    const F = CFG.flick, w = this.qh < this.flickFrom ? F.within : F.gentle[this.speed], h = this.hist.filter(e => this.t - e[0] <= w);
    return h.length > 1 && Math.max(...h.map(e => e[1])) - h[h.length - 1][1] > dist;
  }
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
  touchLand() { if (!this.contact) return; if (this.pt <= this.sp.landAfter * (this.more ? CFG.chain.land : 1)) this.judge('land', true); if (this.more) { this.judge('land', false, 1, 'n_link'); this.next(); } }
  // 足が着いた
  feet(squat) {
    this.go('land'); this.contact = true; this.on('feet', squat); if (this.t - this.tapAt <= this.sp.landBefore) this.judge('land', true);
    if (this.more && this.down) { this.judge('land', false, 1, 'n_link'); this.next(); }
  }

  // ---- 進行
  go(st) {
    this.st = st; this.pt = 0; this.q0 = this.q.slice(); this.h0 = this.hip.slice(); this.smooth = true;
    this.on('state', st);
  }
  finish() {
    this.st = 'done'; this.pt = 0;
    let tip = 'a_all', best = -1, at = null, n = 0, of = 0;
    const els = this.seq.map((el, i) => { const R = [...this.all, this.res][i] || {}, oks = MOVES[el].map(m => { const r = R[m]; if (r && !r.ok && r.tip && r.dev > best) { best = r.dev; tip = r.tip; at = i + m; } return !!r?.ok; }); of += oks.length; n += oks.filter(Boolean).length; return { el, oks }; });
    this.on('done', { n, of, els, oks: els[0].oks, tip, at });
  }

  update(dt) {
    this.t += dt; this.pt += dt;
    let pq = this.q, ph = this.hip; const sp = this.sp, ox = this.ox; this.smooth = false;
    this.step(dt, sp);
    if (this.ox !== ox) { ph = [ph[0] - this.ox + ox, ph[1]]; pq = pq.map((v, i) => (i === 0 || i === 7) && v > 180 ? v - 360 : v); } // 次の技へつながった。座標の原点が動いた分を直す
    const [q, hip] = this.target();
    if (this.cut) { this.cut = false; this.oq = q.map(() => 0); this.oh = [0, 0]; } // 形は同じで、座標の取り方だけが変わる
    else if (this.smooth) { // 場面が変わっても、体が飛ばないようにつなぐ
      this.oq = pq.map((v, i) => v - q[i]); this.oh = [ph[0] - hip[0], ph[1] - hip[1]];
    } else {
      const d = Math.exp(-dt / clamp(0.035 * sp.slow, 0.03, 0.12));
      this.oq = this.oq.map(v => v * d); this.oh = this.oh.map(v => v * d);
    }
    this.q = q.map((v, i) => v + this.oq[i]);
    this.hip = [hip[0] + this.oh[0], hip[1] + this.oh[1]];
    if (this.hw && this.st !== 'support' && this.st !== 'rin') this.hw = Math.max(0, this.hw - dt * 9 / sp.slow);
    const wantFlat = this.el === 'bridge' || this.st === 'support' || this.st === 'wait' || (this.el === 'kick' && (this.st === 'done' || (this.bu > .8 && this.st !== 'rise'))) || (this.st === 'rin' && this.p > .85) ? 1 : 0;
    this.flat += (wantFlat - this.flat) * (1 - Math.exp(-dt * 14));
    this.assist += ((this.near ? 1 : 0) - this.assist) * (1 - Math.exp(-dt * 9));
    this.pose();
  }
  pose() {
    if (this.el === 'twist') { const f = this.fl; if (f && this.spinAt !== null && this.st === 'flip') this.spinA = 360 * ease((f.t - this.spinAt) / this.spinT); else if (this.st !== 'flip') this.spinA = 0; }
    this.j = solve(this.q, this.hip); if (this.el === 'twist') this.tw = this.spinA > 0 && this.spinA < 360 ? { x: com(this.j)[0], y: com(this.j)[1], d: this.q[0] + 90 + this.q[1] / 2, a: this.spinA } : null;
    this.j.fd += Math.atan(this.lv.slope) / D; }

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
          this.judge('swing', true); this.judge('release', false, 2, this.up2 ? 'b_late' : 'a_late'); this.go('sit');
        } break;
      case 'kick':
        this.bu = Math.min(1, this.pt / W.enter); this.hw = clamp((this.bu - .5) / .25); if (this.bu > .7 && !this.twIn) { this.twIn = 1; this.on('hands'); }
        if (this.bu >= 1) { if (!this.down) { this.judge('stand', false, 1.4, 'v_hs'); this.fall(); this.carry = true; } else { this.go('stand'); this.rest0 = this.f.slice(); this.on('up2'); } } break;
      case 'stand':
        this.wait2 = clamp(this.pt / W.stand); if (this.pt >= W.stand) { this.judge('stand', true); this.fall(); } break;
      case 'over': {
        this.overT += dt; if (!this.stroke.length && !this.carry && this.overT > 4) { this.help(); this.carry = true; }
        if (this.arrived) this.liftT ??= this.pt; const to = 1 + (this.carry || this.arrived ? 1 : clamp(this.s / .97)); this.bu = Math.min(to, this.bu + dt * (this.carry ? .45 : .85));
        if (this.bu > 1.985) { this.bu = 2; this.judge('over', this.arrived && this.liftT >= W.overMin && this.cov >= .6, 1.3, this.arrived && this.liftT < W.overMin ? 'v_over' : 's_end'); this.on('feet'); this.go('stay'); this.rest0 = this.f.slice(); if (!this.down) this.judge('stay', false, 1, 'v_still'); }
        break;
      }
      case 'stay':
        this.wait2 = clamp(this.pt / B.hold); if (this.res.stay || this.pt >= B.hold) { this.judge('stay', true); if (this.pt > .7) this.more ? this.go('rise') : this.finish(); } break;
      case 'turn': if (this.pt >= W.turn) { this.go('ready'); this.cut = true; } break;
      case 'rise': if (this.pt >= W.rise + (this.seq[this.ei + 1] === 'kick' ? 0 : W.turn * .8)) this.after(); break;
      case 'msq':
        this.bu = clamp(this.pt / sp.hold / C.squat); if (this.bu > .9 && !this.twIn) { this.twIn = 1; this.on('hands'); }
        if (this.pt >= sp.hold * C.sit) { this.judge('squat', true); this.judge('kick', false, 2, 'o_late'); this.go('sit'); } break;
      case 'mair': {
        let v = 1 / (C.air * sp.slow); if (this.arrived && this.down) this.lx = clamp(this.f[0], -1.5, -.3); this.p += v * dt;
        if (this.p > C.wait && !this.res.low) {
          if (this.arrived) { this.low(); this.on('hands'); } else { this.p = C.wait; this.over2 = (this.over2 || 0) + dt; if (this.over2 > CFG.trace.grace + this.lv.wide * CFG.widen.grace) { this.judge('low', false, 2, 'a_floor'); this.judge('two', false, 1, 'a_floor'); this.help(); this.go('catch'); this.on('catch'); break; } }
        }
        if (this.p >= 1) { this.lx = C.foot + CFG.step; this.squat = true; this.feet(true); } break;
      }
      case 'takeoff':
        if (this.pt >= sp.takeoff && this.up2) {
          const el = this.el, c = com(this.j), T = el === 'tuck' ? U.flight : Y.flight; this.go('flip'); this.on('kick');
          this.fl = { t: 0, y: c[1], vy: (this.landY() - c[1]) / T + g0 * T / 2, P: K.spring[0], c: 0, w: U.spin, used: false }; this.x0 = c[0]; this.fix = 0; this.fixed = 0;
          this.top = c[1] + this.fl.vy ** 2 / 2 / g0;
          if (el !== 'tuck') { this.fl.w = (Y.end - this.fl.P) / T; if (this.lead) this.leadJudge(); break; }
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
        if (this.el !== 'tuck') { // 伸身と、1回ひねり
          const f = this.fl, d = dt / sp.slow; f.P += f.w * d; f.y += f.vy * d - g0 * d * d / 2; f.vy -= g0 * d; f.t += d;
          if (!this.lead && f.t > Y.to + .1 + Y.pad / sp.slow) { this.judge('lead', false, 2, 's_late'); this.help(); this.go('catch'); this.on('catch'); break; }
          if (this.lead && !this.assistOn && f.t > .62 && !(this.res.reach || this.res.spin)) this.help();
          if (f.vy < 0 && f.y <= this.landY()) { this.leadLand(); this.spinA = 0; this.tw = null; this.lx = U.back + CFG.step; this.feet(false); }
          break;
        }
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
          this.lx = U.back + CFG.step; this.feet(false);
        } break;
      }
      case 'rin':
        this.p = Math.min(1, this.p + dt / (O.enter * sp.slow)); this.hw = clamp((this.p - .78) / .2); if (this.p > .86 && !this.twIn) { this.twIn = 1; this.on('hands'); }
        if (this.p >= 1) {
          if (!this.res.two) { this.over += dt; if (this.over < O.grace) break; this.judge('two', false, 1.6, 'r_two'); }
          this.go('support'); this.on('hands'); if (!this.down) { this.judge('hold', false, 2, 'a_hold'); this.judge('flick', false, 1, 'a_fearly'); this.carry = true; this.help(); }
        } break;
      case 'support':
        this.qh += dt / (CFG.support * sp.slow) * (this.carry ? 1.5 : 1);
        if (this.part?.k === 'hold' && this.down && this.qh >= CFG.partHold) this.judge('hold', true);
        if (this.carry) { if (this.qh >= 0.95) this.go('push'); }
        else if (this.qh >= CFG.flick.limit) {
          this.judge('hold', true); this.judge('flick', false, 1.6, 'a_flate'); this.squat = true; this.go('push');
        } break;
      case 'push':
        if (this.pt >= CFG.push * sp.slow) {
          this.feet(this.squat);
        } break;
      case 'land':
        if (this.more) break; // 次の長押しを待つ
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
    if (this.el === 'bridge') { const e = this.arch, d = e < .9 ? clamp((.95 - e) * 1.1, 0, .35) : 0, b = Math.sin(this.t * 1.8) * .006 * (1 - this.bu); const r = arch(clamp(this.bu * (1 - d) + b), B, clamp((e - 1.1) * 40, 0, 12)); return r; }
    if (this.st === 'turn') { // 立ち上がりながら、半分だけ向きを変える
      const u = this.pt / W.turn, q = mix(this.q0, STAND0, ease(u / .6)); this.hw = 0; this.split = 0; this.tw = { v: 1, x: F0, a: 180 * ease((u - .25) / .75) }; return [q, hipFromAnkle(q, [F0, L.ankle])];
    }
    if (this.st === 'rise') {
      const u = this.pt / W.rise, k = (this.pt - W.rise) / W.turn / .8, q = u < 1 ? riseUp(u) : STAND0.slice(), x = u < 1 ? this.lx : F2; this.hw = 1 - clamp(this.pt / .3); this.split = 0;
      if (u >= 1) { this.oq = this.oq.map(() => 0); this.oh = [0, 0]; } this.tw = { v: 1, x, a: 180 + 180 * ease(k) }; return [q, hipFromAnkle(q, [2 * x - F2, L.ankle])];
    }
    if (this.el === 'kick') { this.hw = this.st === 'ready' ? 0 : this.st === 'kick' ? this.hw : 1; this.hands = [[0, 0, -.19], [0, 0, .19]]; const r = this.overPose(this.bu); if (this.st === 'ready') r[0][6] += Math.sin(this.t * 2); return r; }
    if (this.el === 'macaco' && ['msq', 'mair'].includes(this.st)) {
      const w = hands(this.st, this.st === 'msq' ? this.bu : this.p); this.hands = [[PLACE.two[0] - this.lx, 0, PLACE.two[1], w[1]], [PLACE.one[0] - this.lx, 0, PLACE.one[1], w[0]]]; this.hw = 1;
      if (this.st === 'msq') { const r = squatDown(this.bu); if (!this.linked) return r; const q = mix(this.linked, r[0], ease(this.bu)); return [q, hipFromAnkle(q, [0, L.ankle])]; } this.oq = this.oq.map(() => 0); this.oh = [0, 0]; const [q, hip, split] = macaco(this.p, this.q0, this.h0); this.split = split; return [q, hip];
    }
    if (this.el === 'macaco') { this.hw = 0; if (this.st !== 'done') this.split *= .8; }
    switch (this.st) {
      case 'rin': return this.rin(this.p);
      case 'ready': {
        if (this.el === 'round') { const r = this.rin(0); r[0][6] += Math.sin(this.t * 2); r[0][1] += Math.sin(this.t * 2); return r; }
        const q = K.ready.slice(), b = Math.sin(this.t * 2); q[4] += b * 2; q[1] += b;
        return [q, hipFromAnkle(q, stand)];
      }
      case 'wait': { const q = K.touch.slice(); q[2] += Math.sin(this.t * 2) * 1.5; return [q, hipFromWrist(q, [SPOT, L.wrist + this.gy(SPOT)])]; }
      case 'hold': {
        const h = this.pt / sp.hold, R0 = this.linked || K.ready;
        if (this.up2) { // まっすぐ沈み、それでも押し続けると後ろへ倒れていく
          const q = track([[0, R0], [0.5, K.dip], [0.72, mix(K.dip, K.lean, 0.12)], [1.05, K.lean], [CFG.sitAt, K.over]], h);
          return [q, hipFromAnkle(q, stand)];
        }
        if (this.fault === 'knee') { const q = mix(K.ready, K.knee, ease(h * 1.15)); return [q, hipFromAnkle(q, stand)]; } // 膝が前に出る形
        const q = h < 1 ? mix(R0, K.sit, this.linked ? ease(h * 1.1) : h ** 2.1) : mix(K.sit, K.over, clamp((h - 1) / (CFG.sitAt - 1)) ** 1.3);
        if (h < 1) q[4] = lerp(R0[4], K.sit[4], ease(h * 1.5));
        return [q, hipFromAnkle(q, stand)];
      }
      case 'takeoff': {
        const u = clamp(this.pt / sp.takeoff), w = u ** 1.35;
        if (this.up2) {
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
        if (this.el !== 'tuck') { // まっすぐな体のまま回る。線からずれると、腰が曲がる
          const f = this.fl, u = clamp(f.t / Y.flight), sp0 = this.el === 'twist' && this.spinAt !== null ? 1 - clamp(Math.abs((f.t - this.spinAt) / this.spinT - .5) * 2 - .2) : 0, bend = Math.max(clamp((this.dev - Y.bend) * 5), this.lead ? 0 : clamp((f.t - .22) * 4)), fin = ease((f.t - Y.flight + .2) / .2);
          let q = track([[0, K.rise2], [.3, [0, 12, -6, 3, 70, 14, 8, 0]], [.55, [0, 6, -4, 2, 22, 16, 6, 0]], [.8, [0, 2, 4, 4, 40, 12, 4, 0]], [1, [0, -8, 34, 18, 96, 8, 2, 0]]], u); q[2] += bend * 46; q[1] -= bend * 16; q[4] = lerp(q[4], 34, sp0); q[5] = lerp(q[5], 118, sp0); q[0] = f.P; q[7] = q[0] + q[2] - q[3] - lerp(56, 4, fin);
          const cc = com(solve(q, [0, 0])), xl = this.xl ??= com(solve(K.land, hipFromAnkle(K.land, ankleAt(U.back + TOE, K.land[7]))))[0];
          return [q, [lerp(this.x0, xl, u) - cc[0], f.y - cc[1]]];
        }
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
        const s = this.qh;
        if (this.el === 'round') { // 手を軸に、体の向きを半分ひねる
          const a = 180 * (1 - ease((s + .12) / .78)), r = s < .5 ? this.rin(1 + s) : null; if (!r) { this.split = lerp(22, 0, ease((s - .5) / .2)); this.spread = lerp(34, 0, ease((s - .5) / .22)); } this.tw = a > .5 ? { v: 1, x: this.lx, a } : null; this.hw = 1;
          if (r) return r; const q = track([[.5, [182, 4, -2, 3, 178, 2, 14, 92]], [0.77, K.pike], [1, K.press], [1.35, K.hang]], s), h = hipFromWrist(q, [this.lx, L.wrist]), k = ease((s - .5) / .14);
          return [q, [lerp(this.lx, h[0], k), lerp(1.1, h[1], k)]];
        }
        const t = this.shape(K.touch.slice(), 1);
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
        if (this.lastFall) return this.rest(); this.tw = null; this.split = this.spread = 0;
        const t = this.st === 'land' ? this.pt : 0.95 + this.pt, soft = this.res.land?.ok;
        const low = this.squat ? K.squat : K.absorb, up = this.more ? 0 : t < 0.2 ? 0 : ease((t - 0.2) / (this.squat ? 0.75 : 0.55));
        const q = mix(mix(this.squat ? mix(K.land, K.squat, 0.55) : K.land, low, ease(t / 0.18)), K.finish, up);
        if (!this.more && (soft === false || (soft === undefined && t > sp.landAfter))) { // よろける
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
    if (st === 'catch' && (this.up2 || this.el === 'macaco')) { const r = this.cradle(pt); return this.up2 ? r : [r[0], onFloor(...r)]; }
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
