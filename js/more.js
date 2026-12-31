// 倒立ブリッジとマカコの形。形も時間も、こちらで計算して決めた目安で、実測ではない
import { CFG } from './config.js?v=14';
import { solve, track, arch, mix, clamp, ease, lerp, hipFromWrist, hipFromAnkle, POSE as K, L } from './body.js?v=14';

// 倒立ブリッジの前半。手を着く所を 0、進む向きを前とする：[腰x, 腰y, 骨盤, 反り, 股, 膝, 腕, 肘, 首, 足先, 前後の開き]
const KICK = [[0, [-.96, .92, 0, 0, 0, 3, 168, 3, 2, 0, 0]], [.3, [-.7, .8, -26, 0, 18, 28, 168, 3, 6, 0, 32]], [.58, [-.44, .88, -92, 0, 44, 12, 172, 4, 14, -20, 48]], [.8, [-.16, 1.02, -152, 2, 22, 4, 177, 3, 18, -100, 34]], [1, [0, 1.09, -180, 2, 0, 2, 178, 2, 16, -150, 0]]];
const END = (() => { const [q] = arch(1, CFG.bridge); q[0] -= 360; q[7] -= 360; return q; })();
const STAND = KICK[4][1].slice(2, 10);
const OVER = [[0, STAND], [.3, [-196, 38, -16, 14, 180, 2, 24, -170]], [.62, [-236, 70, -24, 52, 186, 4, 28, -250]], [.86, [-275, 80, -12, 76, mix(STAND, END, .8)[4], 6, 27, -335]], [1, END]];
// u=0 が立った形、1 が倒立、2 がブリッジ。x は手を着く所
export function kickOver(u, x) {
  if (u < 1) { const r = track(KICK, u), q = r.slice(2, 10), w = hipFromWrist(q, [x, L.wrist]), k = ease((u - .72) / .28); return [q, [lerp(x + r[0], w[0], k), lerp(r[1], w[1], k)], r[10]]; }
  const q = track(OVER, u - 1); return [q, hipFromWrist(q, [x, L.wrist]), 0];
}

// 技をつなぐ時。ブリッジから起き上がった形と、足の場所（手を着く所を 0、進む向きを前とする）
const UPQ = KICK[0][1].slice(2, 10), RISE = [[0, END], [.35, [-318, 74, -12, 62, 188, 4, 24, -360]], [.7, [-346, 38, 2, 38, 178, 4, 14, -360]], [1, UPQ.map((v, i) => i === 0 || i === 7 ? v - 360 : v)]];
const footAt = u => { const [q, h] = kickOver(u, 0); return solve(q, h).an[0]; };
export const FEET = [footAt(0), footAt(2)], STAND0 = UPQ;
export const riseUp = u => track(RISE, u);

// マカコ。後ろに片手を着いてしゃがみ、低く回って、もう片方の手を着く：[肩x, 肩y, 骨盤, 反り, 股, 膝, 腕, 肘, 首, 足先, 前後の開き]
const M = CFG.macaco, SQ = [42, 4, 86, 126, -40, 10, 6, 0];
const ROLL = [[0, null], [.2, [-.7, .5, 78, 14, 34, 84, 160, 20, 14, -40, 14]], [.42, [-.76, .5, 128, 26, 6, 52, 178, 10, 24, 40, 34]], [.62, [-.84, .5, 176, 18, 26, 54, 172, 6, 20, 90, 40]], [.82, [-.93, .5, 226, -4, 60, 46, 165, 6, 10, 200, 26]], [1, [-1.03, .67, 286, -22, 112, 96, 150, 10, 4, 330, 4]]];
// 足が床の下に入らない高さまで、体を上げる
export const onFloor = (q, h) => { const j = solve(q, h); return [h[0], h[1] + Math.max(0, L.ankle - j.an[1], L.ankle - j.kn[1])]; };
export function squatDown(u) { const q = mix(K.ready, SQ, ease(u)); return [q, hipFromAnkle(q, [0, L.ankle])]; }
export function macaco(p, q0, h0) {
  const j = solve(q0, h0), a = [j.sp[4][0], j.sp[4][1], ...q0, 0], r = track(ROLL.map(([t, v]) => [t, v || a]), p), q = r.slice(2, 10), z = solve(q, [0, 0]).sp[4];
  return [q, onFloor(q, [r[0] - z[0], r[1] - z[1]]), r[10]];
}
// 手の重みと場所。1つ目の手は早く離れ、2つ目の手は後から着く
export const hands = (st, u) => st === 'msq' ? [ease((u - .45) / .45), 0] : [1 - ease((u - .6) / .2), ease((u - .36) / .16) * (1 - ease((u - .88) / .12))];
export const PLACE = { one: [M.one, .16], two: [M.two, -.16] };
