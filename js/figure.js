import * as T from '../vendor/three.min.js';
import { clamp, lerp, ease } from './body.js?v=11';

// 人の形。CC0 の人体データ（assets/*.bin）を、横から見た骨組みに合わせて動かす。
// 首も頭も1枚の皮膚でつながっているので、ずれない。
const D = Math.PI / 180, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const sub = (a, b) => V().subVectors(a, b), mixV = (a, b, t) => V().lerpVectors(a, b, t);
const xy = (p, z = 0) => V(p[0], p[1], z);

export async function load(name) {
  const u = `../assets/${name}`, get = async e => { const r = await fetch(new URL(`${u}.${e}?v=11`, import.meta.url)); if (!r.ok) throw new Error(`${name}.${e} ${r.status}`); return r; };
  const [bin, img] = await Promise.all([get('bin').then(r => r.arrayBuffer()), get('webp').then(r => r.blob()).then(picture)]);
  const hl = new DataView(bin).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, hl))), n = h.n; let o = 4 + hl;
  const take = (A, k) => { const a = new A(bin, o, k); o += a.byteLength; return a; };
  const p = take(Uint16Array, n * 3), nr = take(Int8Array, n * 3); o += (4 - (n * 9) % 4) % 4;
  const uv = take(Uint16Array, n * 2), si = take(Uint8Array, n * 4), sw = take(Uint8Array, n * 4), ix = take(Uint16Array, h.t * 3);
  const pos = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) pos[i] = h.min[i % 3] + p[i] / 65535 * (h.max[i % 3] - h.min[i % 3]);
  const g = new T.BufferGeometry(), at = (k, a, s, nm) => g.setAttribute(k, new T.BufferAttribute(a, s, nm));
  at('position', pos, 3); at('normal', new Int8Array(nr), 3, true); at('uv', new Uint16Array(uv), 2, true); at('skinIndex', new Uint8Array(si), 4); at('skinWeight', new Uint8Array(sw), 4, true); g.setIndex(new T.BufferAttribute(new Uint16Array(ix), 1));
  const t = new T.Texture(img); t.flipY = false; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
  return { h, g, t };
}
const picture = b => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(b); });

// 骨ごとの基準：場所 o と、左・上・前の向き
const frame = (up, front) => { const y = up.clone().normalize(), x = V().crossVectors(y, front).normalize(), z = V().crossVectors(x, y); return new T.Matrix4().makeBasis(x, y, z); };
const M = new T.Matrix4(), M2 = new T.Matrix4(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), S1 = V(1, 1, 1);

