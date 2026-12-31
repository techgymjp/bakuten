import * as T from '../vendor/three.min.js';
import { Mesher, limb } from './mesher.js?v=4';
import { CFG } from './config.js?v=4';
import { com, clamp, lerp } from './body.js?v=4';
import { guidePoint, SPOT } from './game.js?v=4';

const D = Math.PI / 180, MAT_Z = 0.8, DIST = 8.5;
const c = h => new T.Color(h);
const C = { skin: c('#e3a67f'), hair: c('#2b1d1a'), top: c('#fbf3e2'), pants: c('#d63a26'), eye: c('#22181a'), coachTop: c('#20476b'), coachPants: c('#1b2738'), coachSkin: c('#c98d68'), coachHair: c('#4a4644'), shoe: c('#f0e6d4'), sole: c('#8b3a2c'), white: c('#f7efe6'), lip: c('#b5604f'), coachLip: c('#8f5444'), nail: c('#efc0a2'), cuff: c('#e6dac2'), pantsD: c('#a92a1b'), coachD: c('#16324f') };
const WALL = -3.5; // 鏡のある壁の奥行き

// 形はそのままに、ふちへ窓の光を足して立体感を出す。tint があれば鏡の色を重ねる
function bodyMat(tint) {
  const m = new T.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float rim = pow(1. - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0., 1.), 3.);
    outgoingLight += vec3(1., .62, .34) * rim * .34 * (.5 + .5 * normalize(vNormal).y);
    ${tint ? 'outgoingLight = mix(outgoingLight, vec3(.66, .36, .27), .5);' : ''}
    #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => tint ? 'mirror' : 'body';
  return m;
}

function canvas(w, h, fn) { const e = document.createElement('canvas'); e.width = w; e.height = h; fn(e.getContext('2d'), w, h); const t = new T.CanvasTexture(e); t.colorSpace = T.SRGBColorSpace; return t; }
const grad = (g, x0, y0, x1, y1, ...s) => { const q = g.createLinearGradient(x0, y0, x1, y1); s.forEach((v, i) => q.addColorStop(i / (s.length - 1), v)); return q; };

// 木目。細い線を重ねて板らしくする
function grain(g, x, y, w, h, n, dark) { for (let i = 0; i < n; i++) { const a = Math.random(); g.fillStyle = dark ? `rgba(60,25,12,${.03 + a * .07})` : `rgba(255,220,160,${.02 + a * .06})`; const l = w * (.15 + Math.random() * .5); g.fillRect(x + Math.random() * (w - l), y + Math.random() * h, l, 1 + (a > .8)); } }

