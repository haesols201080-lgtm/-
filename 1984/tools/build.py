#!/usr/bin/env python3
"""NINETEEN EIGHTY-FOUR — asset & bundle builder.

All pixel art in this project is drawn by hand as palette-indexed character
grids in art/*.art.  This tool only *converts* those grids into PNG atlases;
it never invents pixels.  It also bakes the Galmuri bitmap font (OFL) into a
glyph atlas that holds exactly the characters used by the game text, and
bundles everything into one self-contained HTML file for phones.

usage:  python3 tools/build.py            (art + font + bundle)
        python3 tools/build.py preview DIR (also write 4x preview sheets)
"""
import os, re, sys, json, gzip, base64, io
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, 'art')
SRC = os.path.join(ROOT, 'src')
ASSETS = os.path.join(ROOT, 'assets')

# ---------------------------------------------------------------- palette
# One master palette shared by every asset so that light, material and
# colour stay consistent across the whole game.  '.' is transparent.
PALETTE = {
    # Airstrip One in April: cold clear light, soot on everything, colours
    # gone dull -- "no colour in anything, except the posters" (I.1).  The
    # ramps still shift in hue (shadows cool, lights a little warm) so the
    # dullness has depth; strong colour is kept for the Party: its red, the
    # blue of the overalls, the green-white of the telescreens.
    # neutral greys, cool in shadow, warm-grey in light
    '0': '#15131c', '1': '#221f2b', '2': '#312d3b', '3': '#423e4b', '4': '#55515c',
    '5': '#6a666f', '6': '#817d83', '7': '#9b9697', '8': '#b8b2ae', '9': '#d3ccc3',
    '~': '#ebe5da',
    # sooty red-brown brick
    'g': '#2e1a1c', 'h': '#482622', 'i': '#643429', 'j': '#7f4635', 'k': '#9a5d47',
    # London stock brick / stucco / sand, dulled
    'C': '#3a332b', 'D': '#564c3e', 'E': '#756751', 'F': '#978669', 'G': '#b8a684',
    # wood
    'a': '#241812', 'b': '#3a281c', 'c': '#553a27', 'd': '#714f34', 'e': '#8c6743', 'f': '#a88458',
    # Party blue overalls
    'm': '#1c2340', 'n': '#2a3660', 'p': '#3a4d83', 'q': '#5268a3', 'r': '#7a8fc2',
    # skin
    's': '#efcfae', 't': '#d6a582', 'u': '#b07a5e', 'v': '#7d5040', 'x': '#50322a', 'y': '#c98670',
    # greens, sooty olive and sage
    'z': '#1c241f', 'A': '#2b3a2e', 'B': '#3f523b', 'H': '#5a6e4b', 'J': '#7d8f63',
    # paper
    'P': '#e6dbbd', 'Q': '#cdbd98', 'R': '#a69572',
    # Party red
    'S': '#3d0e14', 'T': '#6a1519', 'U': '#9c1f20', 'V': '#c8322a', 'X': '#e2604a',
    # pink / purple (willow-herb, flushed faces), muted
    'L': '#573047', 'M': '#87506f', 'N': '#b77896',
    # the harsh blue sky, in glass
    'Y': '#1a2b45', 'Z': '#284870', '$': '#3f6d9c', '%': '#74a0c8', '&': '#b8d4e8',
    # glass grey-green
    '*': '#566e72', '+': '#86a0a0', '=': '#b8ccc8',
    # fair hair
    '#': '#7b6439', '^': '#b39b62', "'": '#dcc78e',
    # metal
    '<': '#2b3540', '>': '#475663', '/': '#74858f', '\\': '#a8b6bc',
    # brass
    '(': '#6b4f1e', ')': '#a8812f', '[': '#dcbc5e',
    # warm light
    ']': '#e9a24c', '{': '#f8d58e',
    # telescreen phosphor
    ':': '#7fa79a', ';': '#bfdccf', '}': '#e3f2ea',
    # extra darks for hair / ink
    ',': '#2a1b16', '-': '#141a2b', '_': '#44192a',
    # flesh in shadow / lips
    '`': '#94594a', '|': '#dcb08e',
    # olive drab (Eurasian uniform, tarpaulin)
    '?': '#4a482e', '!': '#6a673f',
    # ink blue-black
    '"': '#1d2840',
    # ground ramps, finer than the master greys so a pavement or a road can
    # vary without turning into a patchwork: sooty York stone (warm grey),
    # tarmac (cool near-black), London clay soil, setts (blue-grey granite)
    'α': '#57524f', 'β': '#67615c', 'γ': '#756e67', 'δ': '#837b72', 'ε': '#92897e', 'ζ': '#a39a8d',
    'ρ': '#232228', 'σ': '#2b2a31', 'τ': '#33323a', 'υ': '#3d3c44', 'φ': '#4a4950', 'χ': '#5b5a60',
    'κ': '#2c241d', 'λ': '#3a2f25', 'μ': '#4a3d30', 'ν': '#5b4c3b', 'ξ': '#6e5d49',
    'π': '#2e3038', 'ψ': '#3c3f48', 'ω': '#4c4f58', 'ϑ': '#5f626b', 'ϕ': '#767880',
}

