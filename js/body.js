// 横から見た体の骨組み。角度は度、反時計回り（後ろ回り）が正。
// pose = [骨盤の回転, 背中の反り, 股関節の曲げ, 膝の曲げ, 腕の上げ, 肘の曲げ, 首の反り, 足先の向き(絶対)]
export const L = { shin: 0.42, thigh: 0.42, spine: 0.125, uarm: 0.27, farm: 0.25, toe: 0.17, ankle: 0.08, wrist: 0.045 };
const D = Math.PI / 180;
const add = (p, a, l) => [p[0] + Math.cos(a * D) * l, p[1] + Math.sin(a * D) * l];

export function solve(q, hip) {
  const [P, S, H, K, A, E, N, FD] = q;
  const sp = [hip];
  for (let i = 0; i < 4; i++) sp.push(add(sp[i], P + 90 + (S * i) / 3, L.spine));
  const T = P + S;
  const sh = add(sp[4], T - 90, 0.03);
  const el = add(sh, T - 90 + A, L.uarm);
  const wr = add(el, T - 90 + A + E, L.farm);
  const neck = add(sp[4], T + 90 + N * 0.4, 0.07);
  const head = add(neck, T + 90 + N, 0.12);
  const kn = add(hip, P - 90 + H, L.thigh);
  const an = add(kn, P - 90 + H - K, L.shin);
  return { sp, sh, el, wr, neck, head, kn, an, T, headA: T + N, fd: FD, arm: T - 90 + A + E };
}

// 2本の骨を曲げて、p から t に届かせる。戻り値は [1本目の向き, 曲げ]
export function reach(p, t, a, b, s) {
  const x = t[0] - p[0], y = t[1] - p[1], d = Math.min(Math.hypot(x, y), a + b - .002), k = Math.acos((a * a + d * d - b * b) / (2 * a * d));
  return [(Math.atan2(y, x) + s * k) / D, 180 - Math.acos((a * a + b * b - d * d) / (2 * a * b)) / D];
}
// ブリッジの形。u=0 が仰向け、1 が上がりきった形。手と足は床に着いたまま
export function arch(u, B, deep = 0) {
  const [x, y, P, S0] = track(B.keys, u), S = S0 + deep * u, hip = [x, y], [h, K] = reach(hip, B.ankle, L.thigh, L.shin, 1), H = h - P + 90;
  const j = solve([P, S, H, K, 180, 0, 0, 0], hip), [a, E] = reach(j.sh, B.wrist, L.uarm, L.farm, -1), T = P + S;
  return [[P, S, H, K, ((a - T + 90) % 360 + 360) % 360, E, lerp(2, 26, u), 0], hip];
}

// 重心（体の各部分の重さの目安から求める）
export function com(j) {
  const w = [[j.head, .08], [j.sp[2], .48], [j.el, .1], [j.kn, .22], [j.an, .12]];
  let x = 0, y = 0;
  for (const [p, m] of w) { x += p[0] * m; y += p[1] * m; }
  return [x, y];
}

// 重心のまわりの回りにくさ（慣性モーメント）。丸まるほど小さくなり、速く回る
export function inertia(j) {
  const c = com(j), seg = [[j.head, j.head, .08], [j.sp[0], j.sp[4], .48], [j.sh, j.wr, .1], [j.sp[0], j.kn, .22], [j.kn, j.an, .12]];
  let I = 0;
  for (const [a, b, m] of seg) { const x = (a[0] + b[0]) / 2 - c[0], y = (a[1] + b[1]) / 2 - c[1]; I += m * (x * x + y * y + ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) / 12 + .006); }
  return I;
}

export const hipFromAnkle = (q, a) => { const j = solve(q, [0, 0]); return [a[0] - j.an[0], a[1] - j.an[1]]; };
export const hipFromWrist = (q, w) => { const j = solve(q, [0, 0]); return [w[0] - j.wr[0], w[1] - j.wr[1]]; };
export const ankleAt = (toeX, fd) => [toeX - L.toe * Math.cos(fd * D), L.ankle * Math.abs(Math.cos(fd * D)) + L.toe * Math.max(0, -Math.sin(fd * D))];

export const lerp = (a, b, t) => a + (b - a) * t;
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };

// keys: [[t, pose], ...] を、速さが途切れないようにつなぐ
export function track(keys, t) {
  const n = keys.length;
  if (t <= keys[0][0]) return keys[0][1].slice();
  if (t >= keys[n - 1][0]) return keys[n - 1][1].slice();
  let i = 0; while (t > keys[i + 1][0]) i++;
  const [t0, a] = keys[i], [t1, b] = keys[i + 1], h = t1 - t0, u = (t - t0) / h;
  const tan = (k, c) => {
    const p = keys[Math.max(0, k - 1)], r = keys[Math.min(n - 1, k + 1)];
    return (r[1][c] - p[1][c]) / (r[0] - p[0]);
  };
  const u2 = u * u, u3 = u2 * u;
  return a.map((v, c) => (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * h * tan(i, c) + (3 * u2 - 2 * u3) * b[c] + (u3 - u2) * h * tan(i + 1, c));
}

export const POSE = {
  ready: [0, 0, 0, 4, 92, 10, 0, 0],
  sit: [3, -6, 64, 52, -34, 6, 0, 0],
  over: [10, -12, 92, 52, 20, 12, 0, 0],
  knee: [-6, -4, 46, 84, -34, 6, 0, 0],
  bum: [14, -14, 114, 78, 48, 20, 0, 5],
  drive: [16, 3, 15, 25, 62, 10, 4, -8],
  takeoff: [33, 16, -8, 4, 168, 5, 14, -56],
  flight: [80, 42, -20, 22, 180, 3, 26, -20],
  touch: [125, 45, -22, 32, 180, 0, 22, 0],
  rise: [161, 33, -22, 20, 175, 2, 24, 44],
  hand: [189, 10, -8, 10, 171, 0, 16, 92],
  pike: [214, -12, 36, 6, 172, 0, 6, 166],
  press: [238, -26, 60, 6, 168, 0, -2, 224],
  hang: [252, -34, 78, 20, 162, 6, -4, 254],
  fly: [276, -28, 66, 14, 156, 8, -2, 292],
  land: [317, -18, 58, 30, 138, 10, 2, 348],
  absorb: [338, -8, 72, 82, 118, 14, 0, 360],
  squat: [326, -24, 112, 122, 84, 18, 0, 360],
  finish: [360, 3, 0, 3, 168, 3, 4, 360],
  dip: [-20, -8, 60, 60, -46, 8, 8, 0],
  lean: [0, -8, 68, 58, -24, 8, 0, 0],
  spring: [7, 9, -5, 2, 176, 3, 4, -60],
  rise2: [0, 10, -6, 6, 174, 4, 6, 0],
  tuck: [0, -48, 122, 132, 62, 50, -14, 0],
  open: [0, -14, 48, 22, 118, 10, 4, 0],
  jump: [0, 4, -2, 2, 176, 2, 6, -60],
};
