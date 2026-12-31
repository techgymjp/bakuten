import * as T from '../vendor/three.min.js';
import { Mesher, limb } from './mesher.js';
import { CFG } from './config.js';
import { com, clamp, lerp } from './body.js';
import { guidePoint, SPOT } from './game.js';

const D = Math.PI / 180, MAT_Z = 0.8, DIST = 8.5;
const c = h => new T.Color(h);
const C = { skin: c('#e3a67f'), hair: c('#2b1d1a'), top: c('#fbf3e2'), pants: c('#d63a26'), eye: c('#22181a'), coachTop: c('#20476b'), coachPants: c('#1b2738'), coachSkin: c('#c98d68'), coachHair: c('#4a4644'), shoe: c('#f0e6d4') };

function canvas(w, h, fn) { const e = document.createElement('canvas'); e.width = w; e.height = h; fn(e.getContext('2d'), w, h); const t = new T.CanvasTexture(e); t.colorSpace = T.SRGBColorSpace; return t; }
const grad = (g, x0, y0, x1, y1, ...s) => { const q = g.createLinearGradient(x0, y0, x1, y1); s.forEach((v, i) => q.addColorStop(i / (s.length - 1), v)); return q; };

// 夕方の体育館の壁（1枚の絵にして軽くする）。幅18m、高さ9m
function wall(g, w, h) {
  const m = w / 18, Y = y => h - y * m;
  g.fillStyle = grad(g, 0, 0, 0, h, '#6b3f3a', '#c07a4d', '#dba063'); g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(60,25,25,.16)'; for (let x = 0; x < w; x += m * .3) g.fillRect(x, 0, 2, Y(2.75));
  // 高い窓
  for (let i = 0; i < 7; i++) {
    const x = (.35 + i * 2.55) * m, ww = 2 * m, y0 = Y(5.75), hh = 2.8 * m;
    g.fillStyle = '#4b2a2b'; g.fillRect(x - .1 * m, y0 - .1 * m, ww + .2 * m, hh + .2 * m);
    g.fillStyle = grad(g, 0, y0, 0, y0 + hh, '#a8443f', '#dd6f43', '#f5a65a'); g.fillRect(x, y0, ww, hh);
    g.fillStyle = 'rgba(150,62,58,.55)'; g.beginPath(); g.moveTo(x, y0 + hh);
    for (let k = 0; k <= 8; k++) g.lineTo(x + ww * k / 8, y0 + hh - m * (.35 + .28 * Math.sin(i * 2.1 + k * .9)));
    g.lineTo(x + ww, y0 + hh); g.fill();
    g.fillStyle = '#4b2a2b'; for (const k of [1 / 3, 2 / 3]) g.fillRect(x + ww * k - .025 * m, y0, .05 * m, hh); g.fillRect(x, y0 + hh * .5, ww, .05 * m);
  }
  // 鏡
  const my = Y(2.6), mh = 2.15 * m; g.fillStyle = '#7c4a37'; g.fillRect(0, Y(2.72), w, 2.4 * m);
  for (let i = 0; i < 9; i++) {
    const x = i * 2 * m + .03 * m, ww = 1.94 * m;
    g.fillStyle = grad(g, x, my, x + ww, my + mh, '#f3c58d', '#d59a78', '#a9767a'); g.fillRect(x, my, ww, mh);
    g.fillStyle = 'rgba(255,240,205,.28)'; g.beginPath(); g.moveTo(x + ww * .2, my); g.lineTo(x + ww * .48, my); g.lineTo(x + ww * .2, my + mh); g.lineTo(x, my + mh); g.lineTo(x, my + mh * .8); g.fill();
    g.fillStyle = 'rgba(38,84,128,.4)'; g.fillRect(x, my + mh * .9, ww, mh * .1);
  }
  g.fillStyle = '#5b3328'; g.fillRect(0, Y(.35), w, .35 * m);
  g.fillStyle = '#e8c08a'; g.fillRect(0, Y(1.12), w, .06 * m); // 手すり
}
function floor(g, w, h) {
  g.fillStyle = grad(g, 0, 0, 0, h, '#c98249', '#a65f35'); g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += h / 24) { g.fillStyle = `rgba(80,35,15,${.12 + .08 * Math.sin(y * 7)})`; g.fillRect(0, y, w, 2); }
  g.fillStyle = 'rgba(255,214,140,.38)';
  for (let i = -1; i < 7; i++) { const x = i * w / 6.2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w * .1, 0); g.lineTo(x + w * .2, h); g.lineTo(x + w * .06, h); g.fill(); }
}
function mat(g, w, h) {
  g.fillStyle = grad(g, 0, 0, w, h, '#2f78b4', '#2465a0'); g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,205,130,.17)'; for (let i = 0; i < 4; i++) { const x = w * (.05 + i * .27); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w * .1, 0); g.lineTo(x + w * .15, h); g.lineTo(x + w * .05, h); g.fill(); }
  g.fillStyle = 'rgba(10,30,60,.35)'; for (let i = 1; i < 5; i++) g.fillRect(w * i / 5, 0, 3, h);
  g.fillStyle = '#f3ead6'; g.fillRect(0, h * .03, w, h * .025); g.fillRect(0, h * .945, w, h * .025);
}