def hex2rgba(h):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)

PAL_RGBA = {k: hex2rgba(v) for k, v in PALETTE.items()}
PAL_RGBA['.'] = (0, 0, 0, 0)
# translucent inks for hand-placed shadows and glints
PAL_RGBA['o'] = (20, 16, 34, 85)     # soft shadow, cool
PAL_RGBA['O'] = (20, 16, 34, 150)    # deep shadow
PAL_RGBA['W'] = (255, 250, 235, 90)  # glint / light

class ArtError(Exception):
    pass

ERRORS = []

# ---------------------------------------------------------------- parsing
def parse_art(path):
    """Return list of sprite dicts {name,w,h,pixels,group,anchor,meta}."""
    sprites = []
    group = os.path.splitext(os.path.basename(path))[0]
    local = {}
    cur = None
    rows = []
    fname = os.path.relpath(path, ROOT)
    composes = []

    def finish():
        nonlocal cur, rows
        if cur is None:
            return
        kind = cur['kind']
        w, h, n = cur['w'], cur['h'], cur.get('n', 1)
        if kind == 'compose':
            composes.append(cur)
            cur = None; rows = []
            return
        if len(rows) != h:
            raise ArtError(f"{fname}:{cur['line']}: {cur['name']} expects {h} rows, got {len(rows)}")
        frames = [[] for _ in range(n)]
        for ln, r in rows:
            parts = r.split(' ') if n > 1 else [r]
            if len(parts) != n:
                ERRORS.append(f"{fname}:{ln}: {cur['name']} row needs {n} frames separated by single spaces, got {len(parts)}")
                parts = (parts + ['.' * w] * n)[:n]
            for fi, p in enumerate(parts):
                # pad=1: trailing transparent pixels may be left off a row
                if cur['meta'].get('pad') == '1' and len(p) < w:
                    p = p + '.' * (w - len(p))
                if len(p) != w:
                    ERRORS.append(f"{fname}:{ln}: {cur['name']} frame {fi} row width {len(p)} != {w}: '{p}'")
                    p = (p + '.' * w)[:w]
                for ch in p:
                    if ch != '.' and ch not in PAL_RGBA and ch not in local:
                        ERRORS.append(f"{fname}:{ln}: unknown colour char '{ch}' in {cur['name']}")
                frames[fi].append(p)
        for fi in range(n):
            nm = cur['name'] if n == 1 else f"{cur['name']}_{fi}"
            sprites.append(dict(name=nm, w=w, h=h, pixels=frames[fi], group=cur['group'],
                                anchor=cur.get('anchor'), local=dict(local), meta=cur.get('meta', {})))
        cur = None; rows = []

    with open(path, encoding='utf-8') as f:
        for ln, raw in enumerate(f, 1):
            line = raw.rstrip('\n').rstrip('\r')
            if cur is not None and cur['kind'] == 'compose' and line.startswith('  '):
                cur['layers'].append(line.strip()); continue
            if line.startswith('@'):
                finish()
                parts = line.split()
                cmd = parts[0][1:]
                if cmd == 'group':
                    group = parts[1]
                elif cmd == 'pal':
                    for kv in parts[1:]:
                        k, v = kv.split('=')
                        local[k] = hex2rgba(v)
                elif cmd in ('sprite', 'tile', 'strip', 'compose'):
                    name = parts[1]
                    if cmd == 'tile':
                        w, h, n = 16, 16, 1
                        rest = parts[2:]
                    elif cmd == 'strip':
                        w, h = map(int, parts[2].split('x')); n = int(parts[3]); rest = parts[4:]
                    else:
                        w, h = map(int, parts[2].split('x')); n = 1; rest = parts[3:]
                    cur = dict(kind=cmd, name=name, w=w, h=h, n=n, line=ln, group=group, layers=[], meta={})
                    for r in rest:
                        if r.startswith('anchor='):
                            ax, ay = r[7:].split(',')
                            cur['anchor'] = (int(ax), int(ay))
                        elif '=' in r:
                            k, v = r.split('=', 1)
                            cur['meta'][k] = v
                else:
                    raise ArtError(f"{fname}:{ln}: unknown directive @{cmd}")
                continue
            s = line.strip()
            if s.startswith('# ') or s == '#':
                continue
            if cur is None:
                if s == '' or s.startswith('#'):
                    continue
                raise ArtError(f"{fname}:{ln}: pixel row outside a sprite: '{s[:30]}'")
            if s == '' :
                continue
            # «X:N» is typing shorthand for N pixels of colour X («XY:N» repeats XY)
            s = re.sub(r'«([^«»:]+|.):(\d+)»', lambda m: m.group(1) * int(m.group(2)), s)
            rows.append((ln, s))
    finish()
    return sprites, composes

