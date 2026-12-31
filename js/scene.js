import * as T from '../vendor/three.min.js';
import { Figure, skinMat } from './figure.js?v=15';
import { CFG } from './config.js?v=15';
import { com, clamp, lerp } from './body.js?v=15';
import { guidePoint, SPOT } from './game.js?v=15';

const D = Math.PI / 180, MAT_Z = 0.8, DIST = 8.5;
const c = h => new T.Color(h);
const WALL = -3.5; // 鏡のある壁の奥行き

function canvas(w, h, fn) { const e = document.createElement('canvas'); e.width = w; e.height = h; fn(e.getContext('2d'), w, h); const t = new T.CanvasTexture(e); t.colorSpace = T.SRGBColorSpace; return t; }
const grad = (g, x0, y0, x1, y1, ...s) => { const q = g.createLinearGradient(x0, y0, x1, y1); s.forEach((v, i) => q.addColorStop(i / (s.length - 1), v)); return q; };

// 木目。細い線を重ねて板らしくする
function grain(g, x, y, w, h, n, dark) { for (let i = 0; i < n; i++) { const a = Math.random(); g.fillStyle = dark ? `rgba(60,25,12,${.03 + a * .07})` : `rgba(255,220,160,${.02 + a * .06})`; const l = w * (.15 + Math.random() * .5); g.fillRect(x + Math.random() * (w - l), y + Math.random() * h, l, 1 + (a > .8)); } }