export class Figure {
  constructor(a, mat) {
    this.a = a; const { h } = a; this.ix = Object.fromEntries(h.bones.map((b, i) => [b, i]));
    this.bones = h.bones.map(() => { const b = new T.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; });
    this.sk = new T.Skeleton(this.bones, h.bones.map(() => new T.Matrix4())); this.mesh = this.body(mat);
    const j = this.j = Object.fromEntries(Object.entries(h.j).map(([k, p]) => [k, V(...p)])); this.node = h.node.map(p => V(...p)); this.rest = {};
    const F = V(0, 0, 1), U = V(0, 1, 0), set = (b, o, R) => { this.rest[b] = { o, i: R.clone().transpose(), q: new T.Quaternion().setFromRotationMatrix(R) }; };
    ['pel', 's1', 's2', 's3'].forEach((b, i) => set(b, this.node[i], frame(U, F)));
    const nk = sub(j.head, j.neck); set('neck', this.node[4], frame(U, F)); set('head', j.head, frame(U, F)); this.nl = nk.length();
    for (const s of ['L', 'R']) {
      const k = s === 'L' ? 1 : -1, p = n => V(j[n].x * k, j[n].y, j[n].z), b = n => `${n}.${s}`;
      // 腕は「ひじの曲がる軸」、脚は「ひざの曲がる軸」を基準にする
      const ua = sub(p('el'), p('sh')), fa = sub(p('wr'), p('el')), ax = V().crossVectors(fa, ua).normalize(), front = V().crossVectors(ax, ua.clone().negate()).normalize().negate();
      const fr = front.z < 0 ? front.negate() : front;
      this.lu = ua.length(); this.lf = fa.length(); this.lt = p('hip').distanceTo(p('knee')); this.ls = p('knee').distanceTo(p('ankle')); this.toe = p('ankle').distanceTo(p('toe'));
      set(b('clav'), p('clav'), frame(U, F)); set(b('shH'), p('sh'), frame(ua.clone().negate(), fr)); set(b('uarm'), p('sh'), frame(ua.clone().negate(), fr));
      const hd = sub(p('kn3'), p('wr')).normalize(), across = sub(p('kn2'), p('kn5')).normalize(), palm = V().crossVectors(hd, across).normalize().multiplyScalar(k); // 手のひらの向き
      const ffr = V().crossVectors(across, hd).normalize(); // 前腕も同じ考えで、親指側を前とみなす
      const f2 = fr.clone().addScaledVector(fa.clone().normalize(), -fr.dot(fa.clone().normalize())).normalize();
      set(b('elH'), p('el'), frame(fa.clone().negate(), f2)); set(b('farm'), p('el'), frame(fa.clone().negate(), f2)); set(b('wrH'), p('wr'), frame(fa.clone().negate(), f2));
      set(b('hand'), p('wr'), frame(hd.clone().negate(), palm)); set(b('fing'), p('kn3'), frame(hd.clone().negate(), palm)); set(b('tips'), p('tip'), frame(hd.clone().negate(), palm)); set(b('thumb'), p('th'), frame(hd.clone().negate(), palm));
      this.kn = p('wr').distanceTo(p('kn3')); this.tl = p('kn3').distanceTo(p('tip')); this[s] = { th: sub(p('th'), p('wr')).applyMatrix4(frame(hd.clone().negate(), palm).transpose()), tip: sub(p('tip'), p('kn3')).applyMatrix4(frame(hd.clone().negate(), palm).transpose()) };
      const tv = sub(p('hip'), p('knee')), sv = sub(p('knee'), p('ankle')), out = V(j.toe.x - j.ankle.x, 0, j.toe.z - j.ankle.z).normalize(); out.x *= k;
      set(b('hipH'), p('hip'), frame(tv, F)); set(b('thigh'), p('hip'), frame(tv, F)); set(b('knH'), p('knee'), frame(sv, F)); set(b('shin'), p('knee'), frame(sv, F));
      set(b('foot'), p('ankle'), frame(U, out)); set(b('toe'), p('toe'), frame(U, out)); this.tz = Math.hypot(j.toe.x - j.ankle.x, j.toe.z - j.ankle.z); this.ty = j.toe.y - j.ankle.y;
    }
  }
  body(mat) { const m = new T.SkinnedMesh(this.a.g, mat); m.bindMode = 'detached'; m.bind(this.sk, new T.Matrix4()); m.frustumCulled = false; return m; }
  // 骨 b を、場所 o、向き q に置く。s は長さの伸び
  put(b, o, q, s = 1) {
    const r = this.rest[b], m = this.bones[this.ix[b]].matrixWorld; m.makeRotationFromQuaternion(q); if (s !== 1) m.scale(S1.set(1, s, 1));
    m.multiply(r.i); m.multiply(M.makeTranslation(-r.o.x, -r.o.y, -r.o.z)); m.premultiply(M.makeTranslation(o.x, o.y, o.z));
  }
  static q(up, front) { return new T.Quaternion().setFromRotationMatrix(frame(up, front)); }