def sprite_image(sp):
    img = Image.new('RGBA', (sp['w'], sp['h']), (0, 0, 0, 0))
    px = img.load()
    for y, row in enumerate(sp['pixels']):
        for x, ch in enumerate(row):
            if ch == '.':
                continue
            px[x, y] = sp['local'].get(ch) or PAL_RGBA.get(ch, (255, 0, 255, 255))
    return img

def build_composes(composes, images, sprites_by_name):
    """@compose stacks already hand-drawn layers (e.g. a head over a body)."""
    out = []
    for c in composes:
        img = Image.new('RGBA', (c['w'], c['h']), (0, 0, 0, 0))
        for lay in c['layers']:
            p = lay.split()
            nm = p[0]; dx = int(p[1]); dy = int(p[2]); flip = 'flip' in p[3:]
            if nm not in images:
                raise ArtError(f"compose {c['name']}: missing layer {nm}")
            li = images[nm]
            if flip:
                li = li.transpose(Image.FLIP_LEFT_RIGHT)
            # layers may hang over the frame edge (a raised hand, a bob):
            # only the part inside the frame is kept
            box = (max(0, -dx), max(0, -dy), min(li.width, c['w'] - dx), min(li.height, c['h'] - dy))
            if box[2] > box[0] and box[3] > box[1]:
                img.alpha_composite(li.crop(box), (max(0, dx), max(0, dy)))
        out.append((c, img))
    return out

# ---------------------------------------------------------------- packing
def pack(items, width=1024):
    """Simple shelf packer.  items: list of (name, img)."""
    items = sorted(items, key=lambda t: (-t[1].height, -t[1].width, t[0]))
    x = y = 0; shelf = 0; pos = {}
    for name, img in items:
        w, h = img.size
        if x + w > width:
            x = 0; y += shelf + 1; shelf = 0
        pos[name] = (x, y)
        x += w + 1
        shelf = max(shelf, h)
    H = y + shelf
    sheet = Image.new('RGBA', (width, max(1, H)), (0, 0, 0, 0))
    for name, img in items:
        sheet.alpha_composite(img, pos[name])
    return sheet, pos

