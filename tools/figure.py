# 人の形（assets/me.bin, kid.bin, old.bin, coach.bin と、それぞれの .webp）を作る道具。遊ぶ時には使わない。
# 使い方: python3 -I tools/figure.py <makehuman の data フォルダ> <targets.npz> <CC0 素材集を開いたフォルダ> <出力先>
# 使う素材は、MakeHuman の CC0 のデータだけ（CREDITS.md を参照）。
import sys, json, struct
import numpy as np
from PIL import Image

DATA, NPZ, PACK, OUT = sys.argv[1:5]
Z = np.load(NPZ)

# ---- 読みこみ
def obj(path):
    v, vt, faces, g = [], [], [], ''
    for l in open(path, encoding='utf8'):
        p = l.split()
        if not p: continue
        if p[0] == 'v': v.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': vt.append([float(x) for x in p[1:3]])
        elif p[0] == 'g': g = p[1]
        elif p[0] == 'f': faces.append((g, [tuple(int(i) - 1 for i in q.split('/')[:2]) for q in p[1:]]))
    return np.array(v), np.array(vt), faces

def clo(path):
    ref, w, off, dele, scale, mode = [], [], [], set(), {}, ''
    for l in open(path, encoding='utf8'):
        p = l.split()
        if not p or p[0][0] == '#': continue
        if p[0] in ('x_scale', 'y_scale', 'z_scale'): scale[p[0][0]] = (int(p[1]), int(p[2]), float(p[3])); continue
        if p[0] == 'verts': mode = 'v'; continue
        if p[0] == 'delete_verts': mode = 'd'; continue
        if mode == 'v' and p[0].lstrip('-').isdigit():
            if len(p) == 1: ref.append([int(p[0])] * 3); w.append([1, 0, 0]); off.append([0, 0, 0])
            else: ref.append([int(x) for x in p[:3]]); w.append([float(x) for x in p[3:6]]); off.append([float(x) for x in p[6:9]])
        elif mode == 'd':
            i = 0
            while i < len(p):
                if i + 2 < len(p) and p[i + 1] == '-': dele.update(range(int(p[i]), int(p[i + 2]) + 1)); i += 3
                else: dele.add(int(p[i])); i += 1
    return np.array(ref), np.array(w), np.array(off), dele, scale

BASE, BUV, BF = obj(DATA + '/3dobjs/base.obj')
RIG = json.load(open(DATA + '/rigs/default.mhskel')); WT = json.load(open(DATA + '/rigs/default_weights.mhw'))['weights']

# ---- 骨。似た骨はまとめ、曲がる所には半分だけ回る骨を足して、つぶれを防ぐ
SIDE = ['clav', 'shH', 'uarm', 'elH', 'farm', 'wrH', 'hand', 'fing', 'tips', 'thumb', 'hipH', 'thigh', 'knH', 'shin', 'foot', 'toe']
BONES = ['pel', 's1', 's2', 's3', 'neck', 'head'] + [s + '.' + d for d in 'LR' for s in SIDE]
IX = {b: i for i, b in enumerate(BONES)}
def group(b):
    n, _, d = b.partition('.'); d = '.' + d if d else ''
    if n.startswith(('root', 'spine', 'pelvis', 'breast')): return 'torso'
    if n.startswith('neck'): return 'neck'
    for a, g in (('clavicle', 'clav'), ('shoulder', 'clav'), ('upperarm', 'uarm'), ('lowerarm', 'farm'), ('wrist', 'hand'), ('metacarpal', 'hand'), ('finger1', 'thumb'), ('upperleg', 'thigh'), ('lowerleg', 'shin'), ('foot', 'foot'), ('toe', 'toe')):
        if n.startswith(a): return g + d
    if n.startswith('finger'): return ('fing' if n.endswith('-1') else 'tips') + d
    return 'head'

