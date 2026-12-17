"""Reads features that OSM and DataSF do not record from USGS NAIP aerial imagery (public domain):
  * tree crowns (private plazas, courtyards, Salesforce Park) as position + crown radius
  * which painted bike lanes are green along their whole length
usage: python3 -I tools/naip-features.py <naip.jpg> <lon0,lat0,lon1,lat1 of the EPSG:3857 export>  -> src/sf-naip.js
Only these derived numbers are stored; the image itself is not shipped."""
import sys, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
Image.MAX_IMAGE_PIXELS = None
root = __file__.rsplit('/tools/', 1)[0]
def load(path, name):
    s = open(root + path).read(); return json.loads(s[s.index('{'):s.rindex('}') + 1])
SF = load('/src/sf-data.js', 'SF'); SFG = load('/src/sf-ground.js', 'SFG')
lat0, lon0, ang = SF['meta']['lat0'], SF['meta']['lon0'], SF['meta']['rot']
kx = math.cos(math.radians(lat0)) * 111320; kz = 110540
c, s = math.cos(-ang), math.sin(-ang)
bb = [float(v) for v in sys.argv[2].split(',')]
img = Image.open(sys.argv[1]).convert('RGB'); W, H = img.size
im = np.asarray(img).astype(np.float32)
merc = lambda lat: math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))
my0, my1 = merc(bb[1]), merc(bb[3])
def topx(x, z):
    X = x * c + z * s; Z = -x * s + z * c
    lon = lon0 + X / kx; lat = lat0 - Z / kz
    return (lon - bb[0]) / (bb[2] - bb[0]) * W, (my1 - merc(lat)) / (my1 - my0) * H
def togame(px, py):
    lon = bb[0] + px / W * (bb[2] - bb[0]); m = my1 - py / H * (my1 - my0)
    lat = math.degrees(2 * math.atan(math.exp(m)) - math.pi / 2)
    X = (lon - lon0) * kx; Z = (lat0 - lat) * kz
    return c * X - s * Z, s * X + c * Z
x0p, y0p = topx(0, 0); x1p, y1p = topx(1, 0); mpp = 1 / math.hypot(x1p - x0p, y1p - y0p)  # metres per pixel
flat = lambda f: [(f[i], f[i + 1]) for i in range(0, len(f), 2)]

# ---------------- masks in image space ----------------
def raster(polys, grow=0):
    m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m)
    for P in polys:
        if len(P) >= 3: d.polygon([topx(x, z) for x, z in P], fill=255)
    if grow > 0: m = m.filter(ImageFilter.MaxFilter(grow))
    return np.asarray(m) > 128
stc = [flat(b['p']) for b in SF['buildings'] if 'Transit Center' in (b.get('n') or '')]
bld = raster([flat(b['p']) for b in SF['buildings'] if 'Transit Center' not in (b.get('n') or '')])
stcm = raster(stc)
R, G, B = im[..., 0], im[..., 1], im[..., 2]; L = im.mean(2)
veg = (G - B > 7) & (G - R > 12) & (L > 38) & (L < 138)
vm = Image.fromarray((veg & ~bld).astype(np.uint8) * 255)
vm = vm.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))  # closing: one canopy despite sunlit/shaded gaps
vm = vm.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))  # opening: drop specks / grass edges
cur = np.asarray(vm) > 128
# chessboard distance transform by repeated erosion
dist = np.zeros(cur.shape, np.float32); k = cur.copy(); step = 0
while k.any() and step < 24:
    step += 1; dist[k] = step
    k = np.asarray(Image.fromarray(k.astype(np.uint8) * 255).filter(ImageFilter.MinFilter(3))) > 128