def build_art(preview_dir=None):
    files = sorted(f for f in os.listdir(ART) if f.endswith('.art'))
    all_sprites = []
    all_composes = []
    for f in files:
        sp, co = parse_art(os.path.join(ART, f))
        for s in sp:
            s['file'] = f
        for c in co:
            c['file'] = f
        all_sprites += sp
        all_composes += co
    if ERRORS:
        raise ArtError('\n'.join(ERRORS))
    names = {}
    for s in all_sprites:
        if s['name'] in names:
            raise ArtError(f"duplicate sprite name {s['name']} ({s['file']} and {names[s['name']]})")
        names[s['name']] = s['file']
    images = {s['name']: sprite_image(s) for s in all_sprites}
    meta = {s['name']: s for s in all_sprites}
    for c, img in build_composes(all_composes, images, meta):
        if c['name'] in images:
            raise ArtError(f"duplicate compose name {c['name']}")
        images[c['name']] = img
        meta[c['name']] = dict(name=c['name'], w=c['w'], h=c['h'], group=c['group'],
                               anchor=c.get('anchor'), meta=c.get('meta', {}), file=c['file'])
    groups = {}
    for n, img in images.items():
        groups.setdefault(meta[n]['group'], []).append((n, img))
    atlas = {'groups': [], 'sprites': {}}
    for g in sorted(groups):
        widest = max(i.width for _, i in groups[g])
        sheet, pos = pack(groups[g], width=max(512, min(2048, 1 << (widest - 1).bit_length())))
        if widest > sheet.width:
            raise ArtError(f'group {g} has sprite wider than sheet')
        sheet.save(os.path.join(ASSETS, f'{g}.png'), optimize=True)
        atlas['groups'].append(g)
        for n, (x, y) in pos.items():
            m = meta[n]
            a = m.get('anchor')
            entry = [g, x, y, images[n].width, images[n].height]
            if a or m.get('meta'):
                entry.append(list(a) if a else None)
            if m.get('meta'):
                entry.append(m['meta'])
            atlas['sprites'][n] = entry
    with open(os.path.join(ASSETS, 'atlas.json'), 'w') as f:
        json.dump(atlas, f, separators=(',', ':'), sort_keys=True)
    print(f"art: {len(images)} sprites in {len(groups)} atlases from {len(files)} files")
    if preview_dir:
        write_previews(preview_dir, images, meta)
    return atlas

def write_previews(d, images, meta, scale=4):
    os.makedirs(d, exist_ok=True)
    byfile = {}
    for n, img in images.items():
        byfile.setdefault(meta[n]['file'], []).append(n)
    for f, ns in byfile.items():
        ns = sorted(ns, key=lambda n: list(images).index(n))
        cols_w = 1100
        x = y = 8; rowh = 0
        placements = []
        for n in ns:
            im = images[n]
            w, h = im.width * scale, im.height * scale + 12
            if x + w > cols_w:
                x = 8; y += rowh + 8; rowh = 0
            placements.append((n, x, y)); x += max(w, 60) + 8; rowh = max(rowh, h)
        H = y + rowh + 8
        sheet = Image.new('RGBA', (cols_w + 200, H), (58, 56, 64, 255))
        dr = ImageDraw.Draw(sheet)
        for n, x, y in placements:
            im = images[n].resize((images[n].width * scale, images[n].height * scale), Image.NEAREST)
            sheet.alpha_composite(im, (x, y + 12))
            dr.text((x, y), n[:22], fill=(220, 220, 200, 255))
        sheet.save(os.path.join(d, f.replace('.art', '.png')))

# ---------------------------------------------------------------- font
def collect_text_chars():
    chars = set(chr(c) for c in range(32, 127))
    for base, _, fs in os.walk(SRC):
        for f in fs:
            if f.endswith('.js'):
                with open(os.path.join(base, f), encoding='utf-8') as h:
                    chars |= set(h.read())
    chars |= set('…—·「」『』“”‘’※←→↑↓')
    return chars