  // f: 体の向き(前)。sp: 背骨5点、T0,T1: 骨盤と胸の上向き
  spine(sp, ups, f, neckUp, headUp, headF, neckP) {
    const L = i => sp[i].distanceTo(sp[i + 1]) / this.node[i].distanceTo(this.node[i + 1]);
    for (let i = 0; i < 4; i++) this.put(['pel', 's1', 's2', 's3'][i], sp[i], Figure.q(ups[i], f[i]), L(i));
    const nq = Figure.q(neckUp, headF); this.put('neck', sp[4], nq);
    const o = sub(this.j.head, this.node[4]).applyQuaternion(nq).add(sp[4]); this.put('head', o, Figure.q(headUp, headF)); return o;
  }
  // 脚。h 股、k 膝、a 足首（V）、f 膝の前の向き、pq 骨盤の向き、fq 足の向き、tb つま先の曲げ(度)
  leg(s, h, k, a, f, pq, fq, tb) {
    const b = n => `${n}.${s}`, tq = Figure.q(sub(h, k), f), f2 = V().crossVectors(V(1, 0, 0).applyQuaternion(tq), sub(k, a)).normalize(), sq = Figure.q(sub(k, a), f2), st = h.distanceTo(k) / this.lt, ss = k.distanceTo(a) / this.ls;
    this.put(b('hipH'), h, q1.copy(pq).slerp(tq, .5), 1); this.put(b('thigh'), h, tq, st); this.put(b('knH'), k, q1.copy(tq).slerp(sq, .5)); this.put(b('shin'), k, sq, ss);
    this.put(b('foot'), a, fq); const o = V(0, this.ty, this.tz).applyQuaternion(fq).add(a); this.put(b('toe'), o, q1.copy(fq).multiply(q2.setFromAxisAngle(V(1, 0, 0), -tb * D)));
  }
  // 腕。s0 肩、e 肘、w 手首、f 腕の前の向き、cq 胸の向き、half 肩の半分の向き、hq 手の向き、cu 指の曲げ
  arm(s, s0, e, w, f, half, hq, cu, cq, lift = 0) {
    const b = n => `${n}.${s}`, uq = Figure.q(sub(s0, e), f), f2 = V().crossVectors(V(1, 0, 0).applyQuaternion(uq), sub(e, w)).normalize(), fq = Figure.q(sub(e, w), f2), k = s === 'L' ? 1 : -1;
    const co = V(this.j.clav.x * k, this.j.clav.y, this.j.clav.z).sub(this.node[3]).applyQuaternion(cq).add(this.sp3); this.put(b('clav'), co, q1.copy(cq).multiply(q2.setFromAxisAngle(V(0, 0, 1), k * lift * D)));
    this.put(b('shH'), s0, half || q1.copy(cq).multiply(q2.setFromAxisAngle(V(0, 0, 1), k * 20 * D)).slerp(uq, .5)); this.put(b('uarm'), s0, uq, s0.distanceTo(e) / this.lu);
    this.put(b('elH'), e, q1.copy(uq).slerp(fq, .5)); this.put(b('farm'), e, fq, e.distanceTo(w) / this.lf);
    this.put(b('wrH'), w, q1.copy(fq).slerp(hq, .5)); this.put(b('hand'), w, hq);
    const bend = d => q2.setFromAxisAngle(V(1, 0, 0), -d * D), fgq = hq.clone().multiply(bend(cu)), o = V(0, -this.kn, 0).applyQuaternion(hq).add(w); this.put(b('fing'), o, fgq);
    const o2 = this[s].tip.clone().applyQuaternion(fgq).add(o); this.put(b('tips'), o2, fgq.clone().multiply(bend(cu * .8))); this.put(b('thumb'), this[s].th.clone().applyQuaternion(hq).add(w), hq);
  }
  // 本人の目線の時は、自分の頭と首を描かない
  behead() { const a = this.bones[this.ix.s3].matrixWorld; for (const b of ['head', 'neck']) this.bones[this.ix[b]].matrixWorld.copy(a).scale(S1.set(1e-4, 1e-4, 1e-4)).setPosition(this.sp3.x, this.sp3.y, this.sp3.z); this.sk.update(); }
  done(M0) { if (M0) { for (const b of this.bones) b.matrixWorld.premultiply(M0); this.sp3 = this.sp3.clone().applyMatrix4(M0); } }

