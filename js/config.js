// 調整する値は、すべてここにまとめる。
// 「本当の秒」は本当の速さでの秒数、「手の秒」は遊ぶ人の手元の秒数。
export const URL_GAME = 'https://techgymjp.github.io/bakuten/';

export const CFG = {
  // 時間の遅さ。slow=6 は 6分の1 の速さ。cue=true の間は「離す」などの合図を出す
  speeds: [
    { id: '1/6', slow: 6, hold: 1.7, takeoff: 0.42, cue: true, landBefore: 0.4, landAfter: 0.35 },
    { id: '1/3', slow: 3, hold: 1.3, takeoff: 0.32, cue: true, landBefore: 0.28, landAfter: 0.26 },
    { id: '1/2', slow: 2, hold: 1.05, takeoff: 0.26, cue: false, landBefore: 0.22, landAfter: 0.22 },
    { id: 'real', slow: 1, hold: 0.8, takeoff: 0.2, cue: false, landBefore: 0.17, landAfter: 0.18 },
  ],
  // 本当の秒（目安。1人の動画から測られた値で、誰でもこの秒数という意味ではない）
  air: 0.2, support: 0.45, push: 0.15,

  // 離す時：重心がかかとから何m後ろにあれば合うか
  release: { from: -0.015, to: 0.27, early: 0.015 }, // early: これより手前だと真上に跳ぶ
  sitAt: 1.5,        // hold の何倍で尻もちになるか
  swingMin: 0.38,    // 振り込みと認める長押しの割合
  tapIgnore: 0.14,   // これより短い長押しは、触れただけとみなす（手の秒）

  // なぞる線：楕円の道。r は道からの広がりの比（1 が手本）
  guide: { cx: -0.8, rx: 0.6, ry: 1.42, start: 48 },
  trace: { rMin: 0.8, rMax: 1.24, cover: 0.6, spot: 0.2, grace: 0.3 }, // grace は手の秒
  hand: { min: -1.72, max: -1.05 }, // 手が着ける範囲

  // 支えとはじき：0 が着手、0.5 が倒立、1 が手が離れるころ
  holdMin: 0.58,
  flick: { from: 0.64, to: 1.1, pad: 0.04, limit: 1.32, dist: 0.035, within: 0.11 }, // dist は画面の高さとの比
  step: 0.9,         // 手から足が着く所までの距離（m）

  // 補助の4段階。wide は幅の広げ方（1 がいちばん広い、0 が本当の幅）、h は台の高さ(m)、slope は坂の傾き
  levels: [
    { wide: 1, h: 0, slope: 0 },       // 先生の手が背中に
    { wide: 0.6, h: 0.27, slope: 0.1 }, // 坂のマット
    { wide: 0.3, h: 0.28, slope: 0 },  // 厚いマット、先生は横に
    { wide: 0, h: 0, slope: 0 },       // 補助なし
  ],
  // wide=1 の時に、それぞれの幅をどれだけ広げるか
  widen: { from: 0.03, to: 0.07, r: 0.1, spot: 0.1, cover: 0.15, grace: 0.3, hold: 0.06, flick: 0.06, tuckTo: 0.04, wait: 0.05, turn: 12 },
  pass: { moves: 5, times: 2 },        // この数以上合う回が times 回たまると、補助がひとつ減る
  partHold: 0.72, streak: 3,           // 「ここだけ練習」：支えたと認める所、つづけて合わせる回数

  // 目を閉じて（秒は手の秒）。tol は速さごとの、合ったとみなす幅
  eyes: { lead: 2.6, ready: 1.5, ahead: 0.12, minGap: 0.42, after: 0.5, rest: 1.4, tol: [0.4, 0.3, 0.24, 0.17] },

  // ブリッジ（なぞって上げ、止めて、なぞって下りる。秒は手の秒）
  bridge: {
    guide: { cx: -0.53, rx: 0.62, ry: 0.95, start: 28 },
    rate: 1.1,                         // 体が指を追う速さ（道のり/秒）
    liftMin: 1.1, downMin: 1.1,        // これより短い時間でなぞると、速すぎ
    hold: 2, still: 0.09, settle: 0.45,             // 止める秒数と、指が動いてよい幅(m)
    ankle: [0, 0.08], wrist: [-1.02, 0.045],
    // 腰の位置(x, y)、骨盤の回転、背中の反り。寝た形から、上がった形まで
    keys: [[0, [-0.40, 0.12, 90, 2]], [0.33, [-0.44, 0.34, 80, 22]], [0.66, [-0.49, 0.50, 72, 52]], [1, [-0.56, 0.64, 66, 80]]],
  },

  // 難しい技（秒は本当の秒。目安で、実測ではない。形も、こちらで計算して決めたもの）
  round: { x: -1.0, gap: 0.2, near: 0.26, enter: 0.42, two: 0.5, grace: 0.45 }, // 手を着く場所、1と2の間、合ったとみなす幅(m)、手が着くまで、2に触れてよい時（割合）、待つ手の秒
  layout: {
    flight: 0.8, end: 326,             // 床を離れて足が着くまで、着地した時の体の向き
    from: 0.05, to: 0.3, pad: 0.06,    // なぞり始める時刻の幅。pad は手の秒
    x: -0.2, y: 1.95, len: 1.15,       // なぞる線の場所と長さ(m)
    bend: 0.13,                        // 線からのずれの許す幅(m)
    half: 0.42, side: 0.17,            // ひねり：線のここまで来たら、横へこれだけ(m)はじく
    spinFrom: 0.2, spinTo: 0.5, spinTime: 0.32,
  },
  kick: { x: -.55, near: .32, enter: 1.5, stand: 1.1, overMin: 1.5, guide: { cx: -.55, rx: 1.02, ry: 1.78, start: 90 } }, // 倒立ブリッジ（秒は手の秒）：手を着く所、合ったとみなす幅(m)、倒立まで、倒立で待つ、足を下ろす最短
  macaco: { one: -.68, two: -.98, squat: .75, late: 1.45, sit: 1.8, air: .8, wait: .46, rMin: .6, rMax: 1.3, spot: .3, foot: -1.6, guide: { cx: -.5, rx: .48, ry: .66, start: 25 } }, // マカコ：1つ目と2つ目の手(m)、しゃがみきるまで（速さごとの長押しに掛ける）、離してよい終わり、尻もち、回る本当の秒、2つ目の手を待つ所
  show: { start: 4.4, end: -7.6, sec: 30, max: 8 }, // 発表会：始める場所と、マットの終わり(m)、演技の長さ（手の秒）、技の数
  day: 3,                              // 今日の1本：1日の回数
  chain: { start: 3, land: 1.5 },      // つなげる技：始める場所(m)、着地で押してよい秒の倍率

  // バク宙（秒は本当の秒。目安で、実測ではない）
  tuck: {
    from: -0.2, to: 0.004,            // 離す時の重心。かかとより前（まっすぐ）が正しい
    swingMin: 0.42, tooEarly: 0.24,    // 長押しの割合。tooEarly より早いと、小さく跳ぶだけになる
    flight: 0.68,                      // 床を離れて足が着くまで
    spin: 205,                         // 体を伸ばしている時の回る速さ（度/秒）。丸まると物理どおりに速くなる
    fold: 0.055, unfold: 0.06,         // 丸まる、開くのにかかる時間
    waitFrom: 0.2, waitTo: 0.37, pad: 0.045, // 抱え始める時刻の幅。pad は手の秒
    minHold: 0.1,                      // これより短いと、抱えたとみなさない
    landFrom: 300, landTo: 347,        // 着地した時の体の向きが、この間なら足から立てる
    loose: [0, 0, 6, 15],              // 速さごとに、上の幅を両側へ広げる度数
    safeFrom: 262, safeTo: 385,        // ここまでは先生が手を添えて立てる。外れたら受け止める
    back: -0.32,                       // 足が着く位置(m)
  },
};