// 平たい帯（なぞる線に使う）
class Ribbon {
  constructor(max, mat) {
    this.max = max; this.pos = new Float32Array(max * 6); this.g = new T.BufferGeometry();
    this.a = new T.BufferAttribute(this.pos, 3); this.a.setUsage(T.DynamicDrawUsage); this.g.setAttribute('position', this.a);
    const ix = []; for (let i = 0; i < max - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    this.g.setIndex(ix); this.mesh = new T.Mesh(this.g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  set(pts, w, z = .3) {
    const n = Math.min(pts.length, this.max);
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx *= w / l; dy *= w / l;
      this.pos.set([p[0] - dy, p[1] + dx, z, p[0] + dy, p[1] - dx, z], i * 6);
    }
    this.a.needsUpdate = true; this.g.setDrawRange(0, Math.max(0, n - 1) * 6);
  }
}

export class Stage {
  constructor(el, light) {
    this.light = light;
    this.r = new T.WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance', alpha: false });
    this.cap = light ? 1.5 : 2; this.scene = new T.Scene(); this.scene.background = c('#6b3f3a');
    this.cam = new T.PerspectiveCamera(30, 1, 1, 40); this.cx = -.62; this.dy = 0; this.panel = 0;
    const s = this.scene, tex = light ? 1024 : 2048;
    s.add(new T.HemisphereLight('#ffe3c0', '#6f6a8a', 2.1)); const sun = new T.DirectionalLight('#ffd19a', 2.4); sun.position.set(4, 6, 5); s.add(sun);
    const add = (geo, m, x, y, z) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); s.add(o); return o; };
    add(new T.PlaneGeometry(18, 9), new T.MeshBasicMaterial({ map: canvas(tex, tex / 2, wall) }), -1, 4.2, -3.5);
    const fl = add(new T.PlaneGeometry(18, 9), new T.MeshBasicMaterial({ map: canvas(512, 256, floor) }), -1, -.3, 1); fl.rotation.x = -Math.PI / 2;
    // マット。上の面は、沈む時だけ形を変える
    this.matG = new T.PlaneGeometry(14, MAT_Z * 2, 92, 8); this.matG.rotateX(-Math.PI / 2);
    add(this.matG, new T.MeshLambertMaterial({ map: canvas(1024, 192, mat), color: '#dfe6ee' }), -1.6, 0, 0);
    this.matY = this.matG.attributes.position; this.sunk = 0;
    add(new T.PlaneGeometry(14, .3), new T.MeshBasicMaterial({ color: '#17456f' }), -1.6, -.15, MAT_Z);
    const flat = (color, opacity = 1, over = false) => new T.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: !over, depthWrite: false, side: T.DoubleSide });
    this.sh = add(new T.CircleGeometry(1, 20), flat('#0c2440', .34), 0, .006, 0); this.sh.rotation.x = -Math.PI / 2;
    this.sh2 = add(new T.CircleGeometry(1, 20), flat('#0c2440', .24), 0, .005, -.62); this.sh2.rotation.x = -Math.PI / 2;
    // 重心の目盛り（マットの手前の面）
    const fz = MAT_Z + .01;
    this.zone = add(new T.PlaneGeometry(1, .13), flat('#ffd35c'), 0, -.15, fz);
    this.rail = add(new T.PlaneGeometry(1, .02), flat('#8fb9da'), 0, -.15, fz - .002);
    this.heel = add(new T.PlaneGeometry(.022, .2), flat('#fff6e0'), 0, -.15, fz + .001);
    this.dot = add(new T.CircleGeometry(.075, 24), flat('#fff6e0'), 0, -.15, fz + .004);
    this.dot2 = add(new T.CircleGeometry(.045, 20), flat('#d63a26'), 0, -.15, fz + .006);
    this.plumb = add(new T.PlaneGeometry(.014, 1), flat('#fff6e0', .6, true), 0, 0, .25);
    this.core = add(new T.CircleGeometry(.05, 20), flat('#fff6e0', .95, true), 0, 0, .26); this.core.renderOrder = 6;
    // なぞる道、描いた線、着く場所
    const gp = Array.from({ length: 40 }, (_, i) => guidePoint(i / 39));
    this.guide = new Ribbon(40, flat('#fff0c4', .34, true)); this.guide.set(gp, .1, .28); s.add(this.guide.mesh);
    this.line = new Ribbon(90, flat('#ff5a36', 1, true)); s.add(this.line.mesh); this.line.mesh.renderOrder = 6;
    this.start = add(new T.CircleGeometry(.1, 28), flat('#fff6e0', .95, true), ...guidePoint(0), .3); this.start.renderOrder = 6;
    this.run = add(new T.CircleGeometry(.055, 20), flat('#fff6e0', .9, true), 0, 0, .3); this.run.renderOrder = 6;
    this.spot = add(new T.CircleGeometry(1, 28), flat('#ffd35c', .85), SPOT, .012, 0); this.spot.rotation.x = -Math.PI / 2; this.spot.scale.set(.2, .34, 1);
    // 体
    const lam = new T.MeshLambertMaterial({ vertexColors: true });
    this.me = new Mesher(light ? 10 : 14); this.co = new Mesher(light ? 8 : 12);
    const m1 = new T.Mesh(this.me.geo, lam), m2 = new T.Mesh(this.co.geo, lam); m1.frustumCulled = m2.frustumCulled = false; s.add(m1, m2);
    this.glow = new Ribbon(24, flat('#fff1b8', .55, true)); s.add(this.glow.mesh); this.glow.mesh.renderOrder = 4;
    this.coX = -1.05; this.v = new T.Vector3(); this.slow = 0; this.frames = 0;
    this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight, a = w / h; this.w = w; this.h = h;
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, this.cap)); this.r.setSize(w, h, false);
    this.vh = clamp(2.55 / a, 3.4, 6.2); this.ground = a < .8 ? .3 : .29;
    this.cam.aspect = a; this.cam.fov = 2 * Math.atan(this.vh / 2 / DIST) / D; this.cam.updateProjectionMatrix();
  }
  // 遅い端末では、細かさを自動で下げる
  pace(dt) {
    if (dt > .1) return; this.slow = lerp(this.slow, dt, .04);
    if (++this.frames > 90 && this.slow > 1 / 42 && this.cap > .8) { this.cap = Math.max(.8, Math.min(this.cap, devicePixelRatio) - .35); this.frames = 0; this.resize(); }
  }
  // 画面の位置を、体の面の位置に直す
  world(px, py) {
    const v = this.v.set(px / this.w * 2 - 1, 1 - py / this.h * 2, .5).unproject(this.cam), o = this.cam.position, k = -o.z / (v.z - o.z);
    return [o.x + (v.x - o.x) * k, o.y + (v.y - o.y) * k];
  }
  place(snap, dt) {
    const k = snap ? 1 : 1 - Math.exp(-dt * 3.2), mid = this.vh * (.5 - this.ground) - this.vh * this.panel;
    this.cx = lerp(this.cx, this.wantX, k); this.dy = lerp(this.dy, mid, k);
    this.cam.position.set(this.cx, this.dy + 1.15, DIST); this.cam.lookAt(this.cx, this.dy, 0); this.cam.updateMatrixWorld();
  }

  draw(g, dt, ui) {
    const j = g.j, st = g.st, moved = ['push', 'land'].includes(st) || (st === 'done' && !g.lastFall);
    this.wantX = moved ? g.lx - .55 : st === 'done' ? -.45 : -.62; if (ui.title) this.wantX = -.42; if (st === 'done' && this.w / this.h >= .8) this.wantX += .9;
    this.panel = st === 'done' ? clamp(ui.sheet - this.ground + .05, 0, .34) : 0;
    this.place(ui.snap, dt);

    // 沈むマット
    if (g.sink > .001 || this.sunk > .001) {
      const p = this.matY; for (let i = 0; i < p.count; i++) { const dx = p.getX(i) - 1.6 - g.sinkX, dz = p.getZ(i); p.setY(i, -g.sink * Math.exp(-(dx * dx) / .16 - (dz * dz) / .14)); }
      p.needsUpdate = true; this.sunk = g.sink;
    }
    const cg = com(j), high = clamp(cg[1] / 1.4);
    this.sh.position.set(cg[0], .006 - g.sink * .5, 0); this.sh.scale.set(.42 + .25 * high, .22 + .08 * high, 1); this.sh.visible = g.sink < .02;

    // 目盛り
    const showG = !ui.title && ['ready', 'hold'].includes(st), fx = x => this.cx + (x - this.cx) * (DIST - MAT_Z) / DIST;
    for (const m of [this.zone, this.rail, this.heel, this.dot, this.dot2, this.plumb, this.core]) m.visible = showG;
    if (showG) {
      const R = CFG.release, a = fx(-.06 - R.from), b = fx(-.06 - R.to), lo = fx(-.62), hi = fx(.2), x = fx(Math.max(-.62, cg[0])), inz = st === 'hold' && g.inZone();
      this.zone.position.x = (a + b) / 2; this.zone.scale.x = a - b; this.rail.position.x = (lo + hi) / 2; this.rail.scale.x = hi - lo; this.heel.position.x = fx(-.06);
      this.dot.position.x = this.dot2.position.x = x; const k = inz ? 1.25 : 1; this.dot.scale.setScalar(k); this.dot2.scale.setScalar(k * (inz ? 1.15 : 1));
      this.core.position.set(cg[0], cg[1], .26); this.plumb.position.set(cg[0], cg[1] / 2, .25); this.plumb.scale.y = cg[1];
    }
    // なぞる道
    const tr = !ui.title && (st === 'takeoff' || st === 'air');
    this.guide.mesh.visible = tr; this.spot.visible = tr || st === 'support';
    this.start.visible = tr && !g.stroke.length; this.run.visible = tr && !g.stroke.length;
    if (tr) { const b = 1 + .22 * Math.sin(ui.t * 9); this.start.scale.setScalar(b); const [x, y] = guidePoint((ui.t * .9) % 1); this.run.position.set(x, y, .3); }
    this.spot.position.x = st === 'support' ? g.lx : SPOT;
    const on = g.stroke.length > 1 && !ui.title; this.line.mesh.visible = on; if (on) this.line.set(g.stroke, .034, .31);

    this.person(j, g); this.coach(g, dt);
    // 体の線
    const w = [j.wr, j.el, j.sh, ...j.sp.slice(1, 4).reverse(), j.sp[0], j.kn, j.an], P = [];
    for (let i = 0; i < w.length - 1; i++) { P.push(w[i], [(w[i][0] + w[i + 1][0]) / 2, (w[i][1] + w[i + 1][1]) / 2]); } P.push(w[w.length - 1]);
    this.glow.set(P, .011, .27); this.glow.mesh.visible = !ui.title;
    this.r.render(this.scene, this.cam);
  }

  person(j, g) {
    const m = this.me, z3 = (p, z) => [p[0], p[1], z]; m.begin();
    // 胴
    const s = j.sp, a0 = [s[0][0] * 1.5 - s[1][0] * .5, s[0][1] * 1.5 - s[1][1] * .5];
    const key = [a0, s[0], s[1], s[2], s[3], s[4], j.neck, [lerp(j.neck[0], j.head[0], .5), lerp(j.neck[1], j.head[1], .5)]];
    const ra = [.05, .108, .1, .096, .11, .074, .045, .042], rb = [.09, .15, .138, .146, .168, .13, .05, .046];
    const P = [], A = [], B = [], Q = [];
    P.push(z3(a0, 0)); A.push(0); B.push(0); Q.push(C.pants);
    for (let i = 0; i < key.length - 1; i++) for (let u = 0; u < 1; u += 1 / 3) {
      const p = key[Math.max(0, i - 1)], q = key[i], r = key[i + 1], t = key[Math.min(key.length - 1, i + 2)];
      const cr = c => .5 * (2 * q[c] + (r[c] - p[c]) * u + (2 * p[c] - 5 * q[c] + 4 * r[c] - t[c]) * u * u + (3 * q[c] - p[c] - 3 * r[c] + t[c]) * u ** 3), e = u * u * (3 - 2 * u);
      P.push([cr(0), cr(1), 0]); A.push(lerp(ra[i], ra[i + 1], e)); B.push(lerp(rb[i], rb[i + 1], e)); Q.push(i + u < 1.9 ? C.pants : i + u < 5.4 ? C.top : C.skin);
    }
    m.tube(P, A, B, Q);
    // 頭
    const ha = (j.headA + 90) * D, up = [Math.cos(ha), Math.sin(ha), 0], f = [Math.sin(ha), -Math.cos(ha)], h = j.head, at = (u, v, z) => [h[0] + up[0] * u + f[0] * v, h[1] + up[1] * u + f[1] * v, z];
    m.ball(at(0, 0, 0), up, .1, .088, .125, C.skin, 9); m.ball(at(.03, -.026, 0), up, .102, .098, .118, C.hair, 9); m.ball(at(-.02, .098, 0), up, .016, .014, .02, C.skin, 5);
    for (const z of [-.04, .04]) m.ball(at(.004, .09, z), up, .01, .011, .017, C.eye, 5);
    // 脚と腕
    for (const e of [-1, 1]) {
      let [p, r] = limb([z3(j.sp[0], .075 * e), z3(j.kn, .085 * e), z3(j.an, .08 * e)], [.092, .06, .042]); m.tube(p, r, r, r.map(() => C.pants));
      const fd = j.fd * D, co = Math.cos(fd), si = Math.sin(fd), ft = (x, y) => [j.an[0] + co * x - si * y, j.an[1] + si * x + co * y, .08 * e];
      m.tube([ft(-.07, -.04), ft(-.065, -.04), ft(-.03, -.03), ft(.05, -.038), ft(.13, -.055), ft(.17, -.06), ft(.18, -.06)], [0, .028, .044, .038, .024, .016, 0], [0, .026, .036, .042, .046, .034, 0], Array(7).fill(C.skin));
      [p, r] = limb([z3(j.sh, .15 * e), z3(j.el, .185 * e), z3(j.wr, .18 * e)], [.056, .042, .031]); m.tube(p, r, r, r.map(() => C.top));
      // 手：着いている間は、指先が足の方を向く
      const ar = j.arm, ab = lerp(ar, 360, g.flat) * D, hx = Math.cos(ab), hy = Math.sin(ab), w = j.wr, hd = x => [w[0] + hx * x, w[1] + hy * x - .022 * g.flat, .18 * e];
      m.tube([hd(-.02), hd(-.015), hd(.03), hd(.08), hd(.125), hd(.14)], [0, .026, .024, .018, .013, 0], [0, .03, .042, .044, .032, 0], Array(6).fill(C.skin));
    }
    m.end();
  }

  // 先生。奥に立ち、支えが要る時に手を伸ばす
  coach(g, dt) {
    const m = this.co, k = g.assist, near = clamp(g.hip[0] - .02, -2.3, -.7), want = g.assistOn ? near : g.st === 'ready' ? -1.25 : clamp(g.hip[0] - .55, -2.75, -1.15);
    this.coX = lerp(this.coX, want, 1 - Math.exp(-dt * (g.assistOn ? 9 : 2.5))); if (dt === 0) this.coX = want;
    const x = this.coX, z = -.62, b = k * .16, dip = k * clamp(.95 - g.hip[1], 0, .55) * .75; m.begin();
    const hip = [x, .92 - dip, z - b * .6], ch = [x, 1.38 - dip * 1.05 - b * .3, z + b], hd = [x + clamp((g.hip[0] - x) * .15, -.03, .03), ch[1] + .27, ch[2] + .03 + b * .3];
    m.tube([[x, hip[1] - .07, hip[2]], [x, hip[1] - .06, hip[2]], hip, [x, (hip[1] + ch[1]) / 2, (hip[2] + ch[2]) / 2], ch, [x, ch[1] + .09, ch[2]], [x, ch[1] + .13, ch[2]], [x, ch[1] + .22, ch[2]]],
      [0, .13, .165, .16, .195, .13, .055, .05], [0, .1, .125, .12, .13, .09, .05, .05], [C.coachPants, C.coachPants, C.coachPants, C.coachTop, C.coachTop, C.coachTop, C.coachSkin, C.coachSkin]);
    m.ball(hd, [0, 1, 0], .09, .102, .13, C.coachSkin, 9); m.ball([hd[0], hd[1] + .035, hd[2] - .028], [0, 1, 0], .099, .1, .118, C.coachHair, 8);
    for (const e of [-1, 1]) m.ball([hd[0] + .036 * e, hd[1], hd[2] + .098], [0, 1, 0], .011, .01, .016, C.eye, 4);
    for (const e of [-1, 1]) {
      const an = [x + .15 * e, .09, z + .02], kn = [x + .14 * e, (hip[1] + .09) / 2, z + .03 + Math.sqrt(Math.max(0, .195 - (hip[1] - .09) ** 2 / 4)) * .55];
      let [p, r] = limb([[x + .09 * e, hip[1], hip[2]], kn, an], [.1, .068, .05]); m.tube(p, r, r, r.map(() => C.coachPants));
      m.ball([an[0], .05, an[2] + .06], [0, 0, 1], .05, .05, .13, C.shoe, 5);
      const sh = [x + .19 * e, ch[1] + .04, ch[2]], idle = [x + .27 * e, hip[1] - .02, z + .12], hold = [g.hip[0] + .1 * e, g.hip[1] - .1, -.1], wr = [0, 1, 2].map(i => lerp(idle[i], hold[i], k));
      const d = Math.hypot(wr[0] - sh[0], wr[1] - sh[1], wr[2] - sh[2]), bend = Math.sqrt(Math.max(0, .3 ** 2 - (d / 2) ** 2)), el = [(sh[0] + wr[0]) / 2 + bend * .75 * e, (sh[1] + wr[1]) / 2 - bend * .6, (sh[2] + wr[2]) / 2];
      [p, r] = limb([sh, el, wr], [.066, .05, .037]); m.tube(p, r, r, r.map(() => C.coachTop)); m.ball(wr, [0, .4, .92], .034, .045, .08, C.coachSkin, 5);
    }
    m.end(); this.sh2.position.set(x, .005, z); this.sh2.scale.set(.34, .16, 1);
  }
}
