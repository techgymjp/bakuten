// 夕方の体育館のBGM。このゲームのために書いた曲で、音色も計算で作る。
// 床を蹴る「ダン」、手の「パン」、着地の「トン」とまぎれないよう、太鼓は使わない。
const R = 16000, BPM = 84, BEAT = 60 / BPM, BARS = 16;
// 1小節ごとの [低音, 和音]（数字は音の高さ。60 がまん中のド）
const CH = [
  [41, 57, 60, 64, 67], [40, 55, 60, 62, 67], [38, 57, 60, 64, 65], [46, 57, 58, 62, 65],
  [45, 57, 60, 65, 67], [46, 57, 58, 62, 65], [43, 58, 62, 65, 69], [48, 58, 60, 65, 67],
  [38, 57, 60, 64, 65], [45, 55, 60, 64, 67], [46, 57, 58, 62, 65], [41, 57, 60, 64, 67],
  [43, 58, 62, 65, 69], [45, 55, 60, 64, 67], [46, 57, 58, 62, 65], [48, 58, 60, 65, 67],
];
// 旋律 [拍, 高さ, 長さ]
const ME = [
  [0, 72, 1.5], [1.5, 74, .5], [2, 77, 1.5], [5, 76, .5], [5.5, 74, .5], [6, 72, 1.8], [9, 69, .5], [9.5, 72, .5], [10, 74, 1.8], [13, 72, .5], [13.5, 70, .5], [14, 69, 1.8],
  [17, 72, 1], [18, 77, 1], [19, 79, 1], [20, 77, 1.5], [21.5, 74, 1.5], [25, 74, .5], [25.5, 77, .5], [26, 81, 1.5], [28, 79, 2.5],
  [33, 81, .5], [33.5, 79, .5], [34, 77, 1.5], [36, 76, 1.5], [37.5, 72, 2], [41, 74, .5], [41.5, 77, .5], [42, 74, 1.5], [44, 72, 2.5],
  [49, 70, .5], [49.5, 74, .5], [50, 77, 1.5], [52, 76, 1], [53, 72, 2], [57, 74, .5], [57.5, 72, .5], [58, 69, 1.5], [60, 67, 3],
];
const hz = n => 440 * 2 ** ((n - 69) / 12);

export async function compose(ctx, step) {
  const N = Math.round(BARS * 4 * BEAT * R), b = ctx.createBuffer(2, N, R), A = b.getChannelData(0), B = b.getChannelData(1);
  // 余韻は曲の頭へ回し、つなぎ目が分からないようにする
  const put = (beat, sec, pan, fn) => {
    const s = Math.round(beat * BEAT * R), n = Math.round(sec * R), l = Math.cos((pan + 1) * Math.PI / 4), r = Math.sin((pan + 1) * Math.PI / 4);
    for (let i = 0; i < n; i++) { const v = fn(i / R) * Math.min(1, (n - i) / 400), k = (s + i) % N; A[k] += v * l; B[k] += v * r; }
  };
  const keys = (n, vol) => { const w = 2 * Math.PI * hz(n); return t => { const e = Math.exp(-t * 1.5) * Math.min(1, t * 90); return vol * e * Math.sin(w * t + 1.1 * Math.exp(-t * 3.5) * Math.sin(w * t) + .12 * Math.exp(-t * 14) * Math.sin(w * 7 * t)) * (1 + .1 * Math.sin(t * 27)); }; };
  const bass = (n, vol) => { const w = 2 * Math.PI * hz(n); return t => vol * Math.min(1, t * 70) * Math.exp(-t * 1.7) * (Math.sin(w * t) + .28 * Math.sin(2 * w * t) * Math.exp(-t * 4)); };
  const pluck = (n, vol, len) => { const w = 2 * Math.PI * hz(n), d = 1.1 + 1.6 / len; return t => { const v = w * t + .02 * Math.min(1, t * 2) * w / 30 * Math.sin(t * 31) * .3; return vol * Math.min(1, t * 120) * Math.exp(-t * d) * (Math.sin(v) + .32 * Math.sin(2 * v) * Math.exp(-t * 5) + .12 * Math.sin(4 * v) * Math.exp(-t * 11)); }; };
  const brush = vol => { let y = 0; return t => { const x = Math.random() * 2 - 1, h = x - y; y += h * .55; return vol * h * Math.sin(Math.PI * Math.min(1, t / .09)) ** 2; }; };
  for (let i = 0; i < BARS; i++) {
    const [lo, ...ch] = CH[i], t = i * 4;
    put(t, 1.7, 0, bass(lo, .2)); put(t + 2.5, 1, 0, bass(i % 2 ? lo + 7 : lo, .13));
    ch.forEach((n, k) => { put(t + k * .035, 2.9, -.45 + k * .3, keys(n, .062)); put(t + 2.5 + k * .03, 1.6, .45 - k * .3, keys(n, .034)); });
    for (let q = 0; q < 8; q++) put(t + q * .5 + (q % 2 ? .06 : 0), .09, q % 2 ? .35 : -.2, brush(q % 4 === 2 ? .03 : .015));
    step((i + 1) / BARS * .7); await new Promise(r => setTimeout(r));
  }
  for (const [i, [t, n, l]] of ME.entries()) {
    put(t, .7 + l * BEAT * 1.4, .12, pluck(n, .1, l)); put(t + .75, .6 + l * BEAT, -.5, pluck(n, .022, l)); // 2つ目はやまびこ
    if (i % 8 === 7) { step(.7 + .3 * i / ME.length); await new Promise(r => setTimeout(r)); }
  }
  return b;
}