// 明るい教室の壁（1枚の絵にして軽くする）。幅18m、高さ9m。床と見分けやすいよう、白に近い色にする
const sky = (g, x, y0, ww, hh, i) => {
  g.fillStyle = grad(g, 0, y0, 0, y0 + hh, '#7fc4f2', '#b4def6', '#e6f5fb'); g.fillRect(x, y0, ww, hh); g.save(); g.beginPath(); g.rect(x, y0, ww, hh); g.clip();
  for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(255,255,255,${.35 + .08 * (k % 3)})`; g.beginPath(); g.ellipse(x + ww * ((i * .37 + k * .23) % 1), y0 + hh * (.2 + .09 * k), ww * (.2 + .09 * (k % 3)), hh * (.03 + .012 * (k % 2)), -.04, 0, 7); g.fill(); }
  for (const [d, col] of [[.55, '#b9d6cf'], [.32, '#8dbb95']]) { g.fillStyle = col; g.beginPath(); g.moveTo(x, y0 + hh); for (let k = 0; k <= 24; k++) g.lineTo(x + ww * k / 24, y0 + hh * (1 - d * .55 - .04 * Math.sin(i * 2.1 + k * .5 + d * 9) - .015 * Math.sin(k * 2.3 + i))); g.lineTo(x + ww, y0 + hh); g.fill(); }
  g.restore(); g.fillStyle = grad(g, 0, y0, 0, y0 + hh, 'rgba(255,255,255,.12)', 'rgba(255,255,255,.42)'); g.fillRect(x, y0, ww, hh); // 外の明るさで白くかすむ
};
function wall(g, w, h) {
  const m = w / 18, Y = y => h - y * m;
  g.fillStyle = grad(g, 0, 0, 0, h, '#e9f1f4', '#f6fafb', '#fbfcfb'); g.fillRect(0, 0, w, h);
  for (let i = 0; i < 5000; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.25)' : 'rgba(90,120,135,.025)'; g.fillRect(Math.random() * w, Math.random() * Y(2.7), 3, 2); }
  g.fillStyle = '#9fd0df'; g.fillRect(0, Y(2.96), w, .1 * m); g.fillStyle = '#e2eef2'; g.fillRect(0, Y(2.86), w, .02 * m); // 空色の線
  for (let i = 0; i < 7; i++) {
    const x = (.35 + i * 2.55) * m, ww = 2 * m, y0 = Y(5.95), hh = 2.7 * m;
    g.fillStyle = grad(g, 0, y0, 0, y0 + hh * 1.3, 'rgba(110,150,170,.2)', 'rgba(110,150,170,.05)'); g.fillRect(x - .1 * m, y0 - .06 * m, ww + .27 * m, hh + .28 * m);
    g.fillStyle = '#ffffff'; g.fillRect(x - .1 * m, y0 - .1 * m, ww + .2 * m, hh + .2 * m); g.fillStyle = 'rgba(100,135,150,.35)'; g.fillRect(x - .02 * m, y0 - .02 * m, ww + .04 * m, hh + .04 * m);
    sky(g, x, y0, ww, hh, i);
    g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.moveTo(x + ww * .1, y0); g.lineTo(x + ww * .34, y0); g.lineTo(x + ww * .12, y0 + hh); g.lineTo(x, y0 + hh); g.lineTo(x, y0 + hh * .5); g.fill();
    g.fillStyle = '#ffffff'; for (const k of [1 / 3, 2 / 3]) g.fillRect(x + ww * k - .025 * m, y0, .05 * m, hh); g.fillRect(x, y0 + hh * .5, ww, .05 * m);
    g.fillStyle = '#dce8ec'; g.fillRect(x - .16 * m, y0 + hh + .08 * m, ww + .32 * m, .05 * m); g.fillStyle = 'rgba(100,135,150,.28)'; g.fillRect(x - .16 * m, y0 + hh + .13 * m, ww + .32 * m, .02 * m);
  }
  // 鏡のわく。中の絵は、本物の映り込みを切った端末だけに見える
  const my = Y(2.6), mh = 2.15 * m; g.fillStyle = 'rgba(80,110,125,.25)'; g.fillRect(0, Y(2.68), w, 2.34 * m); g.fillStyle = '#cfd9dd'; g.fillRect(0, Y(2.66), w, 2.27 * m); g.fillStyle = '#ffffff'; g.fillRect(0, Y(2.66), w, .015 * m);
  g.fillStyle = grad(g, 0, my, 0, my + mh, '#dfeaee', '#d3e0e5', '#c5d3d8'); g.fillRect(0, my, w, mh);
  for (let i = 0; i < 8; i++) { const x = (i * 2.4 + .5) * m; g.fillStyle = grad(g, 0, my, 0, my + mh * .3, '#cfeaf7', '#eef8fb'); g.fillRect(x, my, 1.5 * m, mh * .27); g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(x + .73 * m, my, .05 * m, mh * .27); }
  g.fillStyle = grad(g, 0, my + mh * .74, 0, my + mh, '#cda273', '#d7ae7e'); g.fillRect(0, my + mh * .74, w, mh * .26); g.fillStyle = 'rgba(62,130,186,.75)'; g.fillRect(0, my + mh * .86, w, mh * .14);
  g.fillStyle = '#eef3f4'; g.fillRect(0, Y(.39), w, .39 * m); g.fillStyle = '#9fb4bd'; g.fillRect(0, Y(.12), w, .12 * m); g.fillStyle = '#c4d3d9'; g.fillRect(0, Y(.12), w, .015 * m); // 腰板と幅木
}
// 鏡の中にだけ見える、向かい側の壁
function back(g, w, h) {
  const m = w / 18, Y = y => h - y * m; g.fillStyle = grad(g, 0, 0, 0, h, '#e6eef1', '#f3f7f8', '#e9eff1'); g.fillRect(0, 0, w, h); g.fillStyle = '#9fd0df'; g.fillRect(0, Y(1.1), w, .06 * m); g.fillStyle = '#dbe6ea'; g.fillRect(0, Y(1.04), w, 1.04 * m); g.fillStyle = '#9fb4bd'; g.fillRect(0, Y(.12), w, .12 * m);
  for (let i = 0; i < 6; i++) {
    const x = (.6 + i * 3) * m; if (i === 1 || i === 4) { g.fillStyle = '#ffffff'; g.fillRect(x + .3 * m, Y(2.3), 1.3 * m, 2.18 * m); g.fillStyle = '#b9cdd5'; g.fillRect(x + .36 * m, Y(2.24), 1.18 * m, 2.12 * m); g.fillStyle = '#dff1f8'; g.fillRect(x + .5 * m, Y(2.05), .9 * m, .7 * m); g.fillStyle = '#7c949e'; g.fillRect(x + 1.38 * m, Y(1.15), .05 * m, .2 * m); continue; }
    g.fillStyle = '#fff'; g.fillRect(x - .08 * m, Y(3.48), 2.16 * m, 2.06 * m); sky(g, x, Y(3.4), 2 * m, 1.9 * m, i + 3); g.fillStyle = '#fff'; g.fillRect(x + .97 * m, Y(3.4), .06 * m, 1.9 * m); g.fillRect(x, Y(2.45), 2 * m, .05 * m);
  }
}
// 両はしの壁と天井
function end(g, w, h) {
  const m = w / 9, Y = y => h - y * m; g.fillStyle = grad(g, 0, 0, 0, h, '#e6eef1', '#f5f9fa', '#eef3f4'); g.fillRect(0, 0, w, h); g.fillStyle = '#9fd0df'; g.fillRect(0, Y(2.96), w, .1 * m);
  g.fillStyle = '#fff'; g.fillRect(3.3 * m, Y(2.42), 2.1 * m, 2.3 * m); g.fillStyle = '#b9cdd5'; g.fillRect(3.38 * m, Y(2.34), 1.94 * m, 2.22 * m); g.fillStyle = '#dff1f8'; for (const x of [3.5, 4.46]) g.fillRect(x * m, Y(2.12), .74 * m, .8 * m); g.fillStyle = '#8ba3ad'; g.fillRect(4.34 * m, Y(2.34), .02 * m, 2.22 * m);
  g.fillStyle = '#dbe6ea'; g.fillRect(0, Y(.4), 3.3 * m, .4 * m); g.fillRect(5.4 * m, Y(.4), 3.6 * m, .4 * m); g.fillStyle = '#9fb4bd'; g.fillRect(0, Y(.12), w, .12 * m);
}
function ceil(g, w, h) {
  g.fillStyle = '#eef3f4'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(110,140,155,.28)'; for (let i = 1; i < 6; i++) g.fillRect(w * i / 6, 0, 1.5, h); for (let i = 1; i < 12; i++) g.fillRect(0, h * i / 12, w, 1.5);
  for (let i = 0; i < 6; i++) for (const x of [.25, .67]) { g.fillStyle = '#cfdde2'; g.fillRect(w * x - 3, h * (i + .3) / 6 - 3, w * .1 + 6, h * .07 + 6); g.fillStyle = '#ffffff'; g.fillRect(w * x, h * (i + .3) / 6, w * .1, h * .07); }
}
function floor(g, w, h) {
  g.fillStyle = grad(g, 0, 0, 0, h, '#d89a58', '#cc8b49'); g.fillRect(0, 0, w, h);
  const n = 24, ph = h / n;
  for (let r = 0; r < n; r++) for (let x = -((r * 137) % 200) / 200 * w / 5; x < w; x += w / 5) { g.fillStyle = `rgba(${(r * 7 + x | 0) % 2 ? '255,222,168' : '128,70,28'},${.05 + .12 * Math.random()})`; g.fillRect(x, r * ph, w / 5, ph); g.fillStyle = 'rgba(105,58,25,.4)'; g.fillRect(x, r * ph, 1.5, ph); g.fillRect(x, r * ph, w / 5, 1.2); }
  grain(g, 0, 0, w, h, 1100, true); grain(g, 0, 0, w, h, 450, false);
}
// ワックスのかかった床。視線の跳ね返る先（壁、窓、マットの横）を計算して映す
function floorMat(map, wl, ox) {
  const m = new T.MeshBasicMaterial({ map });
  m.onBeforeCompile = s => {
    s.uniforms.uWall = { value: wl }; s.uniforms.uOx = ox; s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = 'varying vec3 vW; uniform sampler2D uWall; uniform float uOx;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 d = normalize(vW - cameraPosition), R = vec3(d.x, -d.y, d.z); float lum = dot(diffuseColor.rgb, vec3(.33)); R.y += (lum - .4) * .012; R.x += (lum - .4) * .01;
      float z1 = R.z < 0. ? ${WALL.toFixed(1)} : 5.4, t = min((z1 - vW.z) / (abs(R.z) < .02 ? (R.z < 0. ? -.02 : .02) : R.z), 40.); vec3 Q = vW + R * t; vec2 q = vec2(clamp((Q.x + uOx + 10.) / 18., .02, .98), clamp((Q.y - vW.y) * 2.3 / 9., 0., .99));
      vec3 rf = texture2D(uWall, q, 2.6).rgb * .75 + texture2D(uWall, q, 4.4).rgb * .25;
      if (vW.z > ${MAT_Z.toFixed(2)} && R.z < 0.) { float y = R.y * (vW.z - ${MAT_Z.toFixed(2)}) / -R.z; rf = mix(vec3(.045, .2, .42), rf, smoothstep(.26, .34, y)); }
      rf = mix(rf, vec3(dot(rf, vec3(.3, .5, .2))), .35); float fr = clamp(.08 + .55 * pow(1. - R.y, 3.2), 0., .42); outgoingLight = outgoingLight * (1. - fr * .55) + (rf * rf * vec3(1.02, .98, .9)) * fr * 1.5;
      #include <opaque_fragment>`);
  };
  return m;
}
// 本物の鏡。部屋を鏡の向こう側から描いた絵を貼る。わずかに青く、板の境目が光る
function mirrorMat(rt, tm, ox) {
  const m = new T.MeshBasicMaterial({ map: rt.texture });
  m.onBeforeCompile = s => {
    s.uniforms.uTM = { value: tm }; s.uniforms.uOx = ox; s.vertexShader = 'uniform mat4 uTM; varying vec4 vP; varying vec3 vW;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz; vP = uTM * vec4(vW, 1.);');
    s.fragmentShader = 'varying vec4 vP; varying vec3 vW; uniform float uOx;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      float px = fract((vW.x + uOx + 10.) / 2.) * 2., e = min(px, 2. - px), y = vMapUv.y; vec2 uvp = vP.xy / vP.w; uvp.x += (1. - smoothstep(.012, .03, e)) * .004;
      vec3 c = texture2D(map, uvp).rgb; c = c * vec3(.86, .925, .93) + vec3(.012, .022, .026);
      c += (.03 + .05 * y) * smoothstep(.12, 0., abs(fract(px * .5 + y * .22) - .45)) ; // うすい照り
      c = mix(c, vec3(.93, .97, .98), .55 * (smoothstep(.016, .02, e) - smoothstep(.026, .032, e))); c *= .35 + .65 * smoothstep(.002, .009, e);
      c = mix(c, vec3(.9, .96, .97), .4 * (1. - smoothstep(.004, .012, min(y, 1. - y)))); diffuseColor.rgb = c;`);
  };
  return m;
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
  constructor(el, light, [me, co]) {
    this.light = light;
    this.r = new T.WebGLRenderer({ canvas: el, antialias: true, stencil: true, powerPreference: 'high-performance', alpha: false });
    this.cap = light ? 1.5 : 2; this.scene = new T.Scene(); this.scene.background = c('#eaf2f5');
    this.cam = new T.PerspectiveCamera(30, 1, 1, 40); this.cx = -.62; this.dy = 0; this.panel = 0;
    const s = this.scene, tex = 2048;
    s.add(new T.HemisphereLight('#f6fbff', '#c2b3a2', 2.2)); const sun = new T.DirectionalLight('#fff1dc', 2.35); sun.position.set(2.2, 7, 4.2); s.add(sun, sun.target);
    // 本物の影。体が自分にも、マットや先生にも影を落とす
    this.sun = sun; sun.castShadow = true; this.r.shadowMap.enabled = true; this.r.shadowMap.type = light ? 1 : 2;
    sun.shadow.mapSize.set(light ? 1024 : 2048, light ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -2.1, right: 2.1, top: 2.3, bottom: -1.7, near: 1, far: 14 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .018; sun.shadow.radius = 3;
    this.uox = { value: 0 }; this.ox = 0; this.bars = []; const env = this.env = new T.Object3D(); s.add(env);
    const add = (geo, m, x, y, z) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); env.add(o); return o; };
    const wt = canvas(tex, tex / 2, wall), wl = add(new T.PlaneGeometry(18, 9), new T.MeshBasicMaterial({ map: wt, depthWrite: false }), -1, 4.2, WALL); wl.renderOrder = -3;
    for (const [y, h, col] of [[.86, .05, '#e3bd8b'], [.838, .016, '#b98d5b']]) { add(new T.BoxGeometry(18, h, .04), new T.MeshBasicMaterial({ color: col }), -1, y, WALL + .12); }; // 手すり
    const fl = add(new T.PlaneGeometry(18, 9), floorMat(canvas(1024, 512, floor), wt, this.uox), -1, -.3, 1); fl.rotation.x = -Math.PI / 2;
    // 鏡
    this.rt = new T.WebGLRenderTarget(16, 16, { samples: 4 }); this.tm = new T.Matrix4(); this.vc = new T.PerspectiveCamera(); this.bars.push(wl);
    this.glass = add(new T.PlaneGeometry(18, 2.15), mirrorMat(this.rt, this.tm, this.uox), -1, -.3 + 1.525, WALL + .01); this.glass.renderOrder = -2;
    const bk = this.bk = add(new T.PlaneGeometry(18, 9), new T.MeshBasicMaterial({ map: canvas(1024, 512, back) }), -1, 4.2, 5.4); bk.rotation.y = Math.PI; bk.visible = false;
    // 後ろから、本人の目線から見る時だけ出す、両はしの壁と天井
    this.shell = add(new T.PlaneGeometry(9, 9), new T.MeshBasicMaterial({ map: canvas(512, 512, end) }), -10, 4.2, 1); this.shell.rotation.y = Math.PI / 2; const e2 = new T.Mesh(this.shell.geometry, this.shell.material); e2.position.set(0, 0, 18); e2.rotation.y = Math.PI; this.shell.add(e2);
    const top = new T.Mesh(new T.PlaneGeometry(9, 18), new T.MeshBasicMaterial({ map: canvas(256, 512, ceil) })); top.position.set(0, 2.1, 9); top.rotation.x = Math.PI / 2; this.shell.add(top); this.shell.visible = false; this.look = 'side';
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
    this.guide = new Ribbon(40, flat('#fff0c4', .34, true)); this.gp = gp; this.gpB = Array.from({ length: 40 }, (_, i) => guidePoint(i / 39, 'bridge')); s.add(this.guide.mesh);
    this.line = new Ribbon(90, flat('#ff5a36', 1, true)); s.add(this.line.mesh); this.line.mesh.renderOrder = 6;
    this.start = over(add(new T.CircleGeometry(.1, 28), flat('#fff6e0', .95, true), ...guidePoint(0), .3)); this.start.renderOrder = 6;
    this.run = over(add(new T.CircleGeometry(.055, 20), flat('#fff6e0', .9, true), 0, 0, .3)); this.run.renderOrder = 6;
    this.spot = over(add(new T.CircleGeometry(1, 28), flat('#ffd35c', .85), SPOT, .012, 0)); this.spot.rotation.x = -Math.PI / 2; this.spot.scale.set(.2, .34, 1);
    const num = n => canvas(128, 128, g => { g.fillStyle = '#ffd35c'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = '#1c2a3d'; g.font = '900 88px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 64, 69); });
    this.nums = [1, 2].map(n => { const m = flat('#ffffff', 1, true); m.map = num(n); const o = over(add(new T.CircleGeometry(.15, 32), m, CFG.round.x + (n === 1 ? 1 : -1) * CFG.round.gap, .17, .34)); o.renderOrder = 7; o.visible = false; return o; }); // ロンダートの、手を着く順番
    this.gpL = Object.fromEntries(['layout', 'twist', 'kick', 'macaco'].map(k => [k, Array.from({ length: 40 }, (_, i) => guidePoint(i / 39, k))]));
    // バク宙：頂点の高さの線と、回転の輪
    this.topBar = over(add(new T.PlaneGeometry(1.5, .03), flat('#ffd35c', .75, true), 0, 0, .24)); this.topBar.renderOrder = 4;
    this.ring = new Ribbon(49, flat('#fff6e0', .4, true)); this.zoneArc = new Ribbon(24, flat('#ffd35c', 1, true)); s.add(this.ring.mesh, this.zoneArc.mesh); this.zoneArc.mesh.renderOrder = 6;
    this.needle = over(add(new T.CircleGeometry(.075, 24), flat('#ff5a36', 1, true), 0, 0, .34)); this.needle.renderOrder = 7;
    // 体
    this.me = new Figure(me, skinMat(me.t)); this.co = new Figure(co, skinMat(co.t)); this.meA = me;
    for (const f of [this.me, this.co]) { f.mesh.castShadow = f.mesh.receiveShadow = true; s.add(f.mesh); }
    this.glow = new Ribbon(24, flat('#fff1b8', .34, true)); s.add(this.glow.mesh); this.glow.mesh.renderOrder = 4;
    this.coX = -1.05; this.coZ = -.62; this.coY = 0; this.lv = -1; this.v = new T.Vector3(); this.slow = 0; this.frames = 0;
    this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight, a = w / h; this.w = w; this.h = h;
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, this.cap)); this.r.setSize(w, h, false);
    this.vh = clamp(2.55 / a, this.tall ? 3.9 : 3.4, 6.2); this.ground = a < .8 ? .3 : .29;
    this.cam.aspect = a; this.cam.fov = 2 * Math.atan(this.vh / 2 / DIST) / D; this.cam.updateProjectionMatrix(); const k = Math.min(devicePixelRatio || 1, this.cap) * (this.light ? .7 : .85); this.rt.setSize(Math.max(8, w * k | 0), Math.max(8, h * k | 0));
  }
  // 遅い端末では、細かさを自動で下げる
  pace(dt) {
    if (dt > .1) return; this.slow = lerp(this.slow, dt, .04);
    if (++this.frames > 90 && this.slow > 1 / 42 && this.cap > .8) { this.cap = Math.max(.8, Math.min(this.cap, devicePixelRatio) - .35); this.frames = 0; if (this.glass.visible) this.glass.visible = false; else this.sun.castShadow = false; this.resize(); }
  }
  // 画面の位置を、体の面の位置に直す
  world(px, py) {
    const v = this.v.set(px / this.w * 2 - 1, 1 - py / this.h * 2, .5).unproject(this.cam), o = this.cam.position, k = -o.z / (v.z - o.z);
    return [o.x + (v.x - o.x) * k, o.y + (v.y - o.y) * k];
  }
  place(snap, dt) {
    const k = snap ? 1 : 1 - Math.exp(-dt * 3.2), zoom = this.panel ? Math.max(1, 2.5 / ((1 - this.sheet) * this.vh)) : 1; // 結果の紙が高い時は、少し引いて全身を見せる
    this.zoom = lerp(this.zoom || 1, zoom, k); this.cam.fov = 2 * Math.atan(this.vh * this.zoom / 2 / DIST) / D; this.cam.updateProjectionMatrix(); const mid = this.vh * this.zoom * (.5 - this.ground - this.panel);
    this.cx = lerp(this.cx, this.wantX, k); this.dy = lerp(this.dy, mid, k);
    this.cam.up.set(0, 1, 0); this.cam.near = 1; this.cam.position.set(this.cx, this.dy + 1.15, DIST); this.aim = [this.cx, this.dy, 0]; if (this.look !== 'side') this.other(); this.cam.lookAt(...this.aim); this.cam.updateMatrixWorld();
  }
  // 後ろから（体は手前へ跳んでくる）、本人の目線から
  other() {
    const c = this.cam, j = this.j;
    if (this.look === 'back') { c.position.set(this.cx - 7.9, this.dy + 1.25, .9); this.aim = [this.cx, this.dy, -.1]; }
    else { const a = j.headA * D, f = [Math.cos(a), Math.sin(a)], u = [-f[1], f[0]], e = [j.head[0] + f[0] * .13 + u[0] * .03, j.head[1] + f[1] * .13 + u[1] * .03]; c.position.set(e[0], e[1], 0); c.up.set(u[0], u[1], 0); this.aim = [e[0] + f[0] - u[0] * .12, e[1] + f[1] - u[1] * .12, 0]; if (this.me.tm) { const t = new T.Vector3(...this.aim).applyMatrix4(this.me.tm); this.aim = t.toArray(); c.position.applyMatrix4(this.me.tm); c.up.transformDirection(this.me.tm); } c.near = .04; c.fov = this.w < this.h ? 92 : 66; }
    c.updateProjectionMatrix();
  }
  // 主人公を入れ替える
  setMe(a) {
    if (a === this.meA) return; const old = this.me; this.me = new Figure(a, skinMat(a.t)); this.meA = a; this.me.mesh.castShadow = this.me.mesh.receiveShadow = true; this.scene.add(this.me.mesh); this.scene.remove(old.mesh); old.mesh.material.dispose(); old.a.g.dispose(); old.a.t.dispose();
    if (this.gh) { this.scene.remove(this.gh.mesh); this.gh.mesh.material.dispose(); this.gh = null; }
  }
  // 今の画面を、共有用の1枚の絵にする
  card(paint, W = 1080, H = 1080) {
    const e = document.createElement('canvas'); e.width = W; e.height = H; const g = e.getContext('2d'), s = this.r.domElement, w = Math.min(s.width, s.height * W / H), h = w * H / W; paint(g, () => g.drawImage(s, (s.width - w) / 2, Math.max(0, s.height * (1 - this.ground) - h * .8), w, h, 0, 0, W, H), W, H); return e;
  }

  // 補助の段階に合わせて、台と床の高さを変える
  setLevel(g) {
    this.lv = g.level; this.env.position.y = -g.lv.h; this.tops.forEach((t, i) => { if (i) t.o.visible = i === g.level; }); this.top = this.tops[g.level] || this.tops[0];
    this.guide.mesh.position.set(0, 0, 0); const ln = this.gpL[g.el];
    this.sk = g.el; if (ln) { this.guide.set(ln, .1, .28); this.start.position.set(...ln[0], .3); return; }
    if (g.el === 'bridge') { this.guide.set(this.gpB, .1, .3); this.start.position.set(...this.gpB[0], .32); this.spot.position.y = .012; return; }
    this.start.position.set(...this.gp[0], .3); const p = this.gp.slice(0, 39); p.push([SPOT, g.gy(SPOT)]); this.guide.set(p, .1, .28); this.spot.position.y = g.gy(SPOT) + .014; this.spot.rotation.y = this.sh.rotation.y = -Math.atan(g.lv.slope);
  }
  // 手本の体。見くらべの時だけ作る
  ghost(g) {
    if (!this.gh) {
      if (!g) return; const m = new T.MeshLambertMaterial({ map: this.meA.t, emissive: '#0c4f7a', transparent: true, opacity: .62, alphaTest: .25 });
      m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = vec3(.08, .63, 1.);'); };
      this.gh = new Figure(this.meA, m); this.gh.mesh.position.z = -.32; this.scene.add(this.gh.mesh);
    }
    this.gh.mesh.visible = !!g; if (g) this.gh.mesh.position.x = g.ox - this.ox; if (g) this.gh.side(g.j, g);
  }

  draw(g, dt, ui) {
    const bd = g.el === 'bridge', dox = g.ox - this.ox; if (dox) { this.ox = this.uox.value = g.ox; this.env.position.x = -g.ox; this.cx -= dox; this.coX -= dox; } // つなげる技では、体ではなく部屋の方をずらす
    if (this.lv !== g.level || this.sk !== g.el) { const link = this.lv === g.level && dox && g.ei; this.setLevel(g); if (!link) ui.snap = true; } this.ghost(ui.ghost);
    const tk = g.up2, sq = g.seq.some(e => e === 'tuck' || e === 'layout' || e === 'twist'); if (this.tall !== sq) { this.tall = sq; this.resize(); ui.snap = true; }
    const j = g.j, st = g.st, moved = ['push', 'land'].includes(st) || (st === 'done' && !g.lastFall);
    this.wantX = tk && !ui.title && st !== 'done' ? -.34 : tk && st === 'done' && !g.lastFall ? -.65 : moved ? g.lx - .7 : st === 'wait' ? -.75 : st === 'support' ? lerp(-.62, g.lx - .25, clamp(g.qh * 1.3)) : st === 'done' ? -.45 : -.62; if (st === 'hold' && g.linked) this.wantX = -.3; if (bd) this.wantX = -.55; if (g.el === 'kick') this.wantX = ui.title ? -.42 : ['ready', 'kick'].includes(st) ? -.45 : st === 'turn' ? -.2 : st === 'rise' ? -1.6 : -.95; if (g.el === 'macaco' && st === 'mair') this.wantX = lerp(-.62, -1.1, g.p); if (ui.title) this.wantX = -.42; if (st === 'done' && this.w / this.h >= .8) this.wantX += .9;
    if (g.seq.length > 1) { const hw = Math.max(0, 9 - this.vh * this.w / this.h * .5 * (DIST - WALL) / DIST); this.wantX = clamp(this.wantX, -1 - hw - g.ox, -1 + hw - g.ox); } // 壁の端を見せない
    this.panel = st === 'done' ? clamp(ui.sheet - this.ground + .04, 0, .5) : 0; this.sheet = ui.sheet;
    this.j = j; const lk = ui.look || 'side'; if (lk !== this.look) { this.look = lk; this.shell.visible = lk !== 'side'; ui.snap = true; } this.place(ui.snap, dt);

    // 沈むマット
    if (g.sink > .001 || this.sunk > .001) {
      const t = this.top, p = t.p; for (let i = 0; i < p.count; i++) { const dx = p.getX(i) + t.x - g.ox - g.sinkX, dz = p.getZ(i); p.setY(i, (t.y ? t.y[i] : 0) - g.sink * Math.exp(-(dx * dx) / .16 - (dz * dz) / .14)); }
      p.needsUpdate = true; this.sunk = g.sink;
    }
    const cg = com(j), high = clamp(cg[1] / 1.4), gy = g.gy(cg[0]);
    this.sh.position.set(cg[0], gy + .008 - g.sink * .5, 0); this.sh.scale.set(.42 + .25 * high, .2 + .08 * high, 1); this.sh.visible = g.sink < .02; this.sh.material.opacity = this.sun.castShadow ? .14 * (1.2 - high) : .26;
    this.sun.position.set(this.cx + 2.2, 7, 4.2); this.sun.target.position.set(this.cx, 0, -.2);

    // 目盛り
    const showG = !ui.title && !bd && !['round', 'kick', 'macaco'].includes(g.el) && ['ready', 'hold'].includes(st), fx = x => g.ox + this.cx + (x - this.cx) * (DIST - MAT_Z) / DIST;
    for (const m of [this.zone, this.rail, this.heel, this.dot, this.dot2, this.plumb, this.core]) m.visible = showG;
    if (showG) {
      const R = g.win, a = fx(-.06 - R.from), b = fx(-.06 - R.to), lo = fx(-.62), hi = fx(tk ? .26 : .2), x = fx(Math.max(-.62, cg[0])), inz = st === 'hold' && g.inZone();
      this.zone.position.x = (a + b) / 2; this.zone.scale.x = a - b; this.rail.position.x = (lo + hi) / 2; this.rail.scale.x = hi - lo; this.heel.position.x = fx(-.06);
      this.dot.position.x = this.dot2.position.x = x; const k = inz ? 1.25 : 1; this.dot.scale.setScalar(k); this.dot2.scale.setScalar(k * (inz ? 1.15 : 1));
      this.core.position.set(cg[0], cg[1], .26); this.plumb.position.set(cg[0], cg[1] / 2, .25); this.plumb.scale.y = cg[1];
    }
    // バク宙の目印
    const fl = !ui.title && st === 'flip' ? g.fl : null, bar = !ui.title && tk && g.el === 'tuck' && !!(st === 'takeoff' || (fl && !g.pressed));
    this.topBar.visible = bar; if (fl) this.topBar.position.set(cg[0], g.top, .24); else if (bar) this.topBar.position.set(cg[0], 1.55, .24);
    if (fl && !g.pressed && g.el === 'tuck') { const near = fl.t > CFG.tuck.waitFrom - .01; this.topBar.scale.y = near ? 2.2 : 1; this.core.visible = true; this.core.position.set(cg[0], cg[1], .3); this.core.scale.setScalar(near ? 1.9 : 1.4); } else this.core.scale.setScalar(1);
    const rg = fl && g.pressed; this.ring.mesh.visible = this.needle.visible = !!rg; this.zoneArc.mesh.visible = !!(rg && g.zone && !g.opened);
    if (rg) {
      const at = p => { const a = (p + 90) * D; return [cg[0] + Math.cos(a) * .74, cg[1] + Math.sin(a) * .74]; };
      this.ring.set(Array.from({ length: 49 }, (_, i) => at(i * 7.5)), .016, .32);
      if (g.zone) this.zoneArc.set(Array.from({ length: 24 }, (_, i) => at(lerp(g.zone[0], g.zone[1], i / 23))), .05, .33);
      const [x, y] = at(fl.P); this.needle.position.set(x, y, .34); this.needle.scale.setScalar(g.openNow() ? 1.35 : 1);
    }
    // なぞる道
    const ln = this.gpL[g.el], kk = g.el === 'kick', mc = g.el === 'macaco', rd = g.el === 'round';
    this.nums.forEach((o, i) => { o.visible = rd && !ui.title && lk === 'side' && (st === 'ready' || (st === 'rin' && !g.res[i ? 'two' : 'one'])); const next = i ? st === 'rin' && g.p >= CFG.round.two : st === 'ready'; o.material.opacity = next ? 1 : .5; o.scale.setScalar(next && !ui.calm ? 1.12 + .1 * Math.sin(ui.t * 9) : 1); });
    const tr = kk ? !ui.title && st === 'over' && !g.arrived : mc ? !ui.title && st === 'mair' && !g.res.low : ln ? !ui.title && (st === 'takeoff' || (st === 'flip' && !g.res.reach && !g.res.spin)) : !tk && !rd && !ui.title && (bd ? ['ready', 'lift', 'down'].includes(st) && !g.carry : st === 'takeoff' || st === 'air');
    this.guide.mesh.visible = tr; this.spot.visible = !bd && !ln && tr || (!tk && !bd && !rd && st === 'support'); if (kk || mc) { this.spot.visible = !ui.title && lk === 'side' && (kk ? st === 'ready' : st === 'msq' || tr); this.spot.position.y = .014; } else if (ln) { const l = g.lead; this.guide.mesh.position.set(l && tr ? l.x - ln[0][0] : 0, l && tr ? l.y - ln[0][1] : 0, 0); }
    this.start.visible = tr && st !== 'down' && !g.stroke.length; this.run.visible = tr && !g.stroke.length;
    if (tr) { const b = ui.calm ? 1 : 1 + .22 * Math.sin(ui.t * 9); this.start.scale.setScalar(b); const [x, y] = guidePoint((ui.t * (bd ? .4 : .9)) % 1, g.el); this.run.position.set(x, y, .3); }
    this.spot.position.x = kk ? CFG.kick.x : mc ? CFG.macaco[st === 'msq' ? 'one' : 'two'] : st === 'support' ? g.lx : SPOT; if (st === 'wait') this.spot.visible = true;
    const on = g.stroke.length > 1 && !ui.title && (!ln || st === 'takeoff' || st === 'flip' || st === 'over' || st === 'mair'); this.line.mesh.visible = on; if (on) { this.line.set(g.stroke, .034, .31); this.line.mesh.material.opacity += ((tr ? 1 : st === 'done' ? 0 : .3) - this.line.mesh.material.opacity) * Math.min(1, dt * 7 + (dt ? 0 : 1)); } // 着いた後は薄くして、手を見せる。終わったら消す

    // ブリッジ：止めている間、指の所の輪が満ちていく
    if (!ui.title && ((bd && st === 'still') || (kk && (st === 'stand' || (st === 'stay' && !g.res.stay))))) { const [cx, cy] = g.rest0, n = 49, k = Math.max(1, Math.ceil(g.wait2 * 48)), at = i => { const a = (90 - i * 7.5) * D; return [cx + Math.cos(a) * .17, Math.max(.17, cy) + Math.sin(a) * .17]; }; this.ring.mesh.visible = this.zoneArc.mesh.visible = true; this.ring.set(Array.from({ length: n }, (_, i) => at(i)), .02, .32); this.zoneArc.set(Array.from({ length: 24 }, (_, i) => at(k * i / 23)), .04, .33); }
    this.me.side(j, g); this.coach(g, ui.snap ? 0 : dt);
    // 体の線
    const w = [j.wr, j.el, j.sh, ...j.sp.slice(1, 4).reverse(), j.sp[0], j.kn, j.an], P = [];
    for (let i = 0; i < w.length - 1; i++) { P.push(w[i], [(w[i][0] + w[i + 1][0]) / 2, (w[i][1] + w[i + 1][1]) / 2]); } P.push(w[w.length - 1]);
    this.glow.set(P, .011, .27); this.glow.mesh.visible = !ui.title && lk === 'side' && !g.tw && !g.split; if (lk !== 'side') this.line.mesh.visible = this.guide.mesh.visible = false;
    if (lk !== 'side') for (const o of [this.ring.mesh, this.zoneArc.mesh, this.needle, this.topBar, this.core, this.run, this.start]) o.visible = false;
    this.reflect(ui); if (lk === 'own') this.me.behead(); this.r.render(this.scene, this.cam);
  }

  // 鏡に映る部屋を、鏡の向こう側に置いたカメラから描く
  reflect() {
    const r = this.r; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = true; if (!this.glass.visible) return;
    const v = this.vc, p = this.cam.position; v.fov = this.cam.fov; v.aspect = this.cam.aspect; v.near = this.cam.near; v.far = 40; v.updateProjectionMatrix();
    v.position.set(p.x, p.y, 2 * WALL - p.z); v.up.copy(this.cam.up); v.lookAt(this.aim[0], this.aim[1], 2 * WALL - this.aim[2]); v.updateMatrixWorld(); v.matrixWorldInverse.copy(v.matrixWorld).invert();
    this.tm.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    const hide = [this.glass, ...this.bars, this.glow.mesh, this.guide.mesh, this.line.mesh, this.start, this.run, this.ring.mesh, this.zoneArc.mesh, this.needle, this.topBar, this.core, this.plumb, this.zone, this.rail, this.heel, this.dot, this.dot2].filter(o => o.visible);
    for (const o of hide) o.visible = false; this.bk.visible = true; r.setRenderTarget(this.rt); r.render(this.scene, v); r.setRenderTarget(null); this.bk.visible = false; for (const o of hide) o.visible = true;
  }

  // 先生。奥に立ち、支えが要る時に手を伸ばす
  coach(g, dt) {
    const on = g.near, back = g.level === 0, near = g.el === 'kick' ? clamp(g.hx - .02, -2.5, .2) : g.el === 'bridge' ? g.hip[0] - .12 : clamp(g.hx - .02, -2.5, g.up2 ? -.4 : back ? -.24 : -.7), away = g.level === 3 && !on, want = on ? near : away ? -1.45 : g.st === 'ready' ? -1.25 : clamp(g.hx - .6, -3, -1.15), wz = away ? -1.75 : -.66, wy = away ? -.3 : 0;
    this.coX = lerp(this.coX, want, 1 - Math.exp(-dt * (g.assistOn ? 9 : 2.5))); { const e = dt === 0 ? 1 : 1 - Math.exp(-dt * (on ? 9 : 2.5)); this.coZ = lerp(this.coZ, wz, e); this.coY = lerp(this.coY, wy, e); } if (dt === 0) this.coX = want;
    const k = g.assist * clamp(1.6 - Math.abs(this.coX - near) / .3); // 遠い時は手を伸ばさない
    const Y0 = this.coY - g.lv.h; this.co.mesh.position.y = Y0; const V = (x, y, z) => new T.Vector3(x, y, z);
    const br = Math.sin(g.t * 1.7) * .003, x = this.coX, z = this.coZ, b = k * .16, dip = k * clamp(.95 - g.hip[1] + Y0, 0, .55) * .75, mm = (a, b, t) => a.clone().lerp(b, t);
    const hip = V(x, .915 - dip, z - b * .6), ch = V(x, 1.385 - dip * 1.05 - b * .3 + br, z + b), o = { hip, ch, turn: this.turn = lerp(this.turn || 0, clamp((g.hx - x) * .9, -.65, .65), dt ? 1 - Math.exp(-dt * 5) : 1), lean: k * .35, hold: k, an: [], kn: [], sh: [], el: [], wr: [] };
    for (const e of [-1, 1]) {
      const an = V(x + .125 * e, .09, z + .01), h = V(x + .1 * e, hip.y, hip.z), bend = Math.sqrt(Math.max(0, this.co.lt ** 2 - (h.distanceTo(an) / 2) ** 2)); o.an.push(an); o.kn.push(V(x + .125 * e, (h.y + an.y) / 2, (h.z + an.z) / 2 + bend));
      const sh = V(x + .195 * e, ch.y - .005, ch.z + .02), idle = V(x + .265 * e, hip.y - .05, z + .07), hb = back && !['catch', 'air', 'support', 'push', 'lift', 'still', 'down'].includes(g.st) ? .1 : -.1, wr = mm(idle, V(g.hx + .1 * e, g.hip[1] + hb - Y0, -.15), k);
      const d = wr.distanceTo(sh), q = Math.sqrt(Math.max(0, .262 ** 2 - (d / 2) ** 2)); o.sh.push(sh); o.wr.push(wr); o.el.push(V((sh.x + wr.x) / 2 + q * .6 * e, (sh.y + wr.y) / 2 - q * .5 * k, (sh.z + wr.z) / 2 - q * .6 * (1 - k) - .004));
    }
    this.co.front(o);
    this.sh2.position.set(x + g.ox, this.coZ < -.9 ? -.29 : .006, z); this.sh2.scale.set(.34, .16, 1);
  }
}