  // 主人公。横から見た骨組み j（+x が前）に合わせる
  side(j, g) {
    const Q = g.q, sp = j.sp.map(p => xy(p)), an = i => Q[0] + Q[1] * i / 3, up = a => V(Math.cos((a + 90) * D), Math.sin((a + 90) * D)), fw = a => V(Math.cos(a * D), Math.sin(a * D)), Z = V(0, 0, 1);
    const w3 = g.tw, tm = this.tm = w3 ? new T.Matrix4().makeTranslation(w3.x, w3.y || 0, 0).multiply(new T.Matrix4().makeRotationAxis(w3.v ? V(0, 1, 0) : V(Math.cos(w3.d * D), Math.sin(w3.d * D), 0), w3.a * D)).multiply(new T.Matrix4().makeTranslation(-w3.x, -(w3.y || 0), 0)) : null, inv = tm && g.hw ? tm.clone().invert() : null;
    this.sp3 = sp[3]; const T1 = j.T, ha = T1 + Q[6];
    this.spine(sp, [0, 1, 2, 3].map(i => up(an(i))), [0, 1, 2, 3].map(i => fw(an(i))), up(T1 + Q[6] * .45), up(ha), fw(ha));
    const pq = Figure.q(up(an(0)), fw(an(0))), cq = Figure.q(up(T1), fw(T1)), low = clamp((.34 - j.an[1] + (g.gy ? g.gy(j.an[0]) : 0)) / .12), fd = ((j.fd + 180) % 360 + 360) % 360 - 180, tb = clamp(-fd, 0, 58) * low * .9;
    const fq = Figure.q(up(j.fd), fw(j.fd)), A = Q[4], arm = j.arm - Q[5], ab = lerp(j.arm, 360, g.flat), lift = clamp((A - 70) / 110) * 26, hug = g.st === 'flip' && g.fl ? g.fl.c : 0; // 抱える時は、手をすねに寄せる
    for (const [s, e] of [['L', -1], ['R', 1]]) {
      const w = .098 * e, sa = an(0) - 90 + Q[2]; let sl = (g.split || 0) * e;
      if (sl || g.spread) { // 脚を前後、左右に開く
        const so = Math.sin((g.spread || 0) * D) * e, co = Math.cos((g.spread || 0) * D), h0 = xy(j.sp[0], w), leg = (o, a, l) => o.clone().add(V(Math.cos(a * D) * co * l, Math.sin(a * D) * co * l, so * l)), k0 = leg(h0, sa + sl, .42), a0 = leg(k0, sa + sl - Q[3], .42);
        this.leg(s, h0, k0, a0, fw(sa + sl + 90), pq, Figure.q(up(j.fd + sl), fw(j.fd + sl)), 0);
      } else this.leg(s, xy(j.sp[0], w), xy(j.kn, .1 * e), xy(j.an, .098 * e), fw(sa + 90), pq, fq, tb);
      const s0 = xy(j.sh, .178 * e).addScaledVector(up(T1), lift * .0008 - .012), el = xy(j.el, .2 * e), wr = xy(j.wr, lerp(.178, .135, hug) * e); wr.y -= .006 * g.flat;
      if (g.hw) { // ロンダート：手を、床の1と2の場所に着けたままにする
        const hp = g.hands?.[(e + 1) / 2] || [e * .2, 0, 0], hk = g.hw * (hp[3] ?? 1), to = V(g.lx + hp[0], .04, hp[2]); if (inv) to.applyMatrix4(inv); wr.lerp(to, ease(hk)); const d = Math.min(.5, s0.distanceTo(wr)), m = mixV(s0, wr, .5), q = Math.sqrt(Math.max(0, .26 ** 2 - (d / 2) ** 2)); m.add(V(0, 0, e * q)); el.lerp(m, ease(hk)); }
      // 肩の半分の向きは、腕を上げた角度の半分。真上まで上げても裏返らない
      const hf = Figure.q(V(Math.cos((T1 + 90 + A / 2) * D), Math.sin((T1 + 90 + A / 2) * D), e * .3), fw(T1 + A / 2));
      const d = fw(ab + 5 * g.flat).negate(), fl = g.flat, palm = V(Math.sin(ab * D) * (1 - fl), -Math.cos(ab * D) * (1 - fl) - fl * .98, 0), side = V(0, 0, -e * (1 - fl) * clamp(1 - A / 90)); // 下ろした腕は手のひらが内側
      this.arm(s, s0, el, wr, fw(arm + 90), hf, Figure.q(d, palm.add(side).lerp(V(0, 0, -e), hug * .75).normalize()), lerp(8, -11, fl) + hug * 34, cq, lift);
    }
    this.done(tm);
  }

