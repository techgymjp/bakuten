import * as T from '../vendor/three.min.js';
import { Mesher, limb } from './mesher.js?v=5';
import { CFG } from './config.js?v=5';
import { com, clamp, lerp } from './body.js?v=5';
import { guidePoint, SPOT } from './game.js?v=5';

const D = Math.PI / 180, MAT_Z = 0.8, DIST = 8.5;
const c = h => new T.Color(h);
const C = { skin: c('#e3a67f'), hair: c('#35231e'), top: c('#274f94'), pants: c('#d63a26'), eye: c('#22181a'), coachTop: c('#eef0ee'), coachPants: c('#33415a'), coachSkin: c('#c98d68'), coachHair: c('#4a4644'), shoe: c('#f0e6d4'), sole: c('#8b3a2c'), white: c('#f7efe6'), lip: c('#b5604f'), coachLip: c('#8f5444'), nail: c('#efc0a2'), cuff: c('#f4f1ea'), pantsD: c('#a92a1b'), coachD: c('#c9d2d8') };
// 質感の種類：0 布、1 肌、2 髪、3 そのほか
for (const k in C) C[k].kind = 3; for (const k of ['skin', 'coachSkin', 'lip', 'coachLip', 'nail']) C[k].kind = 1; for (const k of ['hair', 'coachHair']) C[k].kind = 2; for (const k of ['top', 'pants', 'coachTop', 'coachPants', 'pantsD', 'coachD', 'cuff']) C[k].kind = 0;
const WALL = -3.5; // 鏡のある壁の奥行き

