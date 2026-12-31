// 目を閉じて：声と音と振動だけで、技の間を取る。
import { film } from './replay.js?v=11';
import { CFG } from './config.js?v=11';

// お手本の動きから、4つの操作の時刻（秒）を取り出す
export function beats(skill, speed) {
  const { A } = film(skill, speed, 3), at = f => Math.max(0, A.findIndex(f)) / 60;
  return skill === 'hand'
    ? [{ t: 0, w: 'z3', down: 1, s: ['swing', .8] }, { t: at(s => s.st !== 'hold'), w: 'z4', s: ['kick', 1] }, { t: at(s => s.st === 'support'), w: 'z5', down: 1, s: ['hands', 1] }, { t: at(s => s.st === 'push'), w: 'z6', s: ['kick', .6, 1.5] }, { t: at(s => s.st === 'land'), end: 1, s: ['feet', 1] }]
    : [{ t: 0, w: 'z3', down: 1, s: ['swing', .8] }, { t: at(s => s.st !== 'hold'), w: 'z4', s: ['kick', 1] }, { t: at(s => s.pressed && s.st === 'flip'), w: 'z7', down: 1, s: ['swing', .8, 1.4] }, { t: at(s => s.opened), w: 'z8', s: ['swing', .7, 1.1] }, { t: at(s => s.st === 'land'), end: 1, s: ['feet', 1] }];
}

export class Eyes {
  // io: play(音), buzz(振動), say(言葉のキー), show(言葉のキー), result(合った数)
  constructor(skill, speed, io) { this.b = beats(skill, speed); this.io = io; this.slow = CFG.speeds[speed].slow; this.tol = CFG.eyes.tol[speed]; this.round = 0; this.begin(CFG.eyes.lead); }
  begin(lead) { this.t = -lead; this.i = 0; this.sp = 0; this.hit = {}; this.ask = false; }
  step(dt) {
    this.t += dt; const b = this.b, E = CFG.eyes;
    if (!this.ask && this.t > -E.ready) { this.ask = true; this.io.say('z2', 1); this.io.show('z2'); }
    // 声は、少し先に言い始める。間が短い速さでは、言い切れない言葉を省く
    while (this.sp < 4 && this.t >= b[this.sp].t - E.ahead) { const k = this.sp++, gap = k ? b[k].t - b[k - 1].t : 9; if (gap > E.minGap) this.io.say(b[k].w, this.slow > 2 ? 1 : 1.5); }
    while (this.i < b.length && this.t >= b[this.i].t) { const x = b[this.i++]; this.io.play(...x.s); this.io.buzz(x.end ? 24 : 34); if (x.w) this.io.show(x.w); }
    if (this.t > b[4].t + E.after) { this.round++; this.io.result(Object.keys(this.hit).length); this.begin(E.lead + E.rest); }
  }
  // 押した（down=true）、離した時に呼ぶ。合えば true
  tap(down) {
    let best = -1, d = this.tol; this.b.forEach((x, i) => { if (x.end || !!x.down !== down || i in this.hit) return; const e = Math.abs(this.t - x.t); if (e <= d) { d = e; best = i; } });
    if (best < 0) return false; this.hit[best] = true; return true;
  }
}
