"""Checks and completes the trees against the NOAA NGS 2025 aerial mosaic (0.25 m, red/green/blue/near-infrared, CC0).

The mosaic was flown 2025-02-05..08, in winter: leaves reflect near-infrared strongly, so (NIR - G) / (NIR + G) marks
evergreen crowns even in shade, while deciduous trees are bare. The crowns read earlier from the 2022 NAIP photo
(src/sf-naip.js, summer) are re-checked here:
  * still green in February            -> evergreen tree (laurel fig, Brisbane box, ...)
  * green in summer 2022, bare in 2025 -> deciduous tree, drawn bare in winter
  * inside a mapped lawn                -> it was grass, not a tree: dropped
Evergreen crowns the 2025 photo shows that no list has (plazas, courtyards, sidewalks) are added. Rooftop gardens
appear shifted by building lean on aerial photos, so new crowns must sit on mapped ground-level areas or at least
3 m from every building. Rewrites SFN.trees in src/sf-naip.js as [x, z, r, roof, evergreen] per tree.
usage: python3 -I tools/ortho-trees.py <dir with ortho2025.npy/json> [debug cx,cz,size out.png]
"""
import sys, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from ortho import Ortho, SF, root, load_js
O = Ortho(sys.argv[1] + '/ortho2025.npy', sys.argv[1] + '/ortho2025.json')
SFN = load_js('/src/sf-naip.js')
W, H = O.w, O.h; mpp = O.res
G = np.asarray(O.a[1]).astype(np.float32); NIR = np.asarray(O.a[3]).astype(np.float32)
VI = (NIR - G) / (NIR + G + 1)
veg = VI > .02
# masks in photo pixels
def mask(polys, holes=()):
    m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m)
    for p in polys:
        px, py = O.px(np.array(p[0::2]), np.array(p[1::2])); d.polygon(list(zip(px.tolist(), py.tolist())), fill=255)
    for p in holes:
        px, py = O.px(np.array(p[0::2]), np.array(p[1::2])); d.polygon(list(zip(px.tolist(), py.tolist())), fill=0)
    return m
bl = [b['p'] for b in SF['buildings'] if 'Transit Center' not in (b.get('n') or '')]
B = mask(bl); Bnear = np.asarray(B.filter(ImageFilter.MaxFilter(25))) > 0   # within 3 m of a building
Bm = np.asarray(B) > 0
SFG = load_js('/src/sf-ground.js')
Rd = np.asarray(mask([p['o'] for p in SFG['road']], [h for p in SFG['road'] for h in p['h']])) > 0
ground_areas = [a['p'] for a in SF['areas'] if a['k'] in ('plaza', 'park', 'garden', 'seating', 'planter', 'forest', 'shrub')]
Ar = np.asarray(mask(ground_areas)) > 0
lawn = np.asarray(mask([a['p'] for a in SF['areas'] if a['k'] in ('grass', 'pitch')])) > 0
stc = [b['p'] for b in SF['buildings'] if 'Transit Center' in (b.get('n') or '')]
STC = np.asarray(mask(stc)) > 0 if stc else np.zeros((H, W), bool)

def at(x, z):
    px, py = O.px(np.array([x]), np.array([z])); i, j = int(px[0]), int(py[0])
    return (j, i) if 0 <= i < W and 0 <= j < H else None
def frac(x, z, r):
    c = at(x, z)
    if not c: return None
    k = max(2, int(r / mpp)); j, i = c
    win = veg[max(0, j - k):j + k + 1, max(0, i - k):i + k + 1]
    yy, xx = np.mgrid[-k:k + 1, -k:k + 1][:, :win.shape[0], :win.shape[1]]
    disc = (yy ** 2 + xx ** 2) <= k * k
    return float(win[disc].mean()) if disc.any() else 0.0

# 1) re-check the 2022 crowns
old = SFN.get('t22') or SFN['trees']; SFN['t22'] = old; out = []; n_ev = n_de = n_lawn = n_out = 0  # the 2022 crowns are kept so the tool can run again
for k in range(0, len(old), 4):
    x, z, r, roof = old[k:k + 4]
    if roof: out += [x, z, r, roof, 1]; continue
    c = at(x, z)
    if not c: out += [x, z, r, 0, 0]; n_out += 1; continue
    f = frac(x, z, max(1.2, min(3.0, .6 * r)))
    if lawn[c] and f > .3: n_lawn += 1; continue           # green, smooth lawn mapped as grass: not a tree
    ev = 1 if f > .3 else 0
    n_ev += ev; n_de += 1 - ev
    out += [x, z, r, 0, ev]