def build(name, macro, parts, layout, tone, seed):
    v = BASE.copy()
    for t, k in macro:
        i = Z[f'targets/{t}.index']; v[i] += Z[f'targets/{t}.vector'] * (.001 * k)
    J = {n: v[ids].mean(0) for n, ids in RIG['joints'].items()}; jt = lambda b, e='head': J[f'{b}____{e}']
    hips = (jt('upperleg01.L') + jt('upperleg01.R')) / 2; body = [f for g, f in BF if g == 'body']; used = sorted({i for f in body for i, _ in f})
    foot = v[used, 1].min(); k = 0.92 / (hips[1] - foot)
    fit = lambda p: (p - [0, foot, hips[2]]) * k
    n = len(v); G = {}
    for b, l in WT.items():
        a = G.setdefault(group(b), np.zeros(n))
        for i, w in l: a[i] += w
    P = fit(v); J = {a: fit(b) for a, b in J.items()}
    sh = (jt('upperarm01.L') + jt('upperarm01.R')) / 2
    # 背骨の5つの節。股関節の中心から肩の少し後ろまで
    node = [np.array([0, .92 + (sh[1] - .92) * i / 4, (sh[2] - .03) * i / 4]) for i in range(5)]
    W = np.zeros((n, len(BONES))); h = (P[:, 1] - .92) / (node[1][1] - .92) - .5
    lo = np.clip(np.floor(h), 0, 2); f = np.clip(h - lo, 0, 1); f = f * f * (3 - 2 * f)
    for i in range(3): m = lo == i; W[m, i] += (G['torso'] * (1 - f))[m]; W[m, i + 1] += (G['torso'] * f)[m]
    for g, a in G.items():
        if g != 'torso': W[:, IX[g]] += a
    for d in '.L', '.R':
        a, b = jt('lowerarm01' + d), jt('wrist' + d); t = np.clip(((P - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1); w = W[:, IX['farm' + d]].copy(); W[:, IX['farm' + d]] = w * (1 - t); W[:, IX['wrH' + d]] = w * t
        for A, B, H in ((['pel', 's1', 's2', 's3', 'clav' + d], 'uarm' + d, 'shH' + d), (['uarm' + d], 'farm' + d, 'elH' + d), (['pel', 's1'], 'thigh' + d, 'hipH' + d), (['thigh' + d], 'shin' + d, 'knH' + d)):
            A = [IX[x] for x in A]; s = W[:, A].sum(1); m = np.minimum(s, W[:, IX[B]]); W[:, IX[H]] += 2 * m; W[:, A] *= (1 - m / np.maximum(s, 1e-9))[:, None]; W[:, IX[B]] -= m
    W /= np.maximum(W.sum(1), 1e-9)[:, None]
    # ---- 部品を1つの形に
    dele, solid = set(), []
    for p in parts:
        if 'clo' in p: c = clo(f"{PACK}/{p['clo']}.mhclo"); p['c'] = c; dele |= c[3] if p.get('hide', 1) else set()
    # 袖の中の腕は消して、布から肌が出ないようにする
    c = next(p['c'] for p in parts if p.get('clo', '').startswith('clothes/male')); cp = fit((v[c[0]] * c[1][:, :, None]).sum(1)); a0, a1 = jt('upperarm01.L'), jt('lowerarm01.L'); ax = (a1 - a0) / np.linalg.norm(a1 - a0)
    along = lambda q: (q * [1, 1, 1] - a0) @ ax; m = (cp[:, 0] > a0[0]) & (cp[:, 1] > 1.1); cuff = along(cp[m]).max(); ab = np.abs(P) * [1, 1, 0] + P * [0, 0, 1]; tt = along(ab); arm = set(np.nonzero((tt < cuff - .018) & (ab[:, 0] > .118) & (P[:, 1] > 1.15) & (P[:, 1] < a0[1] + .2))[0]) if name else set(); print('cuff', cuff)
    pos, nor, uvs, wei, tri = [], [], [], [], []
    size = np.array([2048, 1024])
    atlas = np.zeros((1024, 2048, 4), np.float32)
    for p in parts:
        if 'clo' in p:
            ref, w, off, _, sc = p['c']; o, uv, fs = obj(f"{PACK}/{p['clo']}.obj"); s = np.array([abs(v[sc[a][0]][i] - v[sc[a][1]][i]) / sc[a][2] if a in sc else 1 for i, a in enumerate('xyz')])
            q = fit((v[ref] * w[:, :, None]).sum(1) + off * s); qw = (W[ref] * w[:, :, None]).sum(1); qw = np.maximum(qw, 0); qw /= qw.sum(1)[:, None]
            if p.get('rigid'): qw[:] = 0; qw[:, IX['head']] = 1
            fs = [f for _, f in fs]
            if 'eyes/' in p['clo']: # 透明な角膜の面は使わない
                al = np.asarray(Image.open(f"{PACK}/{p['tex']}").convert('RGBA'))[..., 3]; E = al.shape[0]; fs = [f for f in fs if al[min(E - 1, int((1 - np.mean([uv[t][1] for _, t in f])) * E)), min(E - 1, int(np.mean([uv[t][0] for _, t in f]) * E))] > 128]
        else: q, qw, uv = P, W, BUV; fs = [f for f in body if not all(i in dele for i, _ in f) and not any(i in arm for i, _ in f)]
        if 'fix' in p: q = p['fix'](q, qw)
        nn = np.zeros_like(q)
        for f in (body if 'clo' not in p else fs):
            a = [q[i] for i, _ in f]; c = np.cross(a[2] - a[0], a[-1] - a[1]) if len(a) == 4 else np.cross(a[1] - a[0], a[2] - a[0])
            for i, _ in f: nn[i] += c
        nn /= np.maximum(np.linalg.norm(nn, axis=1), 1e-12)[:, None]
        # 絵の置き場所
        img = p['img'](Image.open(f"{PACK}/{p['tex']}").convert('RGBA')); H = img.shape[0]; X = img.shape[1]
        rects = p['rects']
        for (sx0, sy0, sx1, sy1), (dx0, dy0, dx1, dy1) in rects:
            if 'img2' in p and dx0 > 1100: img = p['img2'](Image.open(f"{PACK}/{p['tex']}").convert('RGBA'))
            cut = img[int(sy0 * H):int(sy1 * H), int(sx0 * X):int(sx1 * X)]; pre = cut.copy(); pre[..., :3] *= pre[..., 3:] ; pm = Image.fromarray((pre[..., 3] * 255).astype(np.uint8))
            ch = [np.asarray(Image.fromarray(cut[..., c]).resize((dx1 - dx0, dy1 - dy0), Image.LANCZOS)) for c in range(4)]
            atlas[dy0:dy1, dx0:dx1] = np.stack(ch, -1)
        seen = {}
        for f in fs:
            c = np.array([uv[t] for _, t in f]); c[:, 1] = 1 - c[:, 1]; mid = c.mean(0)
            r = next((r for r in rects if (c[:, 0] >= r[0][0] - .003).all() and (c[:, 0] <= r[0][2] + .003).all() and (c[:, 1] >= r[0][1] - .003).all() and (c[:, 1] <= r[0][3] + .003).all()), None)
            if r is None: continue
            s, d = r; ids = []
            for (i, t), (a, b) in zip(f, c):
                key = (i, t, id(r))
                if key not in seen:
                    seen[key] = len(pos); pos.append(q[i]); nor.append(nn[i]); wei.append(qw[i])
                    e = 1.5; a = np.clip(d[0] + (a - s[0]) / (s[2] - s[0]) * (d[2] - d[0]), d[0] + e, d[2] - e); b = np.clip(d[1] + (b - s[1]) / (s[3] - s[1]) * (d[3] - d[1]), d[1] + e, d[3] - e); uvs.append([a / 2048, b / 1024])
                ids.append(seen[key])
            tri.append(ids[:3])
            if len(ids) == 4: tri.append([ids[0], ids[2], ids[3]])
        print(name, p.get('clo', 'body'), len(seen), 'verts')
    pos, nor, uvs, wei, tri = map(np.array, (pos, nor, uvs, wei, tri))
    from PIL import ImageDraw, ImageFilter
    mk = Image.new('L', (2048, 1024)); dr = ImageDraw.Draw(mk)
    for t in tri: dr.polygon([tuple(uvs[i] * [2048, 1024]) for i in t], fill=255, outline=255)
    keep = np.asarray(mk.filter(ImageFilter.MaxFilter(3))) > 0; sk = np.zeros((1024, 2048), bool)
    for _, (a, b, c, d) in SK: sk[b:d, a:c] = True
    atlas[sk & ~keep] = [*np.median(atlas[sk & keep][:, :3], 0), 1]; cl = np.zeros_like(sk); cl[:, :1020] = True; row = np.arange(1024)[:, None]; atlas[cl & ~keep & (row > 432)] = atlas[cl & keep & (row > 500) & (np.arange(2048) < 790)].mean(0); atlas[cl & ~keep & (row <= 432)] = np.median(atlas[cl & keep & (row < 400)], 0)
    top = np.argsort(-wei, 1)[:, :4]; tw = np.take_along_axis(wei, top, 1); tw /= tw.sum(1)[:, None]; tq = np.round(tw * 255).astype(int); tq[:, 0] += 255 - tq.sum(1)
    # 見えない三角をまとめて描く順を整える（GPUのキャッシュに乗りやすいよう、部品ごとの並びのまま）
    mn, mx = pos.min(0), pos.max(0)
    with open(f'{OUT}/{name}.bin', 'wb') as o:
        joints = {'hip': jt('upperleg01.L'), 'knee': jt('lowerleg01.L'), 'ankle': jt('foot.L'), 'toe': jt('toe2-1.L'), 'clav': jt('clavicle.L'), 'sh': jt('upperarm01.L'), 'el': jt('lowerarm01.L'), 'wr': jt('wrist.L'), 'kn2': jt('finger2-1.L'), 'kn3': jt('finger3-1.L'), 'kn5': jt('finger5-1.L'), 'tip': jt('finger3-2.L'), 'th': jt('finger1-1.L'), 'th2': jt('finger1-2.L'), 'neck': jt('neck01'), 'head': jt('head')}
        head = {'n': len(pos), 't': len(tri), 'min': mn.round(5).tolist(), 'max': mx.round(5).tolist(), 'bones': BONES, 'node': [x.round(5).tolist() for x in node], 'j': {a: b.round(5).tolist() for a, b in joints.items()}}
        js = json.dumps(head, separators=(',', ':')).encode(); js += b' ' * (-(len(js) + 4) % 4); o.write(struct.pack('<I', len(js)) + js)
        o.write(np.round((pos - mn) / (mx - mn) * 65535).astype('<u2').tobytes()); o.write(np.round(nor * 127).astype('i1').tobytes() ); o.write(b'\0' * (-(len(pos) * 9) % 4))
        o.write(np.round(uvs * 65535).astype('<u2').tobytes()); o.write(top.astype('u1').tobytes()); o.write(tq.astype('u1').tobytes()); o.write(tri.astype('<u2').tobytes())
    im = Image.fromarray((np.clip(atlas, 0, 1) * 255).astype(np.uint8)); im.save(f'{OUT}/{name}.webp', quality=84, alpha_quality=80, method=6, exact=True)
    print(name, 'k', round(k, 4), 'height', round(mx[1], 3), len(pos), len(tri), {a: np.round(b, 3).tolist() for a, b in joints.items()}, [round(x[1], 3) for x in node])

# ---- 絵の下ごしらえ
def arr(im): return np.asarray(im).astype(np.float32) / 255
def blur(a, r):
    from PIL import ImageFilter
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
def plain(gain=(1, 1, 1), gamma=1):
    def f(im): a = arr(im); a[..., :3] = np.clip(a[..., :3] ** gamma * gain, 0, 1); a[..., 3] = 1; return a
    return f
def iris(im): a = arr(im); l = a[..., :3].mean(-1, keepdims=True); r = a[..., :1] > a[..., 1:2] * 1.6; a[..., :3] = np.where(r, np.clip(l * [2.1, 1.35, .95], 0, 1), np.clip(a[..., :3] * 1.22, 0, 1)); a[..., 3] = 1; return a
def hair(col, k=1.6, base=.35, AL=1):
    def f(im):
        a = arr(im); im_a = a[..., 3].copy(); l = a[..., :3].mean(-1); m = a[..., 3] > .5; l = l / l[m].mean(); a[..., 3] = np.clip(a[..., 3] * AL, 0, 1); al = a[..., 3]
        a[..., :3] = np.clip(np.array(col) * (base + (1 - base) * l[..., None] ** k), 0, 1); w = np.clip((im_a - .55) / .35, 0, 1)[..., None]; a[..., :3] = a[..., :3] * w + np.array(col) * .8 * (1 - w); return a
    return f
# 布の色を塗り直す。しわと影は残し、元の柄は消す
def cloth(ao, nm, top, pants, trim, keep):
    def f(im):
        a = arr(im); H, X = a.shape[:2]; y, x = np.mgrid[0:H, 0:X] / H; o = arr(Image.open(f'{PACK}/{ao}').convert('L').resize((X, H)))
        shirt = y < .426
        l = a[..., :3].mean(-1); fine = l - blur(l, 14)
        out = np.ones_like(a); wide = blur(l, 60)
        pl = np.clip(1 + (fine * 1.1 + (l - wide) * .25) * keep, .72, 1.25)
        n = np.random.default_rng(3).normal(0, .012, (H, X)).astype(np.float32)
        N = blur(arr(Image.open(f'{PACK}/{nm}').convert('RGB').resize((X, H))), 3) * 2 - 1; fold = np.clip(N[..., 1] * .75 + N[..., 0] * .2, -.3, .3)
        for m, c, t in ((shirt, top, 1 + fold), (~shirt, pants, pl + fold * .7)): out[m, :3] = (np.array(c) * (t + n)[..., None])[m]
        for (x0, y0, x1, y1, c) in trim: m = (x > x0) & (x < x1) & (y > y0) & (y < y1); out[m, :3] = np.array(c)
        s = np.where(y > .5, np.clip(o * 1.05, .62, 1), np.clip(.35 + .65 * o, .5, 1)); s = np.where((y > .4) & (y < .55), .9, s); out[..., :3] *= s[..., None]; return out
    return f

FULL = (0, 0, 1, 1)
def layout(hairuv): return
SK = [((.63, .175, 1, .875), (1024, 0, 1516, 930)), ((0, .81, .77, 1), (1520, 0, 2048, 160)), ((0, 0, .77, .81), (1520, 164, 1896, 556))]
EYE, BRW, LSH, HAI = (1900, 164, 2044, 308), (1900, 312, 2044, 424), (1900, 428, 2044, 556), (1520, 560, 2048, 1024)
CL = (0, 0, 1020, 1020)
rgb = lambda h: tuple((int(h[i:i + 2], 16) / 255) for i in (0, 2, 4))
def person(skin, eye, brow, hairn, hc, suit, cf, shoes=None):
    def face(im):
        a = plain(skin[1])(im); y, x = np.mgrid[0:a.shape[0], 0:a.shape[1]] / a.shape[0]; k = np.clip((.795 - x - .05 * np.abs(y - .52) / .2) / .05, 0, 1) * (x > .63) * (y > .262) * (y < .88); a[..., :3] = a[..., :3] * (1 - k[..., None] * .85) + np.array(hc) * .8 * k[..., None] * .85; return a
    L = [{'tex': skin[0], 'img': face, 'img2': plain(skin[1]), 'rects': SK},
         {'clo': 'eyes/low-poly/low-poly', 'tex': 'eyes/materials/brown_eye.png', 'img': iris, 'rects': [(FULL, EYE)], 'rigid': 1},
         {'clo': f'eyebrows/{brow}/{brow}', 'tex': f'eyebrows/{brow}/{brow}.png', 'img': hair(hc, 1, 1, 1.7), 'rects': [(FULL, BRW)], 'rigid': 1},
         {'clo': 'eyelashes/eyelashes01/eyelashes01', 'tex': 'eyelashes/eyelashes01/eyelashes01.png', 'img': hair((.06, .04, .04), 1, 1, 1.6), 'rects': [(FULL, LSH)], 'rigid': 1},
         {'clo': f'hair/{hairn}/{hairn}', 'tex': f'hair/{hairn}/{hairn}_diffuse.png', 'img': hair(hc), 'rects': [(FULL, HAI)], 'rigid': 1, 'hide': 0},
         {'clo': f'clothes/{suit}/{suit}', 'tex': f'clothes/{suit}/{suit}_diffuse.png', 'img': cf, 'rects': [(FULL, CL)]}]
    if shoes: L.append(shoes)
    return L

M = 'macrodetails/'
FACE = [(f'expression/units/asian/{a}', k) for a, k in (('eye-left-opened-up', .35), ('eye-right-opened-up', .35), ('mouth-corner-puller', .3), ('eyebrows-left-inner-up', .3), ('eyebrows-right-inner-up', .3))]
which = sys.argv[5] if len(sys.argv) > 5 else ''
if which in ('', 'me'):
    s = 'male_casualsuit06'
    build('me', [(M + 'asian-male-young', 1), (M + 'universal-male-young-averagemuscle-averageweight', .8), (M + 'universal-male-young-averagemuscle-minweight', .2), (M + 'proportions/male-young-averagemuscle-averageweight-idealproportions', .5), *FACE],
      person(('skins/young_asian_male/young_lightskinned_male_diffuse3.png', (1.02, .98, .95)), (1.25, 1.22, 1.2), 'eyebrow001', 'short02', rgb('2a201c'), s, cloth(f'clothes/{s}/{s}_ao.png', f'clothes/{s}/{s}_normal.png', rgb('2b57a6'), rgb('d23a28'), [], .8)), None, None, 1)
if which in ('', 'coach'):
    s = 'male_casualsuit06'
    build('coach', [(M + 'asian-male-young', .6), (M + 'asian-male-old', .15), (M + 'caucasian-male-young', .25), (M + 'universal-male-young-averagemuscle-averageweight', .4), (M + 'universal-male-young-maxmuscle-averageweight', .5), (M + 'proportions/male-young-averagemuscle-averageweight-idealproportions', .4), *FACE],
      person(('skins/middleage_asian_male/middleage_lightskinned_male_diffuse2.png', (.93, .87, .82)), (1.25, 1.22, 1.2), 'eyebrow001', 'short01', rgb('3a3431'), s, cloth(f'clothes/{s}/{s}_ao.png', f'clothes/{s}/{s}_normal.png', rgb('f1f2ef'), rgb('38465f'), [], .8),
        {'clo': 'clothes/shoes05/shoes05', 'tex': 'clothes/shoes05/shoes05_diffuse.png', 'img': plain((1.25, 1.25, 1.25)), 'rects': [(FULL, (808, 470, 1018, 680))]}), None, None, 2)
if which in ('', 'kid'):
    s = 'male_casualsuit06'
    build('kid', [(M + 'asian-male-young', .15), (M + 'asian-male-child', .85), (M + 'universal-male-young-averagemuscle-averageweight', .15), (M + 'universal-male-child-averagemuscle-averageweight', .85), *FACE],
      person(('skins/young_asian_male/young_lightskinned_male_diffuse3.png', (1.04, 1.0, .97)), (1.25, 1.22, 1.2), 'eyebrow001', 'short02', rgb('2e231d'), s, cloth(f'clothes/{s}/{s}_ao.png', f'clothes/{s}/{s}_normal.png', rgb('f0a92e'), rgb('2f4a8a'), [], .8)), None, None, 1)
if which in ('', 'old'):
    s = 'male_casualsuit06'
    build('old', [(M + 'asian-male-old', .85), (M + 'asian-male-young', .15), (M + 'universal-male-old-averagemuscle-averageweight', .85), (M + 'universal-male-young-averagemuscle-averageweight', .15), *FACE],
      person(('skins/middleage_asian_male/middleage_lightskinned_male_diffuse2.png', (1.0, .94, .89)), (1.25, 1.22, 1.2), 'eyebrow001', 'short01', rgb('a9a7a2'), s, cloth(f'clothes/{s}/{s}_ao.png', f'clothes/{s}/{s}_normal.png', rgb('2b8a7c'), rgb('4a505c'), [], .8)), None, None, 1)
