"""Shared helper for the aerial-image tools: game coordinates <-> pixels of the NOAA NGS 2025 0.25 m ortho mosaic
(CC0, see tools/fetch-ortho.py). Game frame: origin 1st & Howard, x along Howard, metres."""
import json, math
import numpy as np
from pyproj import Transformer
root = __file__.rsplit('/tools/', 1)[0]
def load_js(path):
    s = open(root + path).read(); return json.loads(s[s.index('{'):s.rindex('}') + 1])
SF = load_js('/src/sf-data.js')
lat0, lon0, ang = SF['meta']['lat0'], SF['meta']['lon0'], SF['meta']['rot']
kx = math.cos(math.radians(lat0)) * 111320; kz = 110540
_c, _s = math.cos(-ang), math.sin(-ang)
_T = Transformer.from_crs('EPSG:4326', 'EPSG:6339', always_xy=True)
class Ortho:
    def __init__(self, npy, meta, shift=(0.0, 0.0)):
        self.a = np.load(npy, mmap_mode='r'); m = json.load(open(meta))
        self.E0, self.N0, self.res, self.w, self.h = m['E0'], m['N0'], m['res'], m['w'], m['h']
        self.shift = shift  # metres (dE, dN) added to the map before looking up the photo
        self.rgb = np.ascontiguousarray(np.moveaxis(self.a[:3], 0, -1)).astype(np.float32)
        self.nir = np.asarray(self.a[3]).astype(np.float32)
    def px(self, x, z):
        x = np.asarray(x, float); z = np.asarray(z, float)
        X = x * _c + z * _s; Z = -x * _s + z * _c
        E, N = _T.transform(lon0 + X / kx, lat0 - Z / kz)
        return (E + self.shift[0] - self.E0) / self.res - .5, (self.N0 - N - self.shift[1]) / self.res - .5
    def sample(self, x, z, nir=False):
        px, py = self.px(x, z); W, H = self.w, self.h
        px = np.clip(px, 0, W - 1.001); py = np.clip(py, 0, H - 1.001)
        i = np.floor(px).astype(int); j = np.floor(py).astype(int); u = (px - i)[..., None]; v = (py - j)[..., None]
        A = self.rgb if not nir else self.nir[..., None]
        return (A[j, i] * (1 - u) + A[j, i + 1] * u) * (1 - v) + (A[j + 1, i] * (1 - u) + A[j + 1, i + 1] * u) * v
