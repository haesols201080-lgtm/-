"""Measures the painted lane lines of every street from the NOAA NGS 2025 0.25 m aerial mosaic (CC0).

Every street is cut into blocks (the stretches between intersections and their crosswalks). For each block the
photo is resampled into a straightened strip (0.25 m along the street x 0.1 m across it). Narrow bright ridges in
that strip are paint. For each ridge we keep its offset from the centre line, its colour (white or yellow) and its
pattern (solid, or dashed with the period, dash length and phase measured along the block), so the game paints the
lines where they are on the real street instead of where a rule would put them. Output: src/sf-lanes.js
usage: python3 -I tools/ortho-lanes.py <dir with ortho2025.npy/json> [debug cx,cz,half out.png]
"""
import sys, json, math
import numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from ortho import Ortho, SF, root
O = Ortho(sys.argv[1] + '/ortho2025.npy', sys.argv[1] + '/ortho2025.json')
DBG = sys.argv[2:4] if len(sys.argv) > 3 else None

def offset_line(pts, off):  # = offsetLine() in src/21-streets.js
    if not off: return pts
    out = []
    for i, p in enumerate(pts):
        a = pts[max(0, i - 1)]; b = pts[min(len(pts) - 1, i + 1)]
        tx, tz = b[0] - a[0], b[1] - a[1]; l = math.hypot(tx, tz) or 1; tx /= l; tz /= l; mit = 1
        if 0 < i < len(pts) - 1:
            d1x, d1z = p[0] - a[0], p[1] - a[1]; l1 = math.hypot(d1x, d1z) or 1
            mit = 1 / max(.5, (-tz) * (-d1z / l1) + tx * (d1x / l1))
        out.append((p[0] - tz * off * mit, p[1] + tx * off * mit))
    return out
def sample_poly(pts, step):  # = samplePoly() in src/20-city.js
    out = []; carry = 0; total = 0
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]; dx, dz = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dz)
        if L < 1e-4: continue
        t = carry
        while t <= L: out.append((a[0] + dx * t / L, a[1] + dz * t / L, dx / L, dz / L, total + t)); t += step
        carry = t - L; total += L
    return out
