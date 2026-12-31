// はじめての案内。動きごとに時間を止め、正しい指の動きを待つ。
// step は [出す文, 時間を止めるか] を返す。文は、あそびかたの説明か、短い合図
import { CFG } from './config.js?v=15';

const T = CFG.tuck, Y = CFG.layout, SOON = .45;
export const TAUGHT = ['bridge', 'hand', 'tuck', 'round', 'layout', 'twist', 'kick', 'macaco'];

// 足が着く時に、軽く触れる
const land = (g, left) => ['h6', left < g.sp.landBefore * SOON && g.t - g.tapAt > g.sp.landBefore && !g.res.land];
// なぞる間は、指より体が先に行かないように待つ
const follow = (g, k, limit = 1) => [k, !g.down || g.p > (.12 + .8 * g.s) * limit];
// 手を着いてから、足が着くまで
function hands(g) {
  if (g.st === 'support') return g.carry ? ['', false] : g.qh < g.flickFrom + .08 ? ['h4', !g.down] : ['h5', true];
  if (g.st === 'push') return land(g, CFG.push * g.sp.slow - g.pt);
  if (g.st === 'land') return ['h6', !g.res.land && g.pt > g.sp.landAfter * .5];
  return ['', false];
}

export function step(g) {
  const { st, el } = g;
  if (st === 'done' || st === 'sit' || st === 'catch' || st === 'up') return ['', false];
  if (el === 'bridge') return [{ ready: 'u1', lift: g.bu > .5 ? 'u2' : 'u1', still: 'u3', down: g.carry ? '' : 'u4' }[st] || '', false];
  if (el === 'kick') return [{ ready: 'ca', kick: 'p4', stand: 'p4', over: g.carry ? '' : 'cb', stay: 'e2' }[st] || '', st === 'over' && !g.down && !g.arrived];
  if (el === 'macaco') {
    if (st === 'ready' || st === 'msq') return st === 'msq' && g.pt / g.sp.hold >= CFG.macaco.squat * 1.08 ? ['p2', true] : ['p1', false];
    if (st === 'mair') return g.res.low ? ['h6', false] : g.arrived ? ['p4', false] : follow(g, 'p3', CFG.macaco.wait);
    return hands(g);
  }
  if (el === 'round' && (st === 'ready' || st === 'rin')) return st === 'ready' ? ['c6', false] : g.res.two ? ['p4', !g.down] : ['c7', g.p >= CFG.round.two + .05];
  if (st === 'ready' || st === 'hold') return st === 'hold' && g.inZone() && (g.up2 ? g.pt / g.sp.hold >= T.swingMin + .06 : g.behind() >= .02) ? [g.up2 ? 'g2' : 'h2', true] : ['h1', false];
  if (el === 'layout' || el === 'twist') {
    if (st === 'takeoff') return ['c8', false]; if (st !== 'flip') return hands(g);
    const t = g.fl.t, done = g.res.reach || g.spinAt !== null; if (done) return land(g, (Y.flight - t) * g.sp.slow);
    if (!g.lead) return ['c8', t >= Y.from + .05]; const half = el === 'twist' && g.lead.s > Y.half; if (half && t >= Y.spinFrom + .02) return ['c9', true];
    return ['c8', !g.down || !half && t >= Math.max(Y.spinFrom, .1 + g.lead.s * .4)];
  }
  if (el === 'tuck') {
    if (st === 'takeoff') return ['g3', false]; if (st !== 'flip') return hands(g);
    if (!g.pressed) return g.fl.t < T.waitFrom + .03 ? ['g3', false] : ['g4', true];
    if (!g.opened) return g.openNow() && (g.t - g.tuckT) / g.sp.slow >= T.minHold ? ['g5', true] : ['g4', !g.down];
    return land(g, (T.flight - g.fl.t) * g.sp.slow);
  }
  if ((st === 'takeoff' || st === 'air') && !g.arrived) return st === 'takeoff' ? ['h3', false] : follow(g, 'h3');
  if (st === 'air') return ['h4', !g.down];
  return hands(g);
}

// まだ早い指の動きは、間違いにせず、受け流す。true なら、ゲームに伝えない
export function hold(g, act) {
  const k = step(g)[0];
  if (act === 'press') return (g.st === 'rin' && !g.res.two && !step(g)[1]) || (g.up2 && g.el === 'tuck' && ['takeoff', 'flip'].includes(g.st) && k === 'g3') || ((g.el === 'layout' || g.el === 'twist') && !g.lead && (g.st === 'takeoff' || (g.st === 'flip' && g.fl.t < Y.from)));
  if (act === 'move') return (g.st === 'support' && k === 'h4') || (g.el === 'twist' && k === 'c8' && g.lead?.s > Y.half);
  if (act === 'release') return (g.st === 'support' && !g.carry) || (g.el === 'tuck' && g.pressed && !g.opened && k === 'g4') || (g.st === 'hold' && k === 'h1' && g.pt > CFG.tapIgnore);
  return false;
}
