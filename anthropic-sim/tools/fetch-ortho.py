"""Downloads our area of the NOAA NGS 2025 4-band ortho mosaic of San Francisco (0.25 m GSD, flown 2025-02-05..08, CC0)
from its cloud-optimised GeoTIFFs. Writes ortho2025.npy (bands R,G,B,NIR) and ortho2025.json into the given folder.
usage: python3 -I tools/fetch-ortho.py <out-dir>      (needs: pip install rasterio pyproj)"""
import sys, json, numpy as np, rasterio
from rasterio.merge import merge
base = 'https://coastalimagery.blob.core.windows.net/digitalcoast/SanFranciscoCA_RGBN_2025_10318/'
E0, N0, E1, N1 = 552400, 4181820, 553960, 4183220   # UTM 10N (EPSG:6339) box around 1st & Howard
srcs = [rasterio.open('/vsicurl/' + base + n) for n in ('552000e4185000n.tif', '552000e4182000n.tif')]
arr, tr = merge(srcs, bounds=(E0, N0, E1, N1), indexes=[1, 2, 3, 4])
out = sys.argv[1].rstrip('/')
np.save(out + '/ortho2025.npy', arr)
json.dump({'E0': tr.c, 'N0': tr.f, 'res': tr.a, 'w': arr.shape[2], 'h': arr.shape[1], 'crs': 'EPSG:6339'}, open(out + '/ortho2025.json', 'w'))
print(arr.shape)
