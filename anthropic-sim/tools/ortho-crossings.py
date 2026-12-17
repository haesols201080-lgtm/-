"""Measures every mapped crosswalk from the NOAA NGS 2025 0.25 m aerial mosaic (CC0).

For each OSM crossing, the photo is resampled into a frame aligned with the street it crosses (w: walking direction
across the street, u: along the street). Continental crosswalks show up as bars repeating along w; the rows of u
where that repetition is strong give the real band (position and width), and the averaged profile gives the bar
spacing, bar width and phase. A narrow bright line across the lanes a little before the band is the stop line.
Output: src/sf-xwalks.js. Crosswalks hidden by shade or traffic get a standard SF continental crosswalk
(0.6 m bars every 1.2 m, 3.7 m wide) on the mapped crossing line.
usage: python3 -I tools/ortho-crossings.py <dir with ortho2025.npy/json> [debug cx,cz,half out.png]
"""
import sys, json, math
import numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from ortho import Ortho, SF, root, load_js
O = Ortho(sys.argv[1] + '/ortho2025.npy', sys.argv[1] + '/ortho2025.json')
DBG = sys.argv[2:4] if len(sys.argv) > 3 else None
VEH = {'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'busway', 'primary_link', 'secondary_link', 'tertiary_link', 'living_street', 'service'}
def offset_line(pts, off):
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
SEG = []
for i, r in enumerate(SF['roads']):
    if r['k'] not in VEH or r.get('br'): continue
    pts = [(r['p'][k], r['p'][k + 1]) for k in range(0, len(r['p']), 2)]; hw = r['w'] / 2
    if r.get('el') is not None: pts = offset_line(pts, (r['er'] - r['el']) / 2); hw = (r['el'] + r['er']) / 2
    for k in range(len(pts) - 1): SEG.append((pts[k], pts[k + 1], hw, i))
def nearest(x, z):
    best = None
    for a, b, hw, i in SEG:
        dx, dz = b[0] - a[0], b[1] - a[1]; L2 = dx * dx + dz * dz or 1e-9
        t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)); d = math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)
        if best is None or d < best[0]: best = (d, a, b, hw, i, t)
    return best
# roadway mask (same polygons as the game) for clipping bars at the curbs
SFG = load_js('/src/sf-ground.js')
from PIL import Image as _I, ImageDraw as _D
_RES, _R = .1, SFG['R'] + 6
_N = int(2 * _R / _RES); _m = _I.new('1', (_N, _N), 0); _d = _D.Draw(_m)
_g = lambda ring: [((ring[i] + _R) / _RES, (ring[i + 1] + _R) / _RES) for i in range(0, len(ring), 2)]
for p in SFG['road']:
    _d.polygon(_g(p['o']), fill=1)
for p in SFG['road']:
    for h in p['h']: _d.polygon(_g(h), fill=0)
_M = np.asarray(_m)
def on_road(P):
    i = np.clip(((P[:, 0] + _R) / _RES).astype(int), 0, _N - 1); j = np.clip(((P[:, 1] + _R) / _RES).astype(int), 0, _N - 1)
    return _M[j, i]

