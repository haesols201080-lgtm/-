#!/usr/bin/env python3
"""Dev helper for hand-typed art: rows whose width is off by a few pixels
are corrected by shortening/lengthening their longest run of one colour
(nearly always a flat fill the typist mis-counted).  Rows that would need
more than 3 pixels of change are reported, not touched.

usage: python3 tools/artfix.py art/file.art
"""
import sys, re, os
sys.path.insert(0, os.path.dirname(__file__))
import build

def longest_run(row, dots=False):
    best = (0, 0, 0)
    i = 0
    while i < len(row):
        j = i
        while j < len(row) and row[j] == row[i]:
            j += 1
        if j - i > best[0] and (dots or row[i] != '.'):
            best = (j - i, i, j)
        i = j
    return best

def fix(path):
    build.ERRORS.clear()
    build.parse_art(path)
    lines = open(path, encoding='utf-8').read().split('\n')
    changed = 0
    for e in build.ERRORS:
        m = re.match(r".*?:(\d+): (\S+) frame (\d+) row width (\d+) != (\d+)", e)
        if not m:
            print('skip:', e); continue
        ln, frame, got, want = int(m.group(1)), int(m.group(3)), int(m.group(4)), int(m.group(5))
        line = lines[ln - 1]
        indent = line[:len(line) - len(line.lstrip())]
        expanded = re.sub(r'«([^«»:]+|.):(\d+)»', lambda mm: mm.group(1) * int(mm.group(2)), line.strip())
        parts = expanded.split(' ')
        if frame >= len(parts):
            print('skip (frames):', e); continue
        row = parts[frame]
        d = want - len(row)
        if abs(d) > 3:
            print('too far off, fix by hand:', e); continue
        n, a, b = longest_run(row)
        if n < 4:
            n, a, b = longest_run(row, dots=True)
        if n < 2:
            print('no run to adjust:', e); continue
        if d < 0:
            row = row[:a] + row[a:b][:n + d] + row[b:]
        else:
            row = row[:a] + row[a] * (n + d) + row[b:]
        parts[frame] = row
        lines[ln - 1] = indent + ' '.join(parts)
        changed += 1
    open(path, 'w', encoding='utf-8').write('\n'.join(lines))
    build.ERRORS.clear()
    build.parse_art(path)
    print(f'{changed} rows adjusted; remaining errors: {len(build.ERRORS)}')
    for e in build.ERRORS:
        print('  ', e)

if __name__ == '__main__':
    for p in sys.argv[1:]:
        fix(p)
