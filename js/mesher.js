import { BufferGeometry, BufferAttribute, DynamicDrawUsage } from '../vendor/three.min.js';

// 丸い筒をつないで体を作る。1人分が1回の描画で済むので、スマホでも軽い。
export class Mesher {
  constructor(seg, max = 9000) {
    this.k = seg; this.small = 5; this.pos = new Float32Array(max * 3); this.nor = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.aux = new Float32Array(max * 4); this.geo = new BufferGeometry(); this.idx = []; this.built = false; this.n = 0;
    this.cs = {};
    for (const k of [seg, this.small, 7]) this.cs[k] = Array.from({ length: k }, (_, i) => [Math.cos(i / k * 2 * Math.PI), Math.sin(i / k * 2 * Math.PI)]);
  }
  begin() { this.n = 0; }
  // pts: [x,y,z][]、ra: 前後の太さ、rb: 左右の太さ、cols: 輪ごとの色
  // k: 輪の角の数。指など小さい所は減らす
  tube(pts, ra, rb, cols, k = this.k) {
    const m = pts.length, cs = this.cs[k], base = this.n;
    const a = pts[0], z = pts[m - 1], dx = z[0] - a[0], dy = z[1] - a[1], dz = z[2] - a[2];
    const useX = Math.abs(dz) > 0.85 * Math.hypot(dx, dy, dz);
    let run = base * .37 % 5;
    for (let i = 0; i < m; i++) {
      if (i && !this.built) run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
      const p = pts[i], u = pts[Math.max(0, i - 1)], v = pts[Math.min(m - 1, i + 1)];
      let tx = v[0] - u[0], ty = v[1] - u[1], tz = v[2] - u[2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      let bx = useX ? 1 : 0, by = 0, bz = useX ? 0 : 1; const d = bx * tx + bz * tz; bx -= d * tx; by -= d * ty; bz -= d * tz;
      const bl = Math.hypot(bx, by, bz) || 1; bx /= bl; by /= bl; bz /= bl;
      const nx = by * tz - bz * ty, ny = bz * tx - bx * tz, nz = bx * ty - by * tx;
      const slope = (ra[Math.min(m - 1, i + 1)] - ra[Math.max(0, i - 1)]) / tl, c = cols[i];
      const A = ra[i], B = rb[i], ia = 1 / Math.max(A, .004), ib = 1 / Math.max(B, .004);
      for (let j = 0; j < k; j++) {
        const [co, si] = cs[j], o = this.n++ * 3, ca = co * A, sb = si * B;
        this.pos[o] = p[0] + nx * ca + bx * sb; this.pos[o + 1] = p[1] + ny * ca + by * sb; this.pos[o + 2] = p[2] + nz * ca + bz * sb;
        let na = co * ia, nb = si * ib; const q = Math.hypot(na, nb); na /= q; nb /= q;
        const X = nx * na + bx * nb - tx * slope, Y = ny * na + by * nb - ty * slope, Z = nz * na + bz * nb - tz * slope, l = Math.hypot(X, Y, Z) || 1;
        this.nor[o] = X / l; this.nor[o + 1] = Y / l; this.nor[o + 2] = Z / l;
        if (this.built) continue; const x = o / 3 * 4; this.aux[x] = run; this.aux[x + 1] = co; this.aux[x + 2] = si; this.aux[x + 3] = c.kind ?? 3;
        this.col[o] = c.r; this.col[o + 1] = c.g; this.col[o + 2] = c.b;
      }
    }
    if (!this.built) for (let i = 0; i < m - 1; i++) for (let j = 0; j < k; j++) {
      const j2 = (j + 1) % k, A = base + i * k + j, B = base + i * k + j2, C = A + k, D = B + k;
      this.idx.push(A, B, C, B, D, C);
    }
  }
  ball(c, up, ra, rb, h, col, n = 7, k = this.k) {
    const P = [], A = [], B = [], C = [];
    for (let i = 0; i <= n; i++) { const a = Math.PI * i / n, y = -Math.cos(a) * h, r = Math.sin(a); P.push([c[0] + up[0] * y, c[1] + up[1] * y, c[2] + (up[2] || 0) * y]); A.push(ra * r); B.push(rb * r); C.push(col); }
    this.tube(P, A, B, C, k);
  }
  end() {
    if (!this.built) {
      const cut = a => a.slice(0, this.n * 3);
      this.pos = cut(this.pos); this.nor = cut(this.nor); this.col = cut(this.col);
      for (const [n, a] of [['position', this.pos], ['normal', this.nor], ['color', this.col]]) { const b = new BufferAttribute(a, 3); b.setUsage(DynamicDrawUsage); this.geo.setAttribute(n, b); }
      this.geo.setAttribute('aux', new BufferAttribute(this.aux.slice(0, this.n * 4), 4)); this.geo.setIndex(this.idx); this.built = true;
    } else for (const n of ['position', 'normal']) this.geo.attributes[n].needsUpdate = true;
  }
}

// 折れ線の角を丸める。rs は各点の太さ。戻り値は [点, 太さ]
export function limb(js, rs, cut = .3) {
  const P = [], R = [], mixp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const push = (p, r) => { P.push(p); R.push(r); };
  push(js[0], 0); push(js[0], rs[0] * .7); push(mixp(js[0], js[1], .12), rs[0]);
  for (let i = 1; i < js.length - 1; i++) {
    const a = mixp(js[i], js[i - 1], cut), b = mixp(js[i], js[i + 1], cut), ra = rs[i] + (rs[i - 1] - rs[i]) * cut, rb = rs[i] + (rs[i + 1] - rs[i]) * cut;
    push(mixp(js[i - 1], js[i], .4), rs[i - 1] + (rs[i] - rs[i - 1]) * .3);
    for (let t = 0; t <= 1; t += .5) push(mixp(mixp(a, js[i], t), mixp(js[i], b, t), t), t < .5 ? ra + (rs[i] - ra) * t * 2 : rs[i] + (rb - rs[i]) * (t * 2 - 1));
  }
  const n = js.length - 1;
  push(mixp(js[n - 1], js[n], .6), rs[n] + (rs[n - 1] - rs[n]) * .45); push(js[n], rs[n]); push(js[n], 0);
  return [P, R];
}