dimg = Image.fromarray(np.clip(dist * 10, 0, 255).astype(np.uint8))
dmax = np.asarray(dimg.filter(ImageFilter.MaxFilter(9))).astype(np.float32) / 10
cand = np.argwhere((dist >= 3) & (dist >= dmax - .01))
cand = sorted(((dist[y, x], x, y) for y, x in cand), reverse=True)
kept = []
cell = {}
for d, x, y in cand:
    r = d * mpp
    ok = True
    gx, gy = int(x // 40), int(y // 40)
    for i in range(gx - 1, gx + 2):
        for j in range(gy - 1, gy + 2):
            for (kx2, ky2, kd) in cell.get((i, j), ()):
                if math.hypot(kx2 - x, ky2 - y) < (kd + d) * .95 + 1: ok = False; break
            if not ok: break
        if not ok: break
    if not ok: continue
    cell.setdefault((gx, gy), []).append((x, y, d)); kept.append((x, y, d))
# existing trees (DataSF + OSM) already cover their crowns
have = []
st = SF.get('stree', [])
for i in range(0, len(st), 4): have.append((st[i], st[i + 1]))
tr = SF.get('trees', [])
for i in range(0, len(tr) - 1, 2): have.append((tr[i], tr[i + 1]))
hcell = {}
for x, z in have: hcell.setdefault((int(x // 10), int(z // 10)), []).append((x, z))
def near(x, z, rad):
    for i in range(int(x // 10) - 1, int(x // 10) + 2):
        for j in range(int(z // 10) - 1, int(z // 10) + 2):
            for (a, b) in hcell.get((i, j), ()):
                if math.hypot(a - x, b - z) < rad: return True
    return False
trees = []; nroof = 0
for x, y, d in kept:
    gx, gz = togame(float(x) + .5, float(y) + .5)
    if math.hypot(gx, gz) > SFG['R'] - 5: continue
    r = float(min(8, max(1.4, (float(d) + .5) * mpp * 1.4)))  # inscribed radius -> crown radius
    roof = 1 if stcm[int(y), int(x)] else 0
    if not roof and near(gx, gz, max(3.5, r * .9)): continue
    trees += [round(gx, 1), round(gz, 1), round(r, 1), roof]; nroof += roof

# ---------------- green bike lanes ----------------
def offset_line(pts, off):
    if not off: return pts
    out = []
    for i, p in enumerate(pts):
        a = pts[max(0, i - 1)]; b = pts[min(len(pts) - 1, i + 1)]
        tx, tz = b[0] - a[0], b[1] - a[1]; l = math.hypot(tx, tz) or 1; tx /= l; tz /= l
        mit = 1
        if 0 < i < len(pts) - 1:
            d1x, d1z = p[0] - a[0], p[1] - a[1]; l1 = math.hypot(d1x, d1z) or 1
            mit = 1 / max(.5, (-tz) * (-d1z / l1) + tx * (d1x / l1))
        out.append((p[0] - tz * off * mit, p[1] + tx * off * mit))
    return out
def sample(x, z):
    px, py = topx(x, z); i, j = int(py), int(px)
    if 0 <= i < H and 0 <= j < W: return im[i, j]
    return None
green = {}
for ri, r in enumerate(SF['roads']):
    cy = r.get('cyl') or [0, 0]
    if not (cy[0] or cy[1]): continue
    pts = flat(r['p'])
    hw = r['w'] / 2
    if r.get('el') is not None: pts = offset_line(pts, (r['er'] - r['el']) / 2); hw = (r['el'] + r['er']) / 2
    res = [0, 0]
    for side, sg in ((0, -1), (1, 1)):
        if not cy[side]: continue
        bw = 2.0 if cy[side] == 2 else 1.6
        line = offset_line(pts, sg * (hw - bw / 2))
        tot = gr = 0
        for k in range(len(line) - 1):
            a, b = line[k], line[k + 1]; seg = math.hypot(b[0] - a[0], b[1] - a[1])
            n = int(seg / 1.5)
            for q in range(n):
                t = (q + .5) / max(1, n); x = a[0] + (b[0] - a[0]) * t; z = a[1] + (b[1] - a[1]) * t
                v = sample(x, z)
                if v is None: continue
                lum = v.mean()
                if lum < 100: continue  # shadowed or under a tree
                tot += 1
                if v[1] - v[2] > 3 and v[1] - v[0] > 19: gr += 1
        if tot >= 8: res[side] = round(gr / tot, 2)
    if res[0] or res[1]: green[ri] = res
open(root + '/src/sf-naip.js', 'w').write('// Generated by tools/naip-features.py from USGS NAIP imagery (public domain): tree crowns not in OSM/DataSF, green bike-lane paint.\nconst SFN = ' + json.dumps({'trees': trees, 'green': green}) + ';\n')
print('m/px %.3f' % mpp, '| crowns found', len(kept), 'new trees', len(trees) // 4, 'on STC roof', nroof, '| bike roads', len(green), 'green>.35', sum(1 for v in green.values() if max(v) > .35))