# 2) evergreen crowns that no list has
existing = [(SF['stree'][i], SF['stree'][i + 1], 2.5) for i in range(0, len(SF['stree']), 4)]
existing += [(SF['trees'][i], SF['trees'][i + 1], 2.5) for i in range(0, len(SF['trees']), 2)]
existing += [(out[i], out[i + 1], out[i + 2]) for i in range(0, len(out), 5)]
grid = {}
for t in existing: grid.setdefault((int(t[0] // 10), int(t[1] // 10)), []).append(t)
def near(x, z, rad):
    for gi in range(int(x // 10) - 1, int(x // 10) + 2):
        for gj in range(int(z // 10) - 1, int(z // 10) + 2):
            for t in grid.get((gi, gj), ()):
                if math.hypot(t[0] - x, t[1] - z) < max(rad, .9 * t[2]): return True
    return False
cand = veg & ~Bm & ~Rd & ~lawn & ~STC & (Ar | ~Bnear)
cm = Image.fromarray((cand * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))  # close small gaps in crowns
cm = cm.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))                                            # drop specks
dist = np.zeros((H, W), np.float32); cur = cm
for it in range(1, 40):
    a = np.asarray(cur) > 0
    if not a.any(): break
    dist[a] = it; cur = cur.filter(ImageFilter.MinFilter(3))
mx = np.asarray(Image.fromarray(dist.astype(np.uint8)).filter(ImageFilter.MaxFilter(13))).astype(np.float32)
pk = (dist == mx) & (dist >= 6)               # crown radius >= 1.5 m
ys, xs = np.nonzero(pk); order = np.argsort(-dist[ys, xs]); kept = []
lat_x = []
for k in order:
    j, i = ys[k], xs[k]; d = dist[j, i]
    if any((j - a) ** 2 + (i - b) ** 2 < ((d + e) * .95 + 2) ** 2 for a, b, e in kept): continue
    kept.append((j, i, d))
# pixel -> game: invert O.px numerically with a local affine fit
x0, z0 = 0.0, 0.0
pa = np.array(O.px(np.array([0., 1., 0.]), np.array([0., 0., 1.])))  # columns: origin, +x, +z
Aff = np.array([[pa[0][1] - pa[0][0], pa[0][2] - pa[0][0]], [pa[1][1] - pa[1][0], pa[1][2] - pa[1][0]]]); Ainv = np.linalg.inv(Aff)
n_new = 0
for j, i, d in kept:
    gx, gz = Ainv @ np.array([i + .5 - pa[0][0], j + .5 - pa[1][0]])
    gx, gz = float(gx), float(gz); r = float(min(7, max(1.5, (d + .5) * mpp * 1.1)))
    if r < 2.0 or math.hypot(gx, gz) > SFG['R'] - 5 or near(gx, gz, max(3.0, .9 * r)): continue  # smaller green blobs are shrubs and hedges
    out += [round(gx, 1), round(gz, 1), round(r, 1), 0, 1]; n_new += 1
    grid.setdefault((int(gx // 10), int(gz // 10)), []).append((gx, gz, r))
print('2022 crowns: evergreen', n_ev, 'deciduous (bare in Feb)', n_de, 'lawn dropped', n_lawn, 'outside photo', n_out, '| new 2025 evergreen crowns', n_new)
SFN['trees'] = out; SFN['stride'] = 5
open(root + '/src/sf-naip.js', 'w').write('// Generated by tools/naip-features.py (USGS NAIP 2022, public domain) and checked/completed by tools/ortho-trees.py (NOAA NGS 2025, CC0).\n// trees: [x, z, crown radius, on Transit Center roof, evergreen] per tree; green: green bike-lane paint per road.\nconst SFN = ' + json.dumps(SFN, separators=(',', ':')) + ';\n')
if len(sys.argv) > 3:
    cx, cz, size = [float(v) for v in sys.argv[2].split(',')]; n = 800; px = size / n
    X, Z = np.meshgrid(cx - size / 2 + (np.arange(n) + .5) * px, cz - size / 2 + (np.arange(n) + .5) * px)
    V = O.sample(X, Z); Nn = O.sample(X, Z, nir=True)[..., 0]
    img = Image.fromarray(np.clip(np.stack([Nn, V[..., 0], V[..., 1]], -1) * 1.2, 0, 255).astype(np.uint8)); dr = ImageDraw.Draw(img)
    g = lambda x, z: ((x - cx + size / 2) / px, (z - cz + size / 2) / px)
    def dot(x, z, col, r):
        u, v = g(x, z); rr = max(2, r / px)
        if -rr <= u < n + rr and -rr <= v < n + rr: dr.ellipse([u - rr, v - rr, u + rr, v + rr], outline=col, width=2)
    st = SF['stree']
    for i in range(0, len(st), 4): dot(st[i], st[i + 1], (0, 255, 0), .6)
    for i in range(0, len(out), 5):
        if out[i + 3]: continue
        dot(out[i], out[i + 1], (255, 255, 0) if out[i + 4] else (255, 140, 0), out[i + 2] * .5)
    img.save(sys.argv[3])