// 肌は血の色が透け、髪はつやが流れ、布はしわが寄る。tint があれば鏡の色を重ねる
function bodyMat(tint) {
  const m = new T.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = s => {
    s.vertexShader = 'attribute vec4 aux; varying vec4 vAux;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAux = aux;');
    s.fragmentShader = 'varying vec4 vAux;\n' + s.fragmentShader;
    if (!tint) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      float cloth = 1. - smoothstep(.2, .6, vAux.w), hairy = smoothstep(1.5, 1.8, vAux.w) * (1. - smoothstep(2.2, 2.5, vAux.w)), skin = smoothstep(.6, .9, vAux.w) * (1. - smoothstep(1.1, 1.4, vAux.w));
      {
        float a = vAux.x * 34.;
        float h = cloth * .0032 * (sin(a + 2.3 * vAux.y + 1.7 * sin(vAux.z * 2.4 + a * .31)) + 1.3 * sin(a * .47 - 3. * vAux.z + 1.6 * vAux.y)) + hairy * .0005 * sin(atan(vAux.z, vAux.y) * 26. + sin(a * .8) * 1.5);
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1);
        normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
      }`);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', tint ? `outgoingLight = mix(outgoingLight, vec3(.86, .8, .7), .5);
    #include <opaque_fragment>` : `vec3 V = normalize(vViewPosition), S = directionalLights[0].direction, H = normalize(V + S);
      float nl = dot(normal, S), nh = max(dot(normal, H), 0.), fr = pow(1. - clamp(dot(normal, V), 0., 1.), 3.);
      outgoingLight += skin * diffuseColor.rgb * vec3(.34, .09, .04) * smoothstep(-.35, .1, nl) * (1. - smoothstep(.1, .55, nl)); // 明暗の境目に出る赤み
      outgoingLight += skin * vec3(1., .93, .85) * (.1 * pow(nh, 22.) + .1 * fr);
      outgoingLight += hairy * vec3(1., .85, .7) * .3 * pow(nh, 30.);
      outgoingLight += cloth * (diffuseColor.rgb * .5 + .1) * fr * (.6 + .4 * normal.y);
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
  g.fillStyle = grad(g, 0, 0, 0, h, '#e8cda6', '#f1dcba', '#f6e6c9'); g.fillRect(0, 0, w, h);
  for (let x = 0, i = 0; x < w; x += m * .3, i++) { g.fillStyle = `rgba(${i % 3 ? '150,95,50' : '255,250,235'},${.05 + .06 * Math.abs(Math.sin(i * 3.7))})`; g.fillRect(x, 0, m * .3, Y(2.75)); g.fillStyle = 'rgba(140,92,55,.28)'; g.fillRect(x, 0, 2, Y(2.75)); }
  // 高い窓
  for (let i = 0; i < 7; i++) {
    const x = (.35 + i * 2.55) * m, ww = 2 * m, y0 = Y(5.75), hh = 2.8 * m;
    g.fillStyle = 'rgba(120,75,40,.22)'; g.fillRect(x - .1 * m, y0 - .06 * m, ww + .26 * m, hh + .26 * m);
    g.fillStyle = '#a9774c'; g.fillRect(x - .1 * m, y0 - .1 * m, ww + .2 * m, hh + .2 * m);
    g.fillStyle = grad(g, 0, y0, 0, y0 + hh, '#8cc4ea', '#bfdcea', '#ffe3b0', '#ffc98c'); g.fillRect(x, y0, ww, hh);
    g.save(); g.beginPath(); g.rect(x, y0, ww, hh); g.clip();
    for (let k = 0; k < 5; k++) { g.fillStyle = `rgba(255,${236 + k * 3},225,.4)`; g.beginPath(); g.ellipse(x + ww * ((i * .37 + k * .29) % 1), y0 + hh * (.2 + .11 * k), ww * (.3 + .1 * (k % 3)), hh * .025, -.05, 0, 7); g.fill(); }
    for (const [d, col] of [[.62, 'rgba(190,160,175,.55)'], [.36, 'rgba(112,140,128,.7)']]) { g.fillStyle = col; g.beginPath(); g.moveTo(x, y0 + hh); for (let k = 0; k <= 24; k++) g.lineTo(x + ww * k / 24, y0 + hh - m * (d + .13 * Math.sin(i * 2.1 + k * .5 + d * 9) + .035 * Math.sin(k * 2.3 + i))); g.lineTo(x + ww, y0 + hh); g.fill(); }
    g.restore();
    g.fillStyle = '#a9774c'; for (const k of [1 / 3, 2 / 3]) g.fillRect(x + ww * k - .025 * m, y0, .05 * m, hh); g.fillRect(x, y0 + hh * .5, ww, .05 * m);
    g.fillStyle = 'rgba(255,245,225,.8)'; g.fillRect(x - .1 * m, y0 + hh + .06 * m, ww + .2 * m, .025 * m);
  }
  // 鏡。向かいの壁と窓の明かり、床が映る
  const my = Y(2.6), mh = 2.15 * m; g.fillStyle = '#bd8f61'; g.fillRect(0, Y(2.72), w, 2.4 * m);
  g.fillStyle = grad(g, 0, my, 0, my + mh, '#e3dccf', '#d9cfbe', '#cdbfa8'); g.fillRect(0, my, w, mh);
  for (let i = 0; i < 9; i++) { const x = (i * 2.1 + .5) * m; g.fillStyle = grad(g, 0, my, 0, my + mh * .3, '#eaf4fa', '#fbe7c4'); g.fillRect(x, my, 1.3 * m, mh * .27); g.fillStyle = 'rgba(165,115,75,.7)'; g.fillRect(x + .63 * m, my, .05 * m, mh * .27); }
  g.fillStyle = grad(g, 0, my + mh * .74, 0, my + mh, '#d7a771', '#dfb480'); g.fillRect(0, my + mh * .74, w, mh * .26);
  g.fillStyle = 'rgba(62,130,186,.75)'; g.fillRect(0, my + mh * .86, w, mh * .14);
  for (let i = 0; i < 9; i++) {
    const x = i * 2 * m, ww = 2 * m; g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.moveTo(x + ww * .25, my); g.lineTo(x + ww * .55, my); g.lineTo(x + ww * .25, my + mh); g.lineTo(x, my + mh); g.lineTo(x, my + mh * .85); g.fill();
    g.fillStyle = '#bd8f61'; g.fillRect(x - .018 * m, my, .036 * m, mh); g.fillStyle = 'rgba(255,235,205,.5)'; g.fillRect(x + .018 * m, my, .01 * m, mh);
  }
  g.fillStyle = '#b07f4e'; g.fillRect(0, Y(.35), w, .35 * m); g.fillStyle = 'rgba(255,240,215,.5)'; g.fillRect(0, Y(.35), w, .02 * m);
}
function floor(g, w, h) {
  g.fillStyle = grad(g, 0, 0, 0, h, '#e6b67c', '#d9a266'); g.fillRect(0, 0, w, h);
  const n = 20, ph = h / n;
  for (let r = 0; r < n; r++) for (let x = -((r * 137) % 200) / 200 * w / 5; x < w; x += w / 5) { g.fillStyle = `rgba(${(r * 7 + x | 0) % 2 ? '255,226,175' : '140,80,35'},${.05 + .09 * Math.random()})`; g.fillRect(x, r * ph, w / 5, ph); g.fillStyle = 'rgba(130,75,35,.3)'; g.fillRect(x, r * ph, 1.5, ph); g.fillRect(x, r * ph, w / 5, 1.2); }
  grain(g, 0, 0, w, h, 900, true); grain(g, 0, 0, w, h, 400, false);
  g.fillStyle = 'rgba(255,240,205,.4)';
  for (let i = -1; i < 7; i++) { const x = i * w / 6.2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w * .1, 0); g.lineTo(x + w * .2, h); g.lineTo(x + w * .06, h); g.fill(); }
  g.fillStyle = grad(g, 0, h * .3, 0, h, 'rgba(110,60,25,0)', 'rgba(110,60,25,.16)'); g.fillRect(0, 0, w, h);
}
function mat(g, w, h) {
  g.fillStyle = grad(g, 0, 0, 0, h, '#3d8fd0', '#479bdb', '#3a8aca'); g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(255,255,255,.035)' : 'rgba(0,15,40,.05)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  g.fillStyle = 'rgba(255,240,205,.16)'; for (let i = 0; i < 6; i++) { const x = w * (.03 + i * .17); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w * .06, 0); g.lineTo(x + w * .1, h); g.lineTo(x + w * .035, h); g.fill(); }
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
    this.cap = light ? 1.5 : 2; this.scene = new T.Scene(); this.scene.background = c('#ecd5b0');
    this.cam = new T.PerspectiveCamera(30, 1, 1, 40); this.cx = -.62; this.dy = 0; this.panel = 0;
    const s = this.scene, tex = 2048;
    s.add(new T.HemisphereLight('#fff3e2', '#b3a79c', 2.15)); const sun = new T.DirectionalLight('#ffe6c4', 2.5); sun.position.set(2.2, 7, 4.2); s.add(sun, sun.target);
    // 本物の影。体が自分にも、マットや先生にも影を落とす
    this.sun = sun; sun.castShadow = true; this.r.shadowMap.enabled = true; this.r.shadowMap.type = light ? 1 : 2;
    sun.shadow.mapSize.set(light ? 1024 : 2048, light ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -2.1, right: 2.1, top: 2.3, bottom: -1.7, near: 1, far: 14 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .018; sun.shadow.radius = 3;
    const env = this.env = new T.Object3D(); s.add(env);
    const add = (geo, m, x, y, z) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); env.add(o); return o; };
    const wl = add(new T.PlaneGeometry(18, 9), new T.MeshBasicMaterial({ map: canvas(tex, tex / 2, wall), depthWrite: false }), -1, 4.2, WALL); wl.renderOrder = -3;
    for (const [y, h, col] of [[.86, .05, '#d99f5e'], [.838, .016, '#a8703f']]) add(new T.PlaneGeometry(18, h), new T.MeshBasicMaterial({ color: col }), -1, y, WALL + .12); // 手すり
    const fl = add(new T.PlaneGeometry(18, 9), new T.MeshBasicMaterial({ map: canvas(1024, 512, floor) }), -1, -.3, 1); fl.rotation.x = -Math.PI / 2;
    // マット。上の面は、沈む時だけ形を変える
    this.matG = new T.PlaneGeometry(14, MAT_Z * 2, 92, 8); this.matG.rotateX(-Math.PI / 2);
    const base = add(this.matG, new T.MeshLambertMaterial({ map: canvas(2048, 256, mat) }), -1.6, 0, 0); base.receiveShadow = true; this.sunk = 0;
    // 坂のマットと厚いマット。上の面だけ細かく分けて、沈むようにする
    const block = (x0, x1, z0, z1, top, h, col, side) => {
      const g = new T.PlaneGeometry(x1 - x0, z1 - z0, 48, 8); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, top(p.getX(i))); g.computeVertexNormals();
      const o = new T.Object3D(), t = new T.Mesh(g, new T.MeshLambertMaterial({ map: canvas(512, 128, (q, w, hh) => { q.fillStyle = col; q.fillRect(0, 0, w, hh); for (let i = 0; i < 1500; i++) { q.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(30,20,0,.04)'; q.fillRect(Math.random() * w, Math.random() * hh, 2, 2); } q.fillStyle = 'rgba(60,40,10,.22)'; for (let i = 1; i < 4; i++) q.fillRect(w * i / 4, 0, 2, hh); q.fillStyle = 'rgba(255,255,255,.35)'; q.fillRect(0, hh - 5, w, 5); }) })); t.receiveShadow = true;
      const b = new T.BufferGeometry(), v = [], ix = [], n = 24; // 手前と両はしの面
      for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n); v.push(x, -h, z1, x, top(x), z1); if (i < n) ix.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
      for (const x of [x0, x1]) { const k = v.length / 3; v.push(x, -h, z0, x, top(x), z0, x, -h, z1, x, top(x), z1); ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
      b.setAttribute('position', new T.BufferAttribute(new Float32Array(v), 3)); b.setIndex(ix); o.add(t, new T.Mesh(b, new T.MeshBasicMaterial({ color: side, side: T.DoubleSide }))); o.visible = false; s.add(o); return { o, p, x: 0, y: Float32Array.from({ length: p.count }, (_, i) => p.getY(i)) };
    };
    const [, l1, l2] = CFG.levels, slope = x => Math.max(-l1.h, l1.slope * x);
    this.tops = [{ p: this.matG.attributes.position, x: -1.6 }, block(-2.75, .5, -.4, .42, slope, l1.h, '#f3c34a', '#c9922a'), block(-3.1, .6, -.42, .6, () => 0, l2.h, '#58b6a6', '#3b8f82')];
    add(new T.PlaneGeometry(14, .3), new T.MeshBasicMaterial({ map: canvas(16, 64, (g, w, h) => { g.fillStyle = grad(g, 0, 0, 0, h, '#3f8ecb', '#2f76b0', '#245f93'); g.fillRect(0, 0, w, h); }) }), -1.6, -.15, MAT_Z);
    const over = o => { s.add(o); return o; }; // 台と一緒に下げない物
    const flat = (color, opacity = 1, over = false) => new T.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: !over, depthWrite: false, side: T.DoubleSide });
    this.sh = over(add(new T.CircleGeometry(1, 20), flat('#0c2440', .2), 0, .006, 0)); this.sh.rotation.x = -Math.PI / 2;
    this.sh2 = add(new T.CircleGeometry(1, 20), flat('#0c2440', .2), 0, .005, -.62); this.sh2.rotation.x = -Math.PI / 2;
    // 重心の目盛り（マットの手前の面）
    const fz = MAT_Z + .01;
    this.zone = add(new T.PlaneGeometry(1, .13), flat('#ffd35c'), 0, -.15, fz);
    this.rail = add(new T.PlaneGeometry(1, .02), flat('#8fb9da'), 0, -.15, fz - .002);
    this.heel = add(new T.PlaneGeometry(.022, .2), flat('#fff6e0'), 0, -.15, fz + .001);
    this.dot = add(new T.CircleGeometry(.075, 24), flat('#fff6e0'), 0, -.15, fz + .004);
    this.dot2 = add(new T.CircleGeometry(.045, 20), flat('#d63a26'), 0, -.15, fz + .006);
    this.plumb = over(add(new T.PlaneGeometry(.014, 1), flat('#fff6e0', .6, true), 0, 0, .25));
    this.core = over(add(new T.CircleGeometry(.05, 20), flat('#fff6e0', .95, true), 0, 0, .26)); this.core.renderOrder = 6;
    // なぞる道、描いた線、着く場所
    const gp = Array.from({ length: 40 }, (_, i) => guidePoint(i / 39));
    this.guide = new Ribbon(40, flat('#fff0c4', .34, true)); this.guide.set(gp, .1, .28); this.gp = gp; s.add(this.guide.mesh);
    this.line = new Ribbon(90, flat('#ff5a36', 1, true)); s.add(this.line.mesh); this.line.mesh.renderOrder = 6;
    this.start = over(add(new T.CircleGeometry(.1, 28), flat('#fff6e0', .95, true), ...guidePoint(0), .3)); this.start.renderOrder = 6;
    this.run = over(add(new T.CircleGeometry(.055, 20), flat('#fff6e0', .9, true), 0, 0, .3)); this.run.renderOrder = 6;
    this.spot = over(add(new T.CircleGeometry(1, 28), flat('#ffd35c', .85), SPOT, .012, 0)); this.spot.rotation.x = -Math.PI / 2; this.spot.scale.set(.2, .34, 1);
    // バク宙：頂点の高さの線と、回転の輪
    this.topBar = over(add(new T.PlaneGeometry(1.5, .03), flat('#ffd35c', .75, true), 0, 0, .24)); this.topBar.renderOrder = 4;
    this.ring = new Ribbon(49, flat('#fff6e0', .4, true)); this.zoneArc = new Ribbon(24, flat('#ffd35c', 1, true)); s.add(this.ring.mesh, this.zoneArc.mesh); this.zoneArc.mesh.renderOrder = 6;
    this.needle = over(add(new T.CircleGeometry(.075, 24), flat('#ff5a36', 1, true), 0, 0, .34)); this.needle.renderOrder = 7;
    // 体
    const lam = bodyMat(false), ref = bodyMat(true);
    this.me = new Mesher(light ? 12 : 20, 20000); this.co = new Mesher(light ? 10 : 16, 20000);
    const m1 = new T.Mesh(this.me.geo, lam), m2 = new T.Mesh(this.co.geo, lam); m1.frustumCulled = m2.frustumCulled = false; s.add(m1, m2);
    m1.castShadow = m2.castShadow = m1.receiveShadow = m2.receiveShadow = true;
    // 鏡に映る姿。同じ形をもう一度描くだけなので軽い
    this.mirror = [];
    for (const e of [this.me, this.co]) { const q = new T.Mesh(e.geo, ref); q.frustumCulled = false; q.position.z = WALL * 2; q.scale.z = -1; q.renderOrder = -2; s.add(q); this.mirror.push(q); }
    this.coM = m2; this.coN = this.mirror[1];
    this.glow = new Ribbon(24, flat('#fff1b8', .55, true)); s.add(this.glow.mesh); this.glow.mesh.renderOrder = 4;
    this.coX = -1.05; this.coZ = -.62; this.coY = 0; this.lv = -1; this.v = new T.Vector3(); this.slow = 0; this.frames = 0;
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
    if (++this.frames > 90 && this.slow > 1 / 42 && this.cap > .8) { this.cap = Math.max(.8, Math.min(this.cap, devicePixelRatio) - .35); this.frames = 0; for (const m of this.mirror) m.visible = false; this.sun.castShadow = false; this.resize(); }
  }
  // 画面の位置を、体の面の位置に直す
  world(px, py) {
    const v = this.v.set(px / this.w * 2 - 1, 1 - py / this.h * 2, .5).unproject(this.cam), o = this.cam.position, k = -o.z / (v.z - o.z);
    return [o.x + (v.x - o.x) * k, o.y + (v.y - o.y) * k];
  }
  place(snap, dt) {
    const k = snap ? 1 : 1 - Math.exp(-dt * 3.2), zoom = this.panel ? Math.max(1, 2.4 / ((1 - this.sheet) * this.vh)) : 1; // 結果の紙が高い時は、少し引いて全身を見せる
    this.zoom = lerp(this.zoom || 1, zoom, k); this.cam.fov = 2 * Math.atan(this.vh * this.zoom / 2 / DIST) / D; this.cam.updateProjectionMatrix(); const mid = this.vh * this.zoom * (.5 - this.ground - this.panel);
    this.cx = lerp(this.cx, this.wantX, k); this.dy = lerp(this.dy, mid, k);
    this.cam.position.set(this.cx, this.dy + 1.15, DIST); this.cam.lookAt(this.cx, this.dy, 0); this.cam.updateMatrixWorld();
  }

  // 補助の段階に合わせて、台と床の高さを変える
  setLevel(g) {
    this.lv = g.level; this.env.position.y = -g.lv.h; this.tops.forEach((t, i) => { if (i) t.o.visible = i === g.level; }); this.top = this.tops[g.level] || this.tops[0];
    const p = this.gp.slice(0, 39); p.push([SPOT, g.gy(SPOT)]); this.guide.set(p, .1, .28); this.spot.position.y = g.gy(SPOT) + .014; this.spot.rotation.y = this.sh.rotation.y = -Math.atan(g.lv.slope);
  }
  // 手本の体。見くらべの時だけ作る
  ghost(g) {
    if (!this.gh) { if (!g) return; this.gh = new Mesher(this.light ? 9 : 14, 20000); this.ghM = new T.Mesh(this.gh.geo, new T.MeshLambertMaterial({ color: '#4fd0ff', emissive: '#0c4f7a', transparent: true, opacity: .62 })); this.ghM.frustumCulled = false; this.ghM.position.z = -.32; this.scene.add(this.ghM); }
    this.ghM.visible = !!g; if (g) this.person(g.j, g, this.gh);
  }

  draw(g, dt, ui) {
    if (this.lv !== g.level) { this.setLevel(g); ui.snap = true; } this.ghost(ui.ghost);
    const tk = g.skill === 'tuck'; if (this.tall !== tk) { this.tall = tk; this.resize(); ui.snap = true; }
    const j = g.j, st = g.st, moved = ['push', 'land'].includes(st) || (st === 'done' && !g.lastFall);
    this.wantX = tk && !ui.title && st !== 'done' ? -.34 : tk && st === 'done' && !g.lastFall ? -.65 : moved ? g.lx - .7 : st === 'wait' ? -.75 : st === 'support' ? lerp(-.62, g.lx - .25, clamp(g.qh * 1.3)) : st === 'done' ? -.45 : -.62; if (ui.title) this.wantX = -.42; if (st === 'done' && this.w / this.h >= .8) this.wantX += .9;
    this.panel = st === 'done' ? clamp(ui.sheet - this.ground + .04, 0, .5) : 0; this.sheet = ui.sheet;
    this.place(ui.snap, dt);

    // 沈むマット
    if (g.sink > .001 || this.sunk > .001) {
      const t = this.top, p = t.p; for (let i = 0; i < p.count; i++) { const dx = p.getX(i) + t.x - g.sinkX, dz = p.getZ(i); p.setY(i, (t.y ? t.y[i] : 0) - g.sink * Math.exp(-(dx * dx) / .16 - (dz * dz) / .14)); }
      p.needsUpdate = true; this.sunk = g.sink;
    }
    const cg = com(j), high = clamp(cg[1] / 1.4), gy = g.gy(cg[0]);
    this.sh.position.set(cg[0], gy + .008 - g.sink * .5, 0); this.sh.scale.set(.42 + .25 * high, .2 + .08 * high, 1); this.sh.visible = g.sink < .02; this.sh.material.opacity = this.sun.castShadow ? .14 * (1.2 - high) : .26;
    this.sun.position.set(this.cx + 2.2, 7, 4.2); this.sun.target.position.set(this.cx, 0, -.2);

    // 目盛り
    const showG = !ui.title && ['ready', 'hold'].includes(st), fx = x => this.cx + (x - this.cx) * (DIST - MAT_Z) / DIST;
    for (const m of [this.zone, this.rail, this.heel, this.dot, this.dot2, this.plumb, this.core]) m.visible = showG;
    if (showG) {
      const R = g.win, a = fx(-.06 - R.from), b = fx(-.06 - R.to), lo = fx(-.62), hi = fx(tk ? .26 : .2), x = fx(Math.max(-.62, cg[0])), inz = st === 'hold' && g.inZone();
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
    this.spot.position.x = st === 'support' ? g.lx : SPOT; if (st === 'wait') this.spot.visible = true;
    const on = g.stroke.length > 1 && !ui.title; this.line.mesh.visible = on; if (on) { this.line.set(g.stroke, .034, .31); this.line.mesh.material.opacity += ((tr ? 1 : .3) - this.line.mesh.material.opacity) * Math.min(1, dt * 7 + (dt ? 0 : 1)); } // 着いた後は薄くして、手を見せる

    this.person(j, g); this.coach(g, ui.snap ? 0 : dt);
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
    shell([[-.082, -.05, 0, 0], [-.078, -.05, .036, .046], [-.045, -.036, .062, .066], [0, -.024, .078, .079], [.03, -.023, .088, .083], [.052, -.011, .1, .083], [.085, -.004, .094, .077], [.115, -.006, .067, .057], [.133, -.008, .03, .028], [.137, -.008, 0, 0]], hair);
    const U = side ? up : [0, 1, 0], F = side ? [f[0], f[1], 0] : [0, 0, 1], ball = (p, u, a, b, l, c, n) => m.ball(p, u, side ? a : b, side ? b : a, l, c, Math.min(n, 4), 5);
    ball(at(-.016, .087), U, .015, .0105, .03, skin, 6); ball(at(-.032, .094), U, .014, .0145, .0125, skin, 6); // 鼻
    ball(at(-.069, .079), U, .009, .021, .0085, lip, 5); // 口
    for (const e of [-1, 1]) {
      ball(at(.008, .071, .032 * e), U, .012, .016, .0095, C.white, 5); ball(at(.008, .0785, .033 * e), U, .0065, .0075, .0085, C.eye, 5);
      ball(at(.024, .083, .033 * e), U, .009, .017, .0038, hair, 5); // まゆ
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

  person(j, g, m = this.me) {
    const Q0 = g.q, kb = clamp(Q0[3] / 110), hb = clamp(Q0[2] / 110), eb = clamp(Q0[5] / 100), up1 = clamp((Q0[4] - 60) / 110); // 曲げると筋肉がふくらむ
    const z3 = (p, z) => [p[0], p[1], z], mp = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; m.begin();
    // 胴。胸板、腰のくびれ、背中の厚みを輪の太さで作る
    const s = j.sp, a0 = mp(s[0], s[1], -.5), key = [a0, s[0], s[1], s[2], s[3], s[4], j.neck, mp(j.neck, j.head, .55)];
    const ra = [.06, .11, .092, .094, .112, .078, .049, .045], rb = [.1, .15, .13, .143, .17, .135, .053, .05];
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
      let [p, r] = limb([z3(j.sp[0], .072 * e), z3(mp(j.sp[0], j.kn, .45), .083 * e), z3(j.kn, .083 * e), [cf[0] + bk[0] * .012, cf[1] + bk[1] * .012, .082 * e], z3(pt, .08 * e)], [.092, .084 + .008 * kb + .004 * hb, .058 + .004 * kb, .061 + .006 * kb, .046]);
      m.tube(p, r, r, r.map((_, i) => i > r.length - 3 ? C.pantsD : C.pants));
      m.tube([z3(mp(j.kn, j.an, .8), .08 * e), z3(mp(j.kn, j.an, .82), .08 * e), z3(j.an, .08 * e), z3(mp(j.kn, j.an, 1.06), .08 * e)], [0, .033, .031, 0], [0, .03, .029, 0], Array(4).fill(C.skin));
      const fd = j.fd * D, co = Math.cos(fd), si = Math.sin(fd), ft = (x, y, z = 0) => [j.an[0] + co * x - si * y, j.an[1] + si * x + co * y, (.08 + z) * e];
      m.tube([ft(-.068, -.042), ft(-.063, -.042), ft(-.04, -.03), ft(0, -.016), ft(.05, -.034), ft(.1, -.05), ft(.135, -.058), ft(.142, -.059)], [0, .026, .042, .05, .036, .023, .016, 0], [0, .024, .034, .035, .038, .044, .042, 0], Array(8).fill(C.skin));
      for (let i = 0; i < 5; i++) { const z = -.03 + i * .0155, l = [.17, .168, .162, .155, .147][i], w = i ? .009 : .0135; m.tube([ft(.122, -.06, z), ft(.127, -.06, z), ft(l - .008, -.062, z), ft(l, -.063, z)], [0, w, w * .9, 0], [0, w, w * .9, 0], Array(4).fill(C.skin), m.small); }
      // 腕：肩、二の腕、肘、前腕、袖口
      const sh = mp(j.sh, j.sp[4], .1); m.ball(z3(sh, .138 * e), [Math.cos(j.arm * D), Math.sin(j.arm * D), 0], .0565 + .003 * up1, .055, .07, C.top, 8);
      const wr = mp(j.el, j.wr, .9);
      [p, r] = limb([z3(j.sh, .152 * e), z3(mp(j.sh, j.el, .5), .176 * e), z3(j.el, .186 * e), z3(mp(j.el, j.wr, .35), .185 * e), z3(wr, .18 * e)], [.057, .049 + .007 * eb, .04, .042 + .003 * eb, .032]);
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
    const m = this.co, on = g.near, back = g.level === 0, near = clamp(g.hip[0] - .02, -2.5, g.skill === 'tuck' ? -.4 : back ? -.24 : -.7), away = g.level === 3 && !on, want = on ? near : away ? -1.45 : g.st === 'ready' ? -1.25 : clamp(g.hip[0] - .6, -3, -1.15), wz = away ? -1.75 : -.66, wy = away ? -.3 : 0;
    this.coX = lerp(this.coX, want, 1 - Math.exp(-dt * (g.assistOn ? 9 : 2.5))); { const e = dt === 0 ? 1 : 1 - Math.exp(-dt * (on ? 9 : 2.5)); this.coZ = lerp(this.coZ, wz, e); this.coY = lerp(this.coY, wy, e); } if (dt === 0) this.coX = want;
    const k = g.assist * clamp(1.6 - Math.abs(this.coX - near) / .3); // 遠い時は手を伸ばさない
    const Y0 = this.coY - g.lv.h; this.coM.position.y = this.coN.position.y = Y0;
    const br = Math.sin(g.t * 1.7) * .004, x = this.coX, z = this.coZ, b = k * .16, dip = k * clamp(.95 - g.hip[1] + Y0, 0, .55) * .75; m.begin();
    const hip = [x, .94 - dip, z - b * .6], ch = [x, 1.4 - dip * 1.05 - b * .3 + br, z + b], hd = [x + clamp((g.hip[0] - x) * .15, -.03, .03), ch[1] + .275, ch[2] + .02 + b * .3], md = t => [x, lerp(hip[1], ch[1], t), lerp(hip[2], ch[2], t)];
    m.tube([md(-.42), md(-.4), md(-.32), md(-.26), md(-.24), md(.36), md(.68), ch, [x, ch[1] + .07, ch[2] - .004], [x, ch[1] + .105, ch[2] - .004], [x, ch[1] + .11, ch[2]], [x, ch[1] + .19, ch[2] + .012]],
      [0, .12, .165, .178, .19, .15, .178, .187, .142, .07, .054, .05], [0, .09, .115, .124, .137, .107, .122, .118, .085, .062, .054, .05], [C.coachPants, C.coachPants, C.coachPants, C.coachPants, C.coachTop, C.coachTop, C.coachTop, C.coachTop, C.coachTop, C.coachD, C.coachSkin, C.coachSkin]);
    this.head(m, hd, [0, 1, 0], null, false, C.coachSkin, C.coachHair, C.coachLip);
    for (const e of [-1, 1]) {
      const an = [x + .15 * e, .1, z + .02], bend = Math.sqrt(Math.max(0, .195 - (hip[1] - .1) ** 2 / 4)) * .55, kn = [x + .135 * e, (hip[1] + .1) / 2, z + .03 + bend], mm = (a, b, t) => [0, 1, 2].map(i => lerp(a[i], b[i], t)), cf = mm(kn, an, .32); cf[2] -= .014;
      let [p, r] = limb([[x + .085 * e, hip[1] - .07, hip[2]], mm([x + .085 * e, hip[1], hip[2]], kn, .45), kn, cf, an], [.09, .088, .066, .066, .054]); m.tube(p, r, r, r.map(() => C.coachPants));
      m.tube([[an[0], .05, an[2] - .075], [an[0], .05, an[2] - .07], [an[0], .058, an[2] - .02], [an[0], .048, an[2] + .07], [an[0] + .008 * e, .036, an[2] + .15], [an[0] + .008 * e, .034, an[2] + .175]], [0, .034, .045, .046, .04, 0], [0, .042, .056, .044, .03, 0], Array(6).fill(C.shoe));
      const sh = [x + .18 * e, ch[1] + .035, ch[2]], idle = [x + .245 * e, hip[1] - .07, z + .07], hb = back && !['catch', 'air', 'support', 'push'].includes(g.st) ? .1 : -.1, hold = [g.hip[0] + .1 * e, g.hip[1] + hb - Y0, -.13], wr = mm(idle, hold, k);
      const d = Math.hypot(wr[0] - sh[0], wr[1] - sh[1], wr[2] - sh[2]), q = Math.sqrt(Math.max(0, .29 ** 2 - (d / 2) ** 2)), el = [(sh[0] + wr[0]) / 2 + q * .6 * e, (sh[1] + wr[1]) / 2 - q * .5 * k, (sh[2] + wr[2]) / 2 - q * .5 * (1 - k)];
      m.ball([sh[0] - .022 * e, sh[1] - .004, sh[2]], [e * .55, -.83, 0], .063, .063, .07, C.coachTop, 8);
      [p, r] = limb([sh, mm(sh, el, .5), el, mm(el, wr, .35), wr], [.066, .058, .046, .047, .036]); m.tube(p, r, r, r.map((_, i) => i > r.length - 3 ? C.coachD : C.coachTop));
      const dn = [0, lerp(-1, .15, k), lerp(.05, 1, k)], l = Math.hypot(...dn), dd = dn.map(v => v / l), tk = k > .5; this.hand(m, wr, dd, tk ? [0, 1, 0] : [-e, 0, 0], tk ? [-e, 0, 0] : [0, 0, 1], C.coachSkin);
    }
    m.end(); this.sh2.position.set(x, this.coZ < -.9 ? -.29 : .006, z); this.sh2.scale.set(.34, .16, 1);
  }
}