VEH = {'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'busway', 'primary_link', 'secondary_link', 'tertiary_link', 'living_street', 'service'}
R = []
for i, r in enumerate(SF['roads']):
    pts = [(r['p'][k], r['p'][k + 1]) for k in range(0, len(r['p']), 2)]; hw = r['w'] / 2
    if r.get('el') is not None: pts = offset_line(pts, (r['er'] - r['el']) / 2); hw = (r['el'] + r['er']) / 2
    R.append({'i': i, 'pts': pts, 'hw': hw, 'k': r['k'], 'n': r.get('n') or '', 'br': r.get('br'), 'ow': r.get('ow')})
G = {}
for r in R:
    if r['k'] not in VEH or r['br']: continue
    for k in range(len(r['pts']) - 1):
        a, b = r['pts'][k], r['pts'][k + 1]; e = r['hw'] + 10
        for gi in range(int((min(a[0], b[0]) - e) // 20), int((max(a[0], b[0]) + e) // 20) + 1):
            for gj in range(int((min(a[1], b[1]) - e) // 20), int((max(a[1], b[1]) + e) // 20) + 1):
                G.setdefault((gi, gj), []).append((r, a, b))
def junction(r, x, z, tx, tz, extra):
    for o, a, b in G.get((int(x // 20), int(z // 20)), ()):
        if o is r or o['br'] or o['k'] == 'service': continue
        dx, dz = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dz) or 1
        if abs(dx / L * tx + dz / L * tz) > .9: continue  # the same street continuing, or a parallel one
        t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (L * L)))
        if math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < o['hw'] + extra: return True
    return False

# chains: consecutive OSM ways of the same street joined end to end (OSM splits streets every few metres)
def chains():
    used = set(); res = []
    cand = [r for r in R if r['k'] in VEH and not r['br'] and r['k'] != 'service' and r['hw'] >= 2.5 and r['n']
            and any(abs(p[0]) < 720 and abs(p[1]) < 720 for p in r['pts'])]
    def dirv(pts, end):
        a, b = (pts[-2], pts[-1]) if end else (pts[0], pts[1]); L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
        return ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
    def nxt(pts, name):
        e = pts[-1]; de = dirv(pts, True)
        for o in cand:
            if o['i'] in used or o['n'] != name: continue
            for rev in (False, True):
                q = o['pts'][::-1] if rev else o['pts']
                if math.hypot(q[0][0] - e[0], q[0][1] - e[1]) < 2.5:
                    dq = dirv(q, False)
                    if de[0] * dq[0] + de[1] * dq[1] > .87: return o, q
        return None, None
    for r in cand:
        if r['i'] in used: continue
        used.add(r['i']); pts = list(r['pts']); ws = [r]
        while True:  # forward
            o, q = nxt(pts, r['n'])
            if not o: break
            used.add(o['i']); pts += q[1:]; ws.append(o)
        while True:  # backward
            rp = pts[::-1]; o, q = nxt(rp, r['n'])
            if not o: break
            used.add(o['i']); pts = (rp + q[1:])[::-1]; ws.insert(0, o)
        res.append((pts, ws))
    return res

STEP, DO = .25, .1
def ridge(A, n):
    side = .5 * (np.roll(A, n, 1) + np.roll(A, -n, 1)); return A - side, side
def simplify(P, tol=.04):
    if len(P) < 3: return P
    a, b = P[0], P[-1]; dx, dz = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dz) or 1
    k, dm = 0, -1
    for i in range(1, len(P) - 1):
        d = abs((P[i][0] - a[0]) * dz - (P[i][1] - a[1]) * dx) / L
        if d > dm: k, dm = i, d
    if dm < tol: return [a, b]
    return simplify(P[:k + 1], tol)[:-1] + simplify(P[k:], tol)
OUT = {'lines': [], 'bands': [], 'cov': []}
for pts, ws in chains():
    blk_lines = []
    ss = sample_poly(pts, STEP)
    if len(ss) < 40: continue
    hw = float(np.median([w['hw'] for w in ws])); offs = np.arange(-hw - .8, hw + .8 + 1e-6, DO)
    rr = ws[0]
    ok = np.array([not junction(rr if True else None, x, z, tx, tz, 5.5) and not any(junction(w, x, z, tx, tz, 5.5) is False and False for w in ws) for x, z, tx, tz, d in ss])
    # (junction() skips the street itself by identity; other ways of the same chain are parallel and skipped by angle)
    blocks = []; k = 0
    while k < len(ss):
        if not ok[k]: k += 1; continue
        j = k
        while j + 1 < len(ss) and ok[j + 1]: j += 1
        if (j - k) * STEP >= 10: blocks.append((k, j))
        k = j + 1
    for k0, k1 in blocks:
        S = ss[k0:k1 + 1]; P = np.array(S); n_before = len(OUT['lines'])
        X = P[:, 0:1] - P[:, 3:4] * offs[None, :]; Z = P[:, 1:2] + P[:, 2:3] * offs[None, :]
        V = O.sample(X, Z)
        lum = (V[..., 1] + V[..., 2]) / 2 + 1        # the red band clips to 0 in shadow, so brightness is G+B
        n = 4; Lf, Rt = np.roll(lum, n, 1), np.roll(lum, -n, 1)
        base = np.maximum((Lf + Rt) / 2, 18)
        rw = (lum - np.maximum(Lf, Rt)) / base         # brighter than BOTH sides: a line, not a shadow edge
        on = rw > .1
        sun = ((Lf + Rt) / 2 > 110)                     # sunlit asphalt: colours are trustworthy there
        yv = (V[..., 0] + V[..., 1]) / 2 - V[..., 2]; yside = .5 * (np.roll(yv, n, 1) + np.roll(yv, -n, 1))
        yon = on & sun & (yv - yside > 22)
        fw = np.convolve(on.mean(0), [.25, .5, .25], 'same'); fy = np.zeros_like(fw)
        nsun = sun.sum(0)
        # painted areas on sunlit samples: green bike lanes, red transit lanes
        gpx = sun & ((V[..., 1] - (V[..., 0] + V[..., 2]) / 2) / lum > .07)
        rpx = sun & ((V[..., 0] - (V[..., 1] + V[..., 2]) / 2) / lum > .1)
        gr = np.where(nsun > 30, gpx.sum(0) / np.maximum(nsun, 1), 0); rd = np.where(nsun > 30, rpx.sum(0) / np.maximum(nsun, 1), 0)
        inside = (offs > -hw + .55) & (offs < hw - .55)
        cand = []
        for q in range(3, len(offs) - 3):
            if not inside[q]: continue
            F = fw
            if F[q] >= .12 and F[q] == F[q - 3:q + 4].max():
                cols = slice(max(0, q - 1), q + 2); ps = (on[:, cols] & sun[:, cols]).sum(); ys = yon[:, cols].sum()
                cand.append((F[q], 'y' if ps >= 20 and ys > .5 * ps else 'w', q))
        cand.sort(reverse=True); keep = []
        for sc, kind, q in cand:
            if all(abs(offs[q] - offs[K[2]]) > .7 for K in keep): keep.append((sc, kind, q))
        dd = np.array([p[4] for p in S])
        def poly_at(o, sel=None):
            Q = [(p[0] - p[3] * o, p[1] + p[2] * o) for i, p in enumerate(S) if sel is None or sel[i]]
            return [[round(x, 2), round(z, 2)] for x, z in simplify(Q)]
        for sc, kind, q in sorted(keep, key=lambda K: K[2]):
            M = (yon if kind == 'y' else on)[:, max(0, q - 1):q + 2].any(1).astype(float)
            frac = float(M.mean()); L = len(M) * STEP; o = float(offs[q])
            rec = {'c': kind, 'o': round(o, 2), 'p': poly_at(o), 'f': round(frac, 2)}
            dashed = False
            # runs of paint along the street (gaps under 0.75 m closed)
            runs = []; i = 0; N_ = len(M)
            while i < N_:
                if not M[i]: i += 1; continue
                j = i
                while True:
                    k2 = j + 1
                    while k2 < N_ and not M[k2] and (k2 - j) * STEP < .75: k2 += 1
                    if k2 < N_ and M[k2]: j = k2
                    else: break
                runs.append((float(dd[i] - dd[0]), float(dd[j] - dd[0] + STEP))); i = j + 1
            dash = [r_ for r_ in runs if 1.2 <= r_[1] - r_[0] <= 5.5]; longr = sum(r_[1] - r_[0] for r_ in runs if r_[1] - r_[0] > 8)
            if len(dash) >= 3 and longr < .25 * L:
                st = [r_[0] for r_ in dash]; df = np.diff(st); good = df[(df >= 5) & (df <= 16)]
                if len(good) >= 2:
                    P_ = float(np.median(good)); ok_ = sum(1 for v in df if min(abs(v - k_ * P_) for k_ in (1, 2, 3, 4)) < .18 * P_)
                    if ok_ >= .6 * len(df):
                        dl = float(np.median([r_[1] - r_[0] for r_ in dash])); starts = list(st)
                        # fill dashes hidden by cars and shadows, stepping by the measured spacing from the visible ones
                        allst = sorted(starts); fill = []
                        for k_ in range(len(allst) + 1):
                            a_ = allst[k_ - 1] if k_ > 0 else None; b_ = allst[k_] if k_ < len(allst) else None
                            if a_ is None: t = b_ - P_; 
                            else: t = a_ + P_
                            if a_ is None:
                                while t > -dl * .5: fill.append(t); t -= P_
                            elif b_ is None:
                                while t < L - dl * .5: fill.append(t); t += P_
                            else:
                                while t < b_ - .6 * P_: fill.append(t); t += P_
                        ds = sorted(allst + fill)
                        rec['dashes'] = [[round(max(0, t), 2), round(min(L, t + dl), 2)] for t in ds if t + dl > 0 and t < L]
                        dashed = True
            if not dashed and frac < .3: continue  # neither a clear dash pattern nor a mostly visible solid line
            OUT['lines'].append(rec)
        for kind, F, thr in (('g', gr, .45), ('r', rd, .45)):
            q = 0
            while q < len(offs):
                if F[q] < thr or not (-hw < offs[q] < hw): q += 1; continue
                j = q
                while j + 1 < len(offs) and F[j + 1] >= thr: j += 1
                if (j - q) * DO >= 1.0: OUT['bands'].append({'c': kind, 'o0': round(float(offs[q]), 2), 'o1': round(float(offs[j]), 2), 'p': poly_at(float((offs[q] + offs[j]) / 2)), 'f': round(float(F[q:j + 1].mean()), 2)})
                q = j + 1
        blk_lines.append((S, OUT['lines'][n_before:]))
    if any(b_[1] for b_ in blk_lines): OUT['cov'] += [w['i'] for w in ws]
    # blocks where nothing could be read (deep shadow, parked trucks): same street, same width -> same paint as the nearest read block
    for S, ls in blk_lines:
        if ls: continue
        near = sorted((abs(S2[0][4] - S[0][4]), ls2) for S2, ls2 in blk_lines if ls2)
        if not near: continue
        for L0 in near[0][1]:
            o = L0['o']; Q = [(p[0] - p[3] * o, p[1] + p[2] * o) for p in S]
            rec = {'c': L0['c'], 'o': o, 'p': [[round(x, 2), round(z, 2)] for x, z in simplify(Q)], 'f': 0, 'copied': 1}
            if 'dashes' in L0:
                d0 = L0['dashes']; P_ = float(np.median(np.diff([a_ for a_, b_ in d0]))) if len(d0) > 2 else 12; dl = float(np.median([b_ - a_ for a_, b_ in d0]))
                Lb = (len(S) - 1) * STEP; rec['dashes'] = [[round(t, 2), round(min(Lb, t + dl), 2)] for t in np.arange(1, Lb, P_)]
            OUT['lines'].append(rec)
print('copied', sum(1 for L in OUT['lines'] if L.get('copied')))
print('lines', len(OUT['lines']), 'dashed', sum(1 for L in OUT['lines'] if 'dashes' in L), 'yellow', sum(1 for L in OUT['lines'] if L['c'] == 'y'), 'bands', len(OUT['bands']))
open(root + '/src/sf-lanes.js', 'w').write('// Generated by tools/ortho-lanes.py: lane paint measured from the NOAA NGS 2025 0.25 m aerial mosaic of San Francisco (CC0).\nconst SFL = ' + json.dumps(OUT, separators=(',', ':')) + ';\n')

if DBG:
    from PIL import Image, ImageDraw
    cx, cz, half = [float(v) for v in DBG[0].split(',')]; px = .125; n = int(2 * half / px)
    X, Z = np.meshgrid(cx - half + (np.arange(n) + .5) * px, cz - half + (np.arange(n) + .5) * px)
    img = Image.fromarray(np.clip(O.sample(X, Z) * 1.3, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(img)
    g = lambda x, z: ((x - cx + half) / px, (z - cz + half) / px)
    for L in OUT['lines']:
        col = (255, 50, 50) if L['c'] == 'w' else (40, 140, 255)
        P = L['p']; seg = []; acc = 0
        dense = []
        for i in range(len(P) - 1):
            a_, b_ = P[i], P[i + 1]; n_ = max(1, int(math.hypot(b_[0] - a_[0], b_[1] - a_[1]) / .25))
            for t in range(n_): dense.append((a_[0] + (b_[0] - a_[0]) * t / n_, a_[1] + (b_[1] - a_[1]) * t / n_))
        for i, (x, z) in enumerate(dense):
            dd = i * .25; on = 'dashes' not in L or any(a_ <= dd <= b_ for a_, b_ in L['dashes'])
            if on: seg.append(g(x, z))
            else:
                if len(seg) > 1: d.line(seg, fill=col, width=1)
                seg = []
        if len(seg) > 1: d.line(seg, fill=col, width=1)
    for B in OUT['bands']:
        P = [g(x, z) for x, z in B['p']]
        if len(P) > 1: d.line(P, fill=(0, 255, 0) if B['c'] == 'g' else (255, 0, 160), width=max(1, int((B['o1'] - B['o0']) / .125 / 3)))
    img.save(DBG[1])