// 夕方の体育館の壁（1枚の絵にして軽くする）。幅18m、高さ9m
function wall(g, w, h) {
  const m = w / 18, Y = y => h - y * m;
  g.fillStyle = grad(g, 0, 0, 0, h, '#5d3733', '#a9683f', '#c98c55'); g.fillRect(0, 0, w, h);
  for (let x = 0, i = 0; x < w; x += m * .3, i++) { g.fillStyle = `rgba(${i % 3 ? '50,20,18' : '255,205,140'},${.05 + .05 * Math.abs(Math.sin(i * 3.7))})`; g.fillRect(x, 0, m * .3, Y(2.75)); g.fillStyle = 'rgba(45,18,16,.35)'; g.fillRect(x, 0, 2, Y(2.75)); }
  // 高い窓
  for (let i = 0; i < 7; i++) {
    const x = (.35 + i * 2.55) * m, ww = 2 * m, y0 = Y(5.75), hh = 2.8 * m;
    g.fillStyle = 'rgba(40,15,14,.4)'; g.fillRect(x - .1 * m, y0 - .06 * m, ww + .26 * m, hh + .26 * m);
    g.fillStyle = '#4b2a2b'; g.fillRect(x - .1 * m, y0 - .1 * m, ww + .2 * m, hh + .2 * m);
    g.fillStyle = grad(g, 0, y0, 0, y0 + hh, '#8f3f48', '#c9583f', '#ec8b4a', '#ffc277'); g.fillRect(x, y0, ww, hh);
    g.save(); g.beginPath(); g.rect(x, y0, ww, hh); g.clip();
    for (let k = 0; k < 5; k++) { g.fillStyle = `rgba(255,${190 + k * 8},150,.13)`; g.beginPath(); g.ellipse(x + ww * ((i * .37 + k * .29) % 1), y0 + hh * (.2 + .11 * k), ww * (.3 + .1 * (k % 3)), hh * .025, -.05, 0, 7); g.fill(); }
    for (const [d, col] of [[.62, 'rgba(158,72,62,.6)'], [.36, 'rgba(98,44,50,.85)']]) { g.fillStyle = col; g.beginPath(); g.moveTo(x, y0 + hh); for (let k = 0; k <= 24; k++) g.lineTo(x + ww * k / 24, y0 + hh - m * (d + .13 * Math.sin(i * 2.1 + k * .5 + d * 9) + .035 * Math.sin(k * 2.3 + i))); g.lineTo(x + ww, y0 + hh); g.fill(); }
    g.restore();
    g.fillStyle = '#4b2a2b'; for (const k of [1 / 3, 2 / 3]) g.fillRect(x + ww * k - .025 * m, y0, .05 * m, hh); g.fillRect(x, y0 + hh * .5, ww, .05 * m);
    g.fillStyle = 'rgba(255,190,120,.45)'; g.fillRect(x - .1 * m, y0 + hh + .06 * m, ww + .2 * m, .025 * m);
  }
  // 鏡。向かいの壁と窓の明かり、床が映る
  const my = Y(2.6), mh = 2.15 * m; g.fillStyle = '#6b3d2d'; g.fillRect(0, Y(2.72), w, 2.4 * m);
  g.fillStyle = grad(g, 0, my, 0, my + mh, '#c08a63', '#b57c5b', '#9c6a55'); g.fillRect(0, my, w, mh);
  for (let i = 0; i < 9; i++) { const x = (i * 2.1 + .5) * m; g.fillStyle = grad(g, 0, my, 0, my + mh * .3, '#f6c58a', '#e6a56f'); g.fillRect(x, my, 1.3 * m, mh * .27); g.fillStyle = 'rgba(120,68,50,.7)'; g.fillRect(x + .63 * m, my, .05 * m, mh * .27); }
  g.fillStyle = grad(g, 0, my + mh * .74, 0, my + mh, '#a5683f', '#b97a49'); g.fillRect(0, my + mh * .74, w, mh * .26);
  g.fillStyle = 'rgba(33,86,130,.72)'; g.fillRect(0, my + mh * .86, w, mh * .14);
  for (let i = 0; i < 9; i++) {
    const x = i * 2 * m, ww = 2 * m; g.fillStyle = 'rgba(255,240,215,.10)'; g.beginPath(); g.moveTo(x + ww * .25, my); g.lineTo(x + ww * .55, my); g.lineTo(x + ww * .25, my + mh); g.lineTo(x, my + mh); g.lineTo(x, my + mh * .85); g.fill();
    g.fillStyle = '#6b3d2d'; g.fillRect(x - .018 * m, my, .036 * m, mh); g.fillStyle = 'rgba(255,235,205,.5)'; g.fillRect(x + .018 * m, my, .01 * m, mh);
  }
  g.fillStyle = '#4e2c22'; g.fillRect(0, Y(.35), w, .35 * m); g.fillStyle = 'rgba(255,190,130,.25)'; g.fillRect(0, Y(.35), w, .02 * m);
}
function floor(g, w, h) {
  g.fillStyle = grad(g, 0, 0, 0, h, '#b9753f', '#97572f'); g.fillRect(0, 0, w, h);
  const n = 20, ph = h / n;
  for (let r = 0; r < n; r++) for (let x = -((r * 137) % 200) / 200 * w / 5; x < w; x += w / 5) { g.fillStyle = `rgba(${(r * 7 + x | 0) % 2 ? '255,205,140' : '70,28,12'},${.05 + .09 * Math.random()})`; g.fillRect(x, r * ph, w / 5, ph); g.fillStyle = 'rgba(55,22,10,.45)'; g.fillRect(x, r * ph, 1.5, ph); g.fillRect(x, r * ph, w / 5, 1.2); }
  grain(g, 0, 0, w, h, 900, true); grain(g, 0, 0, w, h, 400, false);
  g.fillStyle = 'rgba(255,206,130,.27)';
  for (let i = -1; i < 7; i++) { const x = i * w / 6.2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w * .1, 0); g.lineTo(x + w * .2, h); g.lineTo(x + w * .06, h); g.fill(); }
  g.fillStyle = grad(g, 0, h * .3, 0, h, 'rgba(50,18,12,0)', 'rgba(50,18,12,.35)'); g.fillRect(0, 0, w, h);
}
function mat(g, w, h) {
  g.fillStyle = grad(g, 0, 0, 0, h, '#2a6ea8', '#2f7ab6', '#266aa5'); g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(255,255,255,.035)' : 'rgba(0,15,40,.05)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  g.fillStyle = 'rgba(255,205,130,.15)'; for (let i = 0; i < 6; i++) { const x = w * (.03 + i * .17); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w * .06, 0); g.lineTo(x + w * .1, h); g.lineTo(x + w * .035, h); g.fill(); }
  for (let i = 1; i < 7; i++) { const x = w * i / 7; g.fillStyle = grad(g, x - 9, 0, x + 9, 0, 'rgba(8,28,58,0)', 'rgba(8,28,58,.5)', 'rgba(8,28,58,0)'); g.fillRect(x - 9, 0, 18, h); g.fillStyle = 'rgba(160,205,240,.3)'; g.fillRect(x + 5, 0, 1.5, h); }
  g.fillStyle = '#e9dfca'; g.fillRect(0, h * .03, w, h * .02); g.fillRect(0, h * .95, w, h * .02);
  g.fillStyle = grad(g, 0, h * .97, 0, h, 'rgba(180,220,250,0)', 'rgba(180,220,250,.55)'); g.fillRect(0, h * .97, w, h * .03);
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
    this.r = new T.WebGLRenderer({ canvas: el, antialias: true, stencil: true, powerPreference: 'high-performance', alpha: false });
    this.cap = light ? 1.5 : 2; this.scene = new T.Scene(); this.scene.background = c('#6b3f3a');
    this.cam = new T.PerspectiveCamera(30, 1, 1, 40); this.cx = -.62; this.dy = 0; this.panel = 0;
    const s = this.scene, tex = 2048;
    s.add(new T.HemisphereLight('#ffe0bd', '#5d6690', 1.75)); const sun = new T.DirectionalLight('#ffd3a0', 2.9); sun.position.set(4, 6, 5); s.add(sun);
    const add = (geo, m, x, y, z) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); s.add(o); return o; };
    const wl = add(new T.PlaneGeometry(18, 9), new T.MeshBasicMaterial({ map: canvas(tex, tex / 2, wall), depthWrite: false }), -1, 4.2, WALL); wl.renderOrder = -3;
    for (const [y, h, col] of [[.86, .05, '#d9a86c'], [.838, .016, '#7d4b2c']]) add(new T.PlaneGeometry(18, h), new T.MeshBasicMaterial({ color: col }), -1, y, WALL + .12); // 手すり
    const fl = add(new T.PlaneGeometry(18, 9), new T.MeshBasicMaterial({ map: canvas(1024, 512, floor) }), -1, -.3, 1); fl.rotation.x = -Math.PI / 2;
    // マット。上の面は、沈む時だけ形を変える
    this.matG = new T.PlaneGeometry(14, MAT_Z * 2, 92, 8); this.matG.rotateX(-Math.PI / 2);
    add(this.matG, new T.MeshLambertMaterial({ map: canvas(2048, 256, mat), color: '#e3e6ea' }), -1.6, 0, 0);
    this.matY = this.matG.attributes.position; this.sunk = 0;
    add(new T.PlaneGeometry(14, .3), new T.MeshBasicMaterial({ map: canvas(16, 64, (g, w, h) => { g.fillStyle = grad(g, 0, 0, 0, h, '#2b6da3', '#1a4d7a', '#123756'); g.fillRect(0, 0, w, h); }) }), -1.6, -.15, MAT_Z);
    const flat = (color, opacity = 1, over = false) => new T.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: !over, depthWrite: false, side: T.DoubleSide });
    this.sh = add(new T.CircleGeometry(1, 20), flat('#0c2440', .2), 0, .006, 0); this.sh.rotation.x = -Math.PI / 2;
    this.sh2 = add(new T.CircleGeometry(1, 20), flat('#0c2440', .2), 0, .005, -.62); this.sh2.rotation.x = -Math.PI / 2;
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
    // バク宙：頂点の高さの線と、回転の輪
    this.topBar = add(new T.PlaneGeometry(1.5, .03), flat('#ffd35c', .75, true), 0, 0, .24); this.topBar.renderOrder = 4;
    this.ring = new Ribbon(49, flat('#fff6e0', .4, true)); this.zoneArc = new Ribbon(24, flat('#ffd35c', 1, true)); s.add(this.ring.mesh, this.zoneArc.mesh); this.zoneArc.mesh.renderOrder = 6;
    this.needle = add(new T.CircleGeometry(.075, 24), flat('#ff5a36', 1, true), 0, 0, .34); this.needle.renderOrder = 7;
    // 体
    const lam = bodyMat(false), ref = bodyMat(true);
    this.me = new Mesher(light ? 9 : 14); this.co = new Mesher(light ? 8 : 12);
    const m1 = new T.Mesh(this.me.geo, lam), m2 = new T.Mesh(this.co.geo, lam); m1.frustumCulled = m2.frustumCulled = false; s.add(m1, m2);
    // 鏡に映る姿と、体の形どおりの影。どちらも同じ形をもう一度描くだけなので軽い
    const dark = new T.MeshBasicMaterial({ color: '#0a1d36', transparent: true, opacity: .3, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, stencilWrite: true, stencilRef: 1, stencilFunc: T.NotEqualStencilFunc, stencilZPass: T.ReplaceStencilOp });
    this.casts = []; this.mirror = [];
    for (const e of [this.me, this.co]) {
      const q = new T.Mesh(e.geo, ref); q.frustumCulled = false; q.position.z = WALL * 2; q.scale.z = -1; q.renderOrder = -2; s.add(q); this.mirror.push(q);
      const h = new T.Mesh(e.geo, dark); h.frustumCulled = false; h.matrixAutoUpdate = false; h.matrix.set(1, -.3, 0, 0, 0, 0, 0, .008, 0, -.12, 1, 0, 0, 0, 0, 1); h.renderOrder = 1; s.add(h); this.casts.push(h);
    }
    this.glow = new Ribbon(24, flat('#fff1b8', .55, true)); s.add(this.glow.mesh); this.glow.mesh.renderOrder = 4;
    this.coX = -1.05; this.v = new T.Vector3(); this.slow = 0; this.frames = 0;
    this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight, a = w / h; this.w = w; this.h = h;
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, this.cap)); this.r.setSize(w, h, false);
    this.vh = clamp(2.55 / a, this.tall ? 3.9 : 3.4, 6.2); this.ground = a < .8 ? .3 : .29;
    this.cam.aspect = a; this.cam.fov = 2 * Math.atan(this.vh / 2 / DIST) / D; this.cam.updateProjectionMatrix();
  }
  // 遅い端末では、細かさを自動で下げる
  pace(dt) {
    if (dt > .1) return; this.slow = lerp(this.slow, dt, .04);
    if (++this.frames > 90 && this.slow > 1 / 42 && this.cap > .8) { this.cap = Math.max(.8, Math.min(this.cap, devicePixelRatio) - .35); this.frames = 0; for (const m of this.mirror) m.visible = false; this.resize(); }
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
    const tk = g.skill === 'tuck'; if (this.tall !== tk) { this.tall = tk; this.resize(); ui.snap = true; }
    const j = g.j, st = g.st, moved = ['push', 'land'].includes(st) || (st === 'done' && !g.lastFall);
    this.wantX = tk && !ui.title && st !== 'done' ? -.34 : tk && st === 'done' && !g.lastFall ? -.65 : moved ? g.lx - .7 : st === 'support' ? lerp(-.62, g.lx - .25, clamp(g.qh * 1.3)) : st === 'done' ? -.45 : -.62; if (ui.title) this.wantX = -.42; if (st === 'done' && this.w / this.h >= .8) this.wantX += .9;
    this.panel = st === 'done' ? clamp(ui.sheet - this.ground + .05, 0, .34) : 0;
    this.place(ui.snap, dt);

    // 沈むマット
    if (g.sink > .001 || this.sunk > .001) {
      const p = this.matY; for (let i = 0; i < p.count; i++) { const dx = p.getX(i) - 1.6 - g.sinkX, dz = p.getZ(i); p.setY(i, -g.sink * Math.exp(-(dx * dx) / .16 - (dz * dz) / .14)); }
      p.needsUpdate = true; this.sunk = g.sink;
    }
    const cg = com(j), high = clamp(cg[1] / 1.4);
    this.sh.position.set(cg[0], .006 - g.sink * .5, 0); this.sh.scale.set(.42 + .25 * high, .22 + .08 * high, 1); this.sh.visible = this.casts[0].visible = g.sink < .02;

    // 目盛り
    const showG = !ui.title && ['ready', 'hold'].includes(st), fx = x => this.cx + (x - this.cx) * (DIST - MAT_Z) / DIST;
    for (const m of [this.zone, this.rail, this.heel, this.dot, this.dot2, this.plumb, this.core]) m.visible = showG;
    if (showG) {
      const R = tk ? CFG.tuck : CFG.release, a = fx(-.06 - R.from), b = fx(-.06 - R.to), lo = fx(-.62), hi = fx(tk ? .26 : .2), x = fx(Math.max(-.62, cg[0])), inz = st === 'hold' && g.inZone();
      this.zone.position.x = (a + b) / 2; this.zone.scale.x = a - b; this.rail.position.x = (lo + hi) / 2; this.rail.scale.x = hi - lo; this.heel.position.x = fx(-.06);
      this.dot.position.x = this.dot2.position.x = x; const k = inz ? 1.25 : 1; this.dot.scale.setScalar(k); this.dot2.scale.setScalar(k * (inz ? 1.15 : 1));
      this.core.position.set(cg[0], cg[1], .26); this.plumb.position.set(cg[0], cg[1] / 2, .25); this.plumb.scale.y = cg[1];
    }
    // バク宙の目印
    const fl = !ui.title && st === 'flip' ? g.fl : null, bar = !ui.title && tk && !!(st === 'takeoff' || (fl && !g.pressed));
    this.topBar.visible = bar; if (fl) this.topBar.position.set(cg[0], g.top, .24); else if (bar) this.topBar.position.set(cg[0], 1.55, .24);
    if (fl && !g.pressed) { const near = fl.t > CFG.tuck.waitFrom - .01; this.topBar.scale.y = near ? 2.2 : 1; this.core.visible = true; this.core.position.set(cg[0], cg[1], .3); this.core.scale.setScalar(near ? 1.9 : 1.4); } else this.core.scale.setScalar(1);
    const rg = fl && g.pressed; this.ring.mesh.visible = this.needle.visible = !!rg; this.zoneArc.mesh.visible = !!(rg && g.zone && !g.opened);
    if (rg) {
      const at = p => { const a = (p + 90) * D; return [cg[0] + Math.cos(a) * .74, cg[1] + Math.sin(a) * .74]; };
      this.ring.set(Array.from({ length: 49 }, (_, i) => at(i * 7.5)), .016, .32);
      if (g.zone) this.zoneArc.set(Array.from({ length: 24 }, (_, i) => at(lerp(g.zone[0], g.zone[1], i / 23))), .05, .33);
      const [x, y] = at(fl.P); this.needle.position.set(x, y, .34); this.needle.scale.setScalar(g.openNow() ? 1.35 : 1);
    }
    // なぞる道
    const tr = !tk && !ui.title && (st === 'takeoff' || st === 'air');
    this.guide.mesh.visible = tr; this.spot.visible = tr || (!tk && st === 'support');
    this.start.visible = tr && !g.stroke.length; this.run.visible = tr && !g.stroke.length;
    if (tr) { const b = 1 + .22 * Math.sin(ui.t * 9); this.start.scale.setScalar(b); const [x, y] = guidePoint((ui.t * .9) % 1); this.run.position.set(x, y, .3); }
    this.spot.position.x = st === 'support' ? g.lx : SPOT;
    const on = g.stroke.length > 1 && !ui.title; this.line.mesh.visible = on; if (on) { this.line.set(g.stroke, .034, .31); this.line.mesh.material.opacity += ((tr ? 1 : .3) - this.line.mesh.material.opacity) * Math.min(1, dt * 7 + (dt ? 0 : 1)); } // 着いた後は薄くして、手を見せる

    this.person(j, g); this.coach(g, dt);
    // 体の線
    const w = [j.wr, j.el, j.sh, ...j.sp.slice(1, 4).reverse(), j.sp[0], j.kn, j.an], P = [];
    for (let i = 0; i < w.length - 1; i++) { P.push(w[i], [(w[i][0] + w[i + 1][0]) / 2, (w[i][1] + w[i + 1][1]) / 2]); } P.push(w[w.length - 1]);
    this.glow.set(P, .011, .27); this.glow.mesh.visible = !ui.title;
    this.r.render(this.scene, this.cam);
  }

  // 頭。up が頭のてっぺん、f が顔の向き。side=true は横を向いた人（主人公）
  head(m, h, up, f, side, skin, hair, lip) {
    const at = (u, v, w = 0) => side ? [h[0] + up[0] * u + f[0] * v, h[1] + up[1] * u + f[1] * v, w] : [h[0] + w, h[1] + u, h[2] + v];
    const shell = (R, col) => { const P = R.map(k => at(k[0], k[1])), A = R.map(k => k[2]), B = R.map(k => k[3]); m.tube(P, side ? A : B, side ? B : A, R.map(() => col)); };
    // [高さ, 前へのずれ, 前後の半径, 左右の半径]
    shell([[-.128, .05, 0, 0], [-.126, .05, .02, .02], [-.112, .042, .043, .036], [-.085, .024, .066, .053], [-.05, .012, .08, .064], [-.01, .004, .09, .071], [.035, 0, .095, .074], [.075, -.006, .086, .068], [.105, -.01, .06, .05], [.12, -.01, 0, 0]], skin);
    shell([[-.082, -.05, 0, 0], [-.078, -.05, .036, .046], [-.045, -.036, .062, .066], [0, -.024, .078, .079], [.03, -.017, .088, .083], [.052, -.006, .1, .083], [.085, -.004, .094, .077], [.115, -.006, .067, .057], [.133, -.008, .03, .028], [.137, -.008, 0, 0]], hair);
    const U = side ? up : [0, 1, 0], F = side ? [f[0], f[1], 0] : [0, 0, 1], ball = (p, u, a, b, l, c, n) => m.ball(p, u, side ? a : b, side ? b : a, l, c, Math.min(n, 4), 5);
    ball(at(-.016, .087), U, .015, .0105, .03, skin, 6); ball(at(-.032, .094), U, .014, .0145, .0125, skin, 6); // 鼻
    ball(at(-.069, .079), U, .009, .021, .0085, lip, 5); // 口
    for (const e of [-1, 1]) {
      ball(at(.008, .071, .032 * e), U, .012, .016, .0095, C.white, 5); ball(at(.008, .0785, .033 * e), U, .0065, .0075, .0085, C.eye, 5);
      ball(at(.029, .082, .034 * e), U, .008, .02, .0045, hair, 5); // まゆ
      ball(at(-.012, -.006, .074 * e), U, .018, .009, .03, skin, 6); // 耳
    }
  }
  // 手。w が手首、d が指先の向き、n が手のひらの向き、t が親指の側
  hand(m, w, d, n, t, skin) {
    const p = (a, b, c = 0) => [0, 1, 2].map(i => w[i] + d[i] * a + t[i] * b + n[i] * c), sk = k => Array(k).fill(skin);
    const wide = Math.abs(t[2]) > .7, tb = (P, thin, wd) => wide ? m.tube(P, thin, wd, sk(P.length), 7) : m.tube(P, wd, thin, sk(P.length), 7);
    tb([p(-.02, 0), p(-.015, 0), p(.02, 0), p(.055, 0), p(.082, 0), p(.088, 0)], [0, .021, .019, .016, .013, 0], [0, .024, .036, .041, .036, 0]);
    for (let i = 0; i < 4; i++) { const b = .027 - i * .018, l = [.062, .07, .066, .052][i]; m.tube([p(.074, b), p(.078, b), p(.078 + l * .5, b * 1.12, .004), p(.078 + l * .9, b * 1.2, .01), p(.08 + l, b * 1.2, .011)], [0, .0092, .0085, .0068, 0], [0, .0092, .0085, .0068, 0], sk(5), m.small); }
    m.tube([p(.012, .024), p(.018, .03), p(.042, .05, .006), p(.066, .06, .01), p(.072, .062, .01)], [0, .0125, .011, .008, 0], [0, .0125, .011, .008, 0], sk(5), m.small);
  }

  person(j, g) {
    const m = this.me, z3 = (p, z) => [p[0], p[1], z], mp = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; m.begin();
    // 胴。胸板、腰のくびれ、背中の厚みを輪の太さで作る
    const s = j.sp, a0 = mp(s[0], s[1], -.5), key = [a0, s[0], s[1], s[2], s[3], s[4], j.neck, mp(j.neck, j.head, .55)];
    const ra = [.06, .108, .093, .092, .11, .07, .047, .044], rb = [.1, .148, .132, .142, .166, .118, .049, .048];
    const P = [z3(a0, 0)], A = [0], B = [0], Q = [C.pants], step = .25; // すそ(1.25)と襟(5.75)に合う刻み
    const cr = (i, u) => { const p = key[Math.max(0, i - 1)], q = key[i], r = key[i + 1], t = key[Math.min(key.length - 1, i + 2)]; return [0, 1].map(c => .5 * (2 * q[c] + (r[c] - p[c]) * u + (2 * p[c] - 5 * q[c] + 4 * r[c] - t[c]) * u * u + (3 * q[c] - p[c] - 3 * r[c] + t[c]) * u ** 3)); };
    for (let i = 0; i < key.length - 1; i++) for (let u = 0; u < 1; u += step) {
      const e = u * u * (3 - 2 * u), k = i + u, hem = k >= 1.25 && k < 2 ? .009 * (1 - (k - 1.25) / .75) : 0, q = z3(cr(i, u), 0), a = lerp(ra[i], ra[i + 1], e), b = lerp(rb[i], rb[i + 1], e);
      if (k === 1.25 || k === 5.75) { const d = k === 1.25; P.push(q); A.push(a); B.push(b); Q.push(d ? C.pantsD : C.cuff); P.push([...q]); A.push(a + (d ? .011 : -.004)); B.push(b + (d ? .011 : -.004)); Q.push(d ? C.cuff : C.skin); continue; } // すそと襟の段
      P.push(q); A.push(a + hem); B.push(b + hem); Q.push(k < 1.25 ? C.pants : k < 5.75 ? C.top : C.skin);
    }
    // 同じ場所に重なる輪は、わずかにずらして面の向きを保つ
    for (let i = 1; i < P.length; i++) if (Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) < 1e-4 && P[i + 1]) P[i] = [lerp(P[i][0], P[i + 1][0], .12), lerp(P[i][1], P[i + 1][1], .12), 0];
    m.tube(P, A, B, Q);
    const ha = (j.headA + 90) * D, up = [Math.cos(ha), Math.sin(ha), 0], f = [Math.sin(ha), -Math.cos(ha)];
    this.head(m, j.head, up, f, true, C.skin, C.hair, C.lip);
    for (const e of [-1, 1]) {
      // 脚：太もも、膝、ふくらはぎ（後ろへ少しふくらむ）、足首
      const sd = Math.atan2(j.an[1] - j.kn[1], j.an[0] - j.kn[0]), bk = [Math.sin(sd), -Math.cos(sd)], cf = mp(j.kn, j.an, .32), pt = mp(j.kn, j.an, .86);
      let [p, r] = limb([z3(j.sp[0], .072 * e), z3(mp(j.sp[0], j.kn, .45), .083 * e), z3(j.kn, .083 * e), [cf[0] + bk[0] * .012, cf[1] + bk[1] * .012, .082 * e], z3(pt, .08 * e)], [.09, .082, .059, .06, .047]);
      m.tube(p, r, r, r.map((_, i) => i > r.length - 3 ? C.pantsD : C.pants));
      m.tube([z3(mp(j.kn, j.an, .8), .08 * e), z3(mp(j.kn, j.an, .82), .08 * e), z3(j.an, .08 * e), z3(mp(j.kn, j.an, 1.06), .08 * e)], [0, .033, .031, 0], [0, .03, .029, 0], Array(4).fill(C.skin));
      const fd = j.fd * D, co = Math.cos(fd), si = Math.sin(fd), ft = (x, y, z = 0) => [j.an[0] + co * x - si * y, j.an[1] + si * x + co * y, (.08 + z) * e];
      m.tube([ft(-.068, -.042), ft(-.063, -.042), ft(-.04, -.03), ft(0, -.016), ft(.05, -.034), ft(.1, -.05), ft(.135, -.058), ft(.142, -.059)], [0, .026, .042, .05, .036, .023, .016, 0], [0, .024, .034, .035, .038, .044, .042, 0], Array(8).fill(C.skin));
      for (let i = 0; i < 5; i++) { const z = -.03 + i * .0155, l = [.17, .168, .162, .155, .147][i], w = i ? .009 : .0135; m.tube([ft(.122, -.06, z), ft(.127, -.06, z), ft(l - .008, -.062, z), ft(l, -.063, z)], [0, w, w * .9, 0], [0, w, w * .9, 0], Array(4).fill(C.skin), m.small); }
      // 腕：肩、二の腕、肘、前腕、袖口
      const sh = mp(j.sh, j.sp[4], .1); m.ball(z3(sh, .138 * e), [Math.cos(j.arm * D), Math.sin(j.arm * D), 0], .0575, .056, .085, C.top, 8);
      const wr = mp(j.el, j.wr, .9);
      [p, r] = limb([z3(j.sh, .152 * e), z3(mp(j.sh, j.el, .5), .176 * e), z3(j.el, .186 * e), z3(mp(j.el, j.wr, .35), .185 * e), z3(wr, .18 * e)], [.058, .05, .039, .041, .032]);
      m.tube(p, r, r, r.map((_, i) => i > r.length - 3 ? C.cuff : C.top));
      const ab = lerp(j.arm, 360, g.flat) * D, d = [Math.cos(ab), Math.sin(ab), 0], n = [Math.sin(ab) * (g.flat > .5 ? -1 : 1), -Math.cos(ab) * (g.flat > .5 ? -1 : 1), 0], fl = g.flat;
      const w = [j.wr[0], j.wr[1] - .024 * fl, .18 * e];
      m.tube([z3(mp(j.el, j.wr, .84), .18 * e), z3(mp(j.el, j.wr, .86), .18 * e), w, [w[0] + d[0] * .01, w[1] + d[1] * .01, w[2]]], [0, .025, .022, 0], [0, .027, .024, 0], Array(4).fill(C.skin));
      this.hand(m, w, d, [n[0] * (1 - fl), n[1] * (1 - fl) - fl * .2, 0], [0, 0, -e], C.skin);
    }
    m.end();
  }

  // 先生。奥に立ち、支えが要る時に手を伸ばす
  coach(g, dt) {
    const m = this.co, k = g.assist, near = clamp(g.hip[0] - .02, -2.5, g.skill === 'tuck' ? -.4 : -.7), want = g.assistOn ? near : g.st === 'ready' ? -1.25 : clamp(g.hip[0] - .6, -3, -1.15);
    this.coX = lerp(this.coX, want, 1 - Math.exp(-dt * (g.assistOn ? 9 : 2.5))); if (dt === 0) this.coX = want;
    const br = Math.sin(g.t * 1.7) * .004, x = this.coX, z = -.62, b = k * .16, dip = k * clamp(.95 - g.hip[1], 0, .55) * .75; m.begin();
    const hip = [x, .94 - dip, z - b * .6], ch = [x, 1.4 - dip * 1.05 - b * .3 + br, z + b], hd = [x + clamp((g.hip[0] - x) * .15, -.03, .03), ch[1] + .275, ch[2] + .02 + b * .3], md = t => [x, lerp(hip[1], ch[1], t), lerp(hip[2], ch[2], t)];
    m.tube([md(-.3), md(-.28), md(-.2), md(-.12), md(-.1), md(.36), md(.68), ch, [x, ch[1] + .07, ch[2] - .004], [x, ch[1] + .105, ch[2] - .004], [x, ch[1] + .11, ch[2]], [x, ch[1] + .19, ch[2] + .012]],
      [0, .12, .16, .172, .182, .15, .178, .185, .13, .07, .054, .05], [0, .09, .112, .118, .128, .105, .122, .118, .085, .062, .054, .05], [C.coachPants, C.coachPants, C.coachPants, C.coachPants, C.coachTop, C.coachTop, C.coachTop, C.coachTop, C.coachTop, C.coachD, C.coachSkin, C.coachSkin]);
    this.head(m, hd, [0, 1, 0], null, false, C.coachSkin, C.coachHair, C.coachLip);
    for (const e of [-1, 1]) {
      const an = [x + .15 * e, .1, z + .02], bend = Math.sqrt(Math.max(0, .195 - (hip[1] - .1) ** 2 / 4)) * .55, kn = [x + .135 * e, (hip[1] + .1) / 2, z + .03 + bend], mm = (a, b, t) => [0, 1, 2].map(i => lerp(a[i], b[i], t)), cf = mm(kn, an, .32); cf[2] -= .014;
      let [p, r] = limb([[x + .085 * e, hip[1], hip[2]], mm([x + .085 * e, hip[1], hip[2]], kn, .45), kn, cf, an], [.1, .09, .066, .066, .054]); m.tube(p, r, r, r.map(() => C.coachPants));
      m.tube([[an[0], .05, an[2] - .075], [an[0], .05, an[2] - .07], [an[0], .058, an[2] - .02], [an[0], .048, an[2] + .07], [an[0] + .008 * e, .036, an[2] + .15], [an[0] + .008 * e, .034, an[2] + .175]], [0, .034, .045, .046, .04, 0], [0, .042, .056, .044, .03, 0], Array(6).fill(C.shoe));
      const sh = [x + .18 * e, ch[1] + .035, ch[2]], idle = [x + .245 * e, hip[1] - .07, z + .07], hold = [g.hip[0] + .1 * e, g.hip[1] - .1, -.12], wr = mm(idle, hold, k);
      const d = Math.hypot(wr[0] - sh[0], wr[1] - sh[1], wr[2] - sh[2]), q = Math.sqrt(Math.max(0, .29 ** 2 - (d / 2) ** 2)), el = [(sh[0] + wr[0]) / 2 + q * .6 * e, (sh[1] + wr[1]) / 2 - q * .5 * k, (sh[2] + wr[2]) / 2 - q * .5 * (1 - k)];
      m.ball([sh[0] - .022 * e, sh[1] - .004, sh[2]], [e * .55, -.83, 0], .062, .064, .09, C.coachTop, 8);
      [p, r] = limb([sh, mm(sh, el, .5), el, mm(el, wr, .35), wr], [.066, .058, .046, .047, .036]); m.tube(p, r, r, r.map((_, i) => i > r.length - 3 ? C.coachD : C.coachTop));
      const dn = [0, lerp(-1, .15, k), lerp(.05, 1, k)], l = Math.hypot(...dn), dd = dn.map(v => v / l), tk = k > .5; this.hand(m, wr, dd, tk ? [0, 1, 0] : [-e, 0, 0], tk ? [-e, 0, 0] : [0, 0, 1], C.coachSkin);
    }
    m.end(); this.sh2.position.set(x, .005, z); this.sh2.scale.set(.34, .16, 1);
  }
}