  // 先生。正面(+z)を向いて立つ
  front(o) {
    const { hip, ch, turn, lean, an, kn, sh, el, wr, hold } = o, up = sub(ch, hip).normalize(), f = V(0, 0, 1), sp = [0, 1, 2, 3, 4].map(i => mixV(hip, ch, i / 4)); this.sp3 = sp[3];
    const hf = V(Math.sin(turn), -lean, Math.cos(turn)).normalize(), nf = V(Math.sin(turn * .5), 0, Math.cos(turn * .5)); this.spine(sp, Array(4).fill(up), Array(4).fill(f), mixV(up, V(0, 1, 0), .5), V(0, 1, 0).addScaledVector(hf, -hf.y).normalize(), hf);
    const pq = Figure.q(up, f);
    for (const [s, e, i] of [['L', 1, 1], ['R', -1, 0]]) {
      const out = V(.16 * e, 0, 1).normalize(); this.leg(s, V(hip.x + .1 * e, hip.y, hip.z), kn[i], an[i], out, pq, Figure.q(V(0, 1, 0), out), 0);
      const d = sub(el[i], wr[i]).normalize(), pm = mixV(V(-e, 0, .15), V(0, 1, .2), hold).normalize(), hd = mixV(d, V(e * .25, -.1, -1).normalize(), hold).normalize(), s0 = sh[i], ed = sub(s0, el[i]).normalize();
      const af = V().crossVectors(sub(s0, el[i]), sub(wr[i], el[i])); const hinge = af.length() > .004 ? V().crossVectors(af, ed).normalize() : f; const fr = hinge.dot(sub(wr[i], el[i])) > 0 ? hinge : hinge.negate();
      this.arm(s, s0, el[i], wr[i], fr, null, Figure.q(hd, pm), lerp(16, 8, hold), pq, 0);
    }
    this.done();
  }
}

// 肌、髪、布、目を1枚の絵で描く。質感は絵の場所で決める
export function skinMat(map) {
  const m = new T.MeshLambertMaterial({ map, alphaTest: .42, side: T.DoubleSide }); m.alphaToCoverage = true; m.shadowSide = T.DoubleSide;
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 V = normalize(vViewPosition), S = directionalLights[0].direction, H = normalize(V + S);
      float right = step(.499, vMapUv.x), eye = step(.925, vMapUv.x) * step(.155, vMapUv.y) * step(vMapUv.y, .302), hairy = step(.74, vMapUv.x) * step(.545, vMapUv.y), skin = right * (1. - eye) * (1. - hairy), cloth = 1. - right;
      float nl = dot(normal, S), nh = max(dot(normal, H), 0.), fr = pow(1. - clamp(abs(dot(normal, V)), 0., 1.), 3.);
      outgoingLight += skin * diffuseColor.rgb * vec3(.3, .07, .03) * smoothstep(-.35, .1, nl) * (1. - smoothstep(.1, .55, nl));
      outgoingLight += skin * vec3(1., .94, .88) * (.055 * pow(nh, 18.) + .06 * fr);
      outgoingLight += hairy * vec3(1., .88, .76) * .07 * pow(nh, 20.);
      outgoingLight += eye * .6 * pow(nh, 220.);
      outgoingLight += cloth * (diffuseColor.rgb * .4 + .05) * fr;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'figure'; return m;
}