out = []; nd = 0
for cr in SF['crossings']:
    pts = [(cr[k], cr[k + 1]) for k in range(0, len(cr), 2)]
    for a, b in zip(pts, pts[1:]):
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L < 3 or L > 60: continue
        mx, mz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        nr = nearest(mx, mz)
        if not nr or nr[0] > 25: continue
        _, ra, rb, hw, ri, t = nr
        ux, uz = rb[0] - ra[0], rb[1] - ra[1]; ul = math.hypot(ux, uz); ux /= ul; uz /= ul
        tx, tz = (b[0] - a[0]) / L, (b[1] - a[1]) / L
        if abs(ux * tx + uz * tz) > .5: continue          # must cut across the street
        wx, wz = -uz, ux                                    # walking direction, square to the street
        # centre: where the crossing line meets the street's centre line
        cx, cz = ra[0] + (rb[0] - ra[0]) * t, ra[1] + (rb[1] - ra[1]) * t
        s_ = ((mx - cx) * ux + (mz - cz) * uz); cx += ux * s_; cz += uz * s_
        # how far the roadway really reaches each way along w (curb to curb), from the game's road polygons
        ws_ = np.arange(-hw - 4, hw + 4, .05); P = np.stack([cx + wx * ws_, cz + wz * ws_], 1); onr = on_road(P)
        k0 = len(ws_) // 2
        if not onr[k0]:
            if not onr.any(): continue
            k0 = int(np.argmin(np.where(onr, np.abs(ws_), 1e9)))
        i0 = k0
        while i0 > 0 and onr[i0 - 1]: i0 -= 1
        i1 = k0
        while i1 < len(ws_) - 1 and onr[i1 + 1]: i1 += 1
        w0, w1 = float(ws_[i0]), float(ws_[i1])
        if w1 - w0 < 3: continue
        # photo strip: w across (0.1 m), u along (0.1 m) from -8 to +8 m
        W_ = np.arange(w0 + .3, w1 - .3, .1); U_ = np.arange(-8, 8.01, .1)
        X = cx + wx * W_[None, :] + ux * U_[:, None]; Z = cz + wz * W_[None, :] + uz * U_[:, None]
        V = O.sample(X, Z); lum = (V[..., 1] + V[..., 2]) / 2 + 1
        rel = lum / np.maximum(np.median(lum, 1, keepdims=True), 15) - 1     # brightness relative to the row
        # repetition along w: power at periods 0.9..1.8 m
        best = None
        F = np.fft.rfft(rel - rel.mean(1, keepdims=True), axis=1); freqs = np.fft.rfftfreq(rel.shape[1], .1)
        band = (freqs > 1 / 1.8) & (freqs < 1 / .9)
        pw = np.abs(F[:, band]) ** 2; tot = (np.abs(F[:, 1:]) ** 2).sum(1) + 1e-6
        ratio = pw.max(1) / tot                                               # how much of the row is that one repetition
        fidx = np.argmax(pw.sum(0)); f0 = freqs[band][fidx]
        rows = ratio > max(.18, np.median(ratio) * 3)
        rec = {'c': [round(cx, 2), round(cz, 2)], 'u': [round(ux, 4), round(uz, 4)], 'w': [round(w0, 2), round(w1, 2)], 'r': ri}
        found = False
        if rows.sum() >= 15:
            # largest run of strong rows, gaps of 0.3 m closed
            idx = np.nonzero(rows)[0]; runs = []; s0 = idx[0]; prev = idx[0]
            for k in idx[1:]:
                if k - prev > 3: runs.append((s0, prev)); s0 = k
                prev = k
            runs.append((s0, prev)); r0, r1 = max(runs, key=lambda r: r[1] - r[0])
            u0, u1 = float(U_[r0]), float(U_[r1])
            if 2.0 <= u1 - u0 <= 7.5 and abs((u0 + u1) / 2) < 6:
                prof = rel[r0:r1 + 1].mean(0); per = 1 / f0
                ph = (np.angle(np.sum(prof * np.exp(-2j * np.pi * W_ / per))) / (2 * np.pi)) * per  # bar centre phase
                duty = float(np.clip((prof > np.percentile(prof, 50)).mean(), .35, .6))
                rec.update({'b': [round(u0, 2), round(u1, 2)], 'per': round(float(per), 3), 'ph': round(float(ph % per), 3), 'bw': round(duty * per, 2)})
                found = True; nd += 1
                # stop line: bright narrow ridge across the lanes 0.6..5 m before the band, on either side
                colmean = rel.mean(1); 
                for sgn in (-1, 1):
                    best = None
                    for k in range(len(U_)):
                        uu = U_[k]
                        if not (.6 <= (u0 - uu if sgn < 0 else uu - u1) <= 5): continue
                        if k < 4 or k > len(U_) - 5: continue
                        rr = colmean[k] - max(colmean[k - 4], colmean[k + 4])
                        if best is None or rr > best[0]: best = (rr, uu)
                    if best and best[0] > .12: rec.setdefault('stop', []).append(round(float(best[1]), 2))
        if not found:
            # not readable: standard continental crosswalk on the mapped crossing line
            s2 = ((mx - cx) * ux + (mz - cz) * uz)
            rec.update({'b': [round(s2 - 1.85, 2), round(s2 + 1.85, 2)], 'per': 1.2, 'ph': .6, 'bw': .6, 'std': 1})
        out.append(rec)
print('crossings', len(out), 'read from photo', nd)
open(root + '/src/sf-xwalks.js', 'w').write('// Generated by tools/ortho-crossings.py: crosswalks measured from the NOAA NGS 2025 0.25 m aerial mosaic of San Francisco (CC0).\nconst SFX = ' + json.dumps(out, separators=(',', ':')) + ';\n')
if DBG:
    from PIL import Image, ImageDraw
    cx0, cz0, half = [float(v) for v in DBG[0].split(',')]; px = .125; n = int(2 * half / px)
    Xg, Zg = np.meshgrid(cx0 - half + (np.arange(n) + .5) * px, cz0 - half + (np.arange(n) + .5) * px)
    img = Image.fromarray(np.clip(O.sample(Xg, Zg) * 1.3, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(img)
    g = lambda x, z: ((x - cx0 + half) / px, (z - cz0 + half) / px)
    for r in out:
        (cx, cz), (ux, uz) = r['c'], r['u']; wx, wz = -uz, ux; u0, u1 = r['b']
        k = math.ceil((r['w'][0] + .3 - r['ph']) / r['per'])
        while True:
            wc = r['ph'] + k * r['per']; k += 1
            if wc > r['w'][1] - .3: break
            if wc - r['bw'] / 2 < r['w'][0] + .2: continue
            q = [(wc - r['bw'] / 2, u0), (wc + r['bw'] / 2, u0), (wc + r['bw'] / 2, u1), (wc - r['bw'] / 2, u1)]
            d.polygon([g(cx + wx * a + ux * b, cz + wz * a + uz * b) for a, b in q], outline=(255, 40, 40) if not r.get('std') else (255, 200, 0))
        for su in r.get('stop', []):
            d.line([g(cx + wx * r['w'][0] + ux * su, cz + wz * r['w'][0] + uz * su), g(cx + wx * r['w'][1] + ux * su, cz + wz * r['w'][1] + uz * su)], fill=(0, 255, 255), width=1)
    img.save(DBG[1])