def build_font(name, chars, key):
    with gzip.open(os.path.join(ROOT, 'tools', 'fontdata', f'{name}.json.gz'), 'rt') as f:
        data = json.load(f)
    glyphs = data['glyphs']
    asc, desc = data['ascent'], data['descent']
    lh = asc + desc
    cells = []
    missing = []
    for ch in sorted(chars):
        cp = ord(ch)
        g = glyphs.get(str(cp))
        if g is None:
            if cp >= 32 and ch not in '\n\r\t':
                missing.append(ch)
            continue
        cells.append((ch, g))
    # each glyph stored in a cell of (bbw x lh) positioned relative to baseline
    cols = 64
    cw = max(max(g[1] for _, g in cells), 1)
    sheet_w = cols * (cw + 1)
    rows = (len(cells) + cols - 1) // cols
    sheet = Image.new('RGBA', (sheet_w, rows * (lh + 1)), (0, 0, 0, 0))
    px = sheet.load()
    metrics = {}
    for i, (ch, g) in enumerate(cells):
        dw, bw, bh, bx, by, bits = g
        cx = (i % cols) * (cw + 1)
        cy = (i // cols) * (lh + 1)
        bpr = ((bw + 7) // 8) * 2  # hex chars per row
        top = asc - (by + bh)
        for r in range(bh):
            rowhex = bits[r * bpr:(r + 1) * bpr]
            if not rowhex:
                continue
            v = int(rowhex, 16)
            nbits = len(rowhex) * 4
            for c in range(bw):
                if v & (1 << (nbits - 1 - c)):
                    yy = cy + top + r
                    if 0 <= top + r < lh:
                        px[cx + c, yy] = (255, 255, 255, 255)
        metrics[ch] = [cx, cy, dw, bx, bw]
    sheet.save(os.path.join(ASSETS, f'font_{key}.png'), optimize=True)
    if missing:
        print(f"font {name}: missing glyphs: {''.join(sorted(set(missing)))[:80]}")
    print(f"font {name}: {len(cells)} glyphs, line {lh}px")
    return {'lh': lh, 'asc': asc, 'm': metrics}

# ---------------------------------------------------------------- bundle
def read_manifest():
    with open(os.path.join(SRC, 'manifest.txt')) as f:
        return [l.strip() for l in f if l.strip() and not l.startswith('#')]

def b64png(path):
    with open(path, 'rb') as f:
        return 'data:image/png;base64,' + base64.b64encode(f.read()).decode()

def build_bundle(atlas, fonts):
    js = []
    for rel in read_manifest():
        with open(os.path.join(SRC, rel), encoding='utf-8') as f:
            js.append(f'// ---- {rel}\n' + f.read())
    images = {g: b64png(os.path.join(ASSETS, f'{g}.png')) for g in atlas['groups']}
    for fn in fonts:
        images['font_' + fn] = b64png(os.path.join(ASSETS, f'font_{fn}.png'))
    with open(os.path.join(ROOT, 'index.html'), encoding='utf-8') as f:
        shell = f.read()
    boot = ('window.__BUNDLE__=' + json.dumps({'atlas': atlas, 'fonts': fonts, 'images': images},
                                              separators=(',', ':'), ensure_ascii=False) + ';')
    start = shell.index('<!--DEV-SCRIPTS-->')
    end = shell.index('<!--/DEV-SCRIPTS-->') + len('<!--/DEV-SCRIPTS-->')
    out = shell[:start] + '<script>' + boot + '</script>\n<script>\n' + '\n'.join(js).replace('</script', '<\\/script') + '\n</script>' + shell[end:]
    dst = os.path.join(ROOT, 'NineteenEightyFour.html')
    with open(dst, 'w', encoding='utf-8') as f:
        f.write(out)
    print(f"bundle: {os.path.relpath(dst, ROOT)} {len(out)//1024} KB")

def write_dev_manifest(atlas, fonts):
    # dev mode: index.html loads src/*.js and this file (no inlined images)
    with open(os.path.join(ASSETS, 'dev_bundle.js'), 'w', encoding='utf-8') as f:
        f.write('window.__BUNDLE__=' + json.dumps({'atlas': atlas, 'fonts': fonts, 'images': None},
                                                  separators=(',', ':'), ensure_ascii=False) + ';\n')
        f.write('window.__DEV_SCRIPTS__=' + json.dumps(read_manifest()) + ';\n')

def main():
    os.makedirs(ASSETS, exist_ok=True)
    preview = None
    if len(sys.argv) > 2 and sys.argv[1] == 'preview':
        preview = sys.argv[2]
    try:
        atlas = build_art(preview)
    except ArtError as e:
        print('ART ERROR:', e); sys.exit(1)
    chars = collect_text_chars()
    fonts = {'g11': build_font('galmuri11', chars, 'g11'), 'g9': build_font('galmuri9', chars, 'g9'),
             'g11b': build_font('galmuri11b', chars, 'g11b')}
    write_dev_manifest(atlas, fonts)
    build_bundle(atlas, fonts)

if __name__ == '__main__':
    main()
