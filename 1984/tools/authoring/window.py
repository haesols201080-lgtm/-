#!/usr/bin/env python3
"""Typing aid for the view from Winston's window and for Big Brother's face.
Rows are written by hand as segments; the script checks widths and writes
art/window.art.  Nothing here is generated: every pixel is typed below."""
import os
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'art', 'window.art')
out = ['# The view from the window and the face on the posters (typed in tools/authoring/window.py).', '@group window', '']

def sprite(name, w, h, rows, pad=False):
    assert len(rows) == h, (name, len(rows), h)
    for i, r in enumerate(rows):
        if pad: assert len(r) <= w, (name, i, len(r))
        else: assert len(r) == w, (name, i, len(r), r)
    out.append(f'@sprite {name} {w}x{h}' + (' pad=1' if pad else ''))
    out.extend(r if r else '.' for r in rows)
    out.append('')

def C(p, w, *segs):
    s = ''.join(segs)
    assert len(s) == w - 2 * p, (p, len(s), w - 2 * p, s)
    return '.' * p + s + '.' * p

# ------------------------------------------------------------------ Big Brother
# black hair, heavy black moustache, ruggedly handsome, about forty-five.
# The eyes are left white: the pupils (bb_pupil) are drawn on top so that
# they can follow the onlooker.
F = lambda p, *s: C(p, 40, *s)
bb = [
    '.' * 40,
    F(13, '0' * 14),
    F(10, '000', ',' * 14, '000'),
    F(8, '00', ',,1,,,,,,,,,,,,,,1,,', '00'),
    F(7, '0', ',1,,,,,,,,,,,,,,,,,,,,1,', '0'),
    F(6, '0', ',,1,,,,,,,,,,,,,,,,,,,,1,,', '0'),
    F(6, '0', ',,,,', 't', 's' * 16, 't', ',,,,', '0'),
    F(6, '0', ',,,', 'ts', 's' * 16, 'st', ',,,', '0'),
    F(6, '0', ',,,', 't', 's' * 18, 't', ',,,', '0'),
    F(6, '0', ',,,', 't', 's', ',,,,,,', 'ssss', ',,,,,,', 's', 't', ',,,', '0'),
    F(6, '0', ',,', 'u', 't', 's', 'tttttt', 'ssss', 'tttttt', 's', 't', 'u', ',,', '0'),
    F(6, '0', ',,', 'u', 't', 's', 'u9999u', 'ssss', 'u9999u', 's', 't', 'u', ',,', '0'),
    F(6, '0', ',,', 'u', 't', 's', 'tu99ut', 'ssss', 'tu99ut', 's', 't', 'u', ',,', '0'),
    F(6, '0', ',', 'tu', 't', 's' * 7, 'stts', 's' * 7, 't', 'ut', ',', '0'),
    F(6, '0', ',', 'tu', 't', 'sss', 'u', 'sss', 'stts', 'sss', 'u', 'sss', 't', 'ut', ',', '0'),
    F(6, '0', ',', 'tu', 't', 'ssss', 'ss', 'suvvus', 'ss', 'ssss', 't', 'ut', ',', '0'),
    F(6, '0', ',', 'tu', 't', 'sss', ',' * 12, 'sss', 't', 'ut', ',', '0'),
    F(6, '0', ',', 'uu', 't', 'ss', ',' * 14, 'ss', 't', 'uu', ',', '0'),
    F(7, '0', 'uu', 't', 'sss', ',,', '`yyyyyy`', ',,', 'sss', 't', 'uu', '0'),
    F(7, '0', 'uu', 't', 'ssss', 's', 'tttttttt', 's', 'ssss', 't', 'uu', '0'),
    F(8, '0', 'u', 't', 's' * 18, 't', 'u', '0'),
    F(9, '0', 'ut', 's' * 16, 'tu', '0'),
    F(10, '0', 'uts', 's' * 12, 'stu', '0'),
    F(11, '0', 'uut', 't' * 10, 'tuu', '0'),
    F(13, '00', 'uuttttttuu', '00'),
    F(14, '0', 'vuttttttuv', '0'),
    F(14, '0', 'vuttttttuv', '0'),
    F(9, '00', '1222', 'vuttttttuv', '2221', '00'),
    F(6, '00', '1122233', '3vuttttuv3', '3322211', '00'),
    F(4, '00', '112222333', '33vuttuv33', '333222211', '00'),
    F(2, '00', '1122223333', '3333vuuv3333', '3333222211', '00'),
    F(1, '0', '11122223333', '333333vv333333', '33332222111', '0'),
]
row_plain = F(0, '0', '111222233333', '33333333333333', '333332222111', '0')
row_btn = F(0, '0', '111222233333', '333333()333333', '333332222111', '0')
while len(bb) < 48:
    bb.append(row_btn if len(bb) in (32, 37, 42, 47) else row_plain)
sprite('bb_face', 40, 48, bb)
sprite('bb_pupil', 2, 2, [',,', ',,'])

# a paper poster frame (nine-slice, corner 6) for the coloured posters
sprite('poster_frame', 16, 16, [
    '0000000000000000',
    '0999999999999990',
    '0988888888888890',
    '0989999999999890',
    '0989999999999890',
    '0989999999999890',
    '0989999999999890',
    '0989999999999890',
    '0989999999999890',
    '0989999999999890',
    '0989999999999890',
    '0989999999999890',
    '0989999999999890',
    '0988888888888890',
    '0977777777777790',
    '0000000000000000',
])

# ------------------------------------------------------------------ Ministry of Truth, a kilometre off:
# a pyramid of glittering white concrete, terrace after terrace; the three
# slogans are picked out on its face (too far to read at this size).
mt = [
    '.' * 23 + '00',
    '.' * 22 + '0~~0',
]
def terrace(p, inner, k, d=None):
    a = '.' * p + '0' + '~' * inner + '0'
    b = '.' * p + '0' + '9' * (inner - 2) + '88' + '0'
    c = '.' * p + '09' + '79' * k + '7' + '88' + '0'
    g = '.' * p + '0' + '7' * inner + '0'
    return [a, b, c, d or b, c, b, g]
# slogans: three lines of little dark marks, centred
s1 = '.' * 6 + '0' + '9' * 10 + '669699669669' + '9' * 10 + '88' + '0'
s2 = '.' * 4 + '0' + '9' * 9 + '696669966966969669' + '9' * 9 + '88' + '0'
s3 = '.' * 2 + '0' + '9' * 9 + '6966969969669669696696' + '9' * 9 + '88' + '0'
mt += terrace(18, 10, 3)
mt += terrace(16, 14, 5)
mt += terrace(14, 18, 7)
mt += terrace(12, 22, 9)
mt += terrace(10, 26, 11)
mt += terrace(8, 30, 13)
mt += terrace(6, 34, 15, s1)
mt += terrace(4, 38, 17, s2)
mt += terrace(2, 42, 19, s3)
mt += terrace(0, 46, 21)
sprite('pan_minitrue', 48, 72, mt, pad=True)

# ------------------------------------------------------------------ the far roofs of London (haze)
far = [
    '.' * 55 + '66', '.' * 55 + '66', '.' * 55 + '76', '.' * 55 + '76',
    '.' * 52 + '7' * 8,
    '.' * 52 + '7' * 8 + '.' * 36 + '7' * 18,
    '.' * 18 + '7' * 16 + '.' * 18 + '7' * 8 + '.' * 4 + '66' + '.' * 5 + '66' + '.' * 23 + '7' * 18,
    '.' * 4 + '66' + '.' * 12 + '7' * 16 + '.' * 18 + '7' * 8 + '.' * 4 + '76' + '.' * 5 + '76' + '.' * 23 + '7' * 18 + '.' * 4 + '66',
    '.' * 4 + '76' + '.' * 6 + '66' + '.' * 4 + '7' * 16 + '.' * 18 + '7' * 8 + '.' * 4 + '76' + '.' * 5 + '76' + '.' * 23 + '7' * 18 + '.' * 4 + '76' + '.' * 10 + '7' * 16,
    '.' * 4 + '76' + '.' * 6 + '76' + '.' * 4 + '7' * 16 + '.' * 18 + '7' * 8 + '7' * 20 + '.' * 16 + '7' * 18 + '.' * 4 + '76' + '.' * 10 + '7' * 16,
    '7' * 34 + '.' * 18 + '7' * 28 + '.' * 16 + '7' * 18 + '7' * 32,
    '7' * 34 + '.' * 18 + '7' * 94,
    '7' * 146,
    '7' * 160,
    '7' * 160,
    '76777' * 32,
    '7' * 160,
    '77767' * 32,
    '7' * 160,
    '6' * 160,
]
sprite('pan_far', 160, 20, far, pad=True)

# ------------------------------------------------------------------ rotting nineteenth-century houses
# A: brick, corrugated-iron roof, a window patched with cardboard.
# B: yellow stock brick, slate roof, a window boarded with card.
# C: brick, corrugated roof patched with tarpaulin; its side wall, laid bare
#    by a bomb, is shored up with baulks of timber.
A = ['.' + '0' * 28 + '.'] + ['0' + '/>' * 14 + '0'] * 7 + ['0' * 30] + [
    '0' + 'iiih' * 7 + '0', '0' + 'ihii' * 7 + '0', '0' + 'iiih' * 7 + '0',
    '0' + 'i' * 4 + '0' * 7 + 'i' * 6 + '0' * 7 + 'i' * 4 + '0',
    '0' + 'iiii' + '0Z%YYY0' + 'iiiiii' + '0Z%YYY0' + 'iiii' + '0',
    '0' + 'ihii' + '0ZYYYY0' + 'iihiii' + '0ZYYYY0' + 'iiih' + '0',
    '0' + 'iiii' + '0000000' + 'iiiiii' + '0000000' + 'iiii' + '0',
    '0' + 'iiih' + '0EFFEY0' + 'hiiiii' + '0YYYYY0' + 'ihii' + '0',
    '0' + 'iiii' + '0EFFEY0' + 'iiiiih' + '0YYYYY0' + 'iiii' + '0',
    '0' + 'ihii' + '0EEEEY0' + 'iiihii' + '0YYYYY0' + 'iiih' + '0',
    '0' + 'iiii' + '9999999' + 'iiiiii' + '9999999' + 'iiii' + '0',
    '0' + 'iiih' * 7 + '0', '0' + 'ihii' * 7 + '0', '0' + 'iiih' * 7 + '0',
    '0' + 'i' * 4 + '0' * 7 + 'i' * 6 + '0' * 7 + 'i' * 4 + '0',
    '0' + 'iiih' + '0YYYYY0' + 'iiiiii' + '0Z%YYY0' + 'ihii' + '0',
    '0' + 'iiii' + '0YYYYY0' + 'ihiiii' + '0ZYYYY0' + 'iiii' + '0',
    '0' + 'ihii' + '0000000' + 'iiiihi' + '0000000' + 'iiih' + '0',
    '0' + 'iiii' + '0YYYYY0' + 'iiiiii' + '0EFFEY0' + 'iiii' + '0',
    '0' + 'iiih' + '0YYYYY0' + 'hiiiii' + '0EFFEY0' + 'ihii' + '0',
    '0' + 'iiii' + '0YYYYY0' + 'iiiiih' + '0EEEEY0' + 'iiii' + '0',
    '0' + 'iiii' + '9999999' + 'iiiiii' + '9999999' + 'iiii' + '0',
    '0' + 'ihii' * 7 + '0', '0' + 'iiih' * 7 + '0',
    '0' + 'iiii' + 'iiiiiii' + '000000' + 'iiiiiii' + 'iiii' + '0',
    '0' + 'iiih' + 'iiihiii' + '0cddc0' + 'iihiiii' + 'iiii' + '0',
    '0' + 'ihii' + 'iiiiiii' + '0cdec0' + 'iiiiiii' + 'ihii' + '0',
    '0' + 'iiii' + 'iihiiii' + '0cddc0' + 'iiiihii' + 'iiii' + '0',
    '0' + 'iiih' + 'iiiiiii' + '0cddc0' + 'iiiiiii' + 'iiih' + '0',
    '0' + 'ihii' + 'iiiiihi' + '0cddc0' + 'ihiiiii' + 'ihii' + '0',
    '0' * 30,
]
B = ['.' * 30] * 4 + ['0' * 30] + ['0' + ('34' if i % 2 == 0 else '43') * 14 + '0' for i in range(6)] + ['0' * 30] + [
    '0' + 'EEED' * 7 + '0', '0' + 'EDEE' * 7 + '0',
    '0' + 'EEE' + '0' * 7 + 'EEEEEEEE' + '0' * 7 + 'EEE' + '0',
    '0' + 'EDE' + '0Z%YYY0' + 'EEDEEEEE' + '0Z%YYY0' + 'EDE' + '0',
    '0' + 'EEE' + '0ZYYYY0' + 'EEEEEDEE' + '0ZYYYY0' + 'EEE' + '0',
    '0' + 'EEE' + '0000000' + 'EEEEEEEE' + '0000000' + 'EEE' + '0',
    '0' + 'DEE' + '0YYYYY0' + 'EEDEEEEE' + '0YYYYY0' + 'EED' + '0',
    '0' + 'EEE' + '0YYYYY0' + 'EEEEEEEE' + '0YYYYY0' + 'EEE' + '0',
    '0' + 'EEE' + '0YYYYY0' + 'EEEEEEDE' + '0YYYYY0' + 'EEE' + '0',
    '0' + 'EEE' + 'GGGGGGG' + 'EEEEEEEE' + 'GGGGGGG' + 'EEE' + '0',
    '0' + 'EEED' * 7 + '0', '0' + 'EDEE' * 7 + '0', '0' + 'EEED' * 7 + '0',
    '0' + 'EEE' + '0' * 7 + 'EEEEEEEE' + '0' * 7 + 'EEE' + '0',
    '0' + 'EEE' + '0YYYYY0' + 'EDEEEEEE' + '0EFFEF0' + 'EEE' + '0',
    '0' + 'EDE' + '0YYYYY0' + 'EEEEEEEE' + '0FEEFE0' + 'EDE' + '0',
    '0' + 'EEE' + '0000000' + 'EEEEDEEE' + '0EFFEF0' + 'EEE' + '0',
    '0' + 'EEE' + '0Z%YYY0' + 'EEEEEEEE' + '0FEEFE0' + 'EEE' + '0',
    '0' + 'DEE' + '0ZYYYY0' + 'EEEEEEEE' + '0EFFEF0' + 'EED' + '0',
    '0' + 'EEE' + '0YYYYY0' + 'EEDEEEEE' + '0FEEFE0' + 'EEE' + '0',
    '0' + 'EEE' + 'GGGGGGG' + 'EEEEEEEE' + 'GGGGGGG' + 'EEE' + '0',
    '0' + 'EEED' * 7 + '0', '0' + 'EDEE' * 7 + '0', '0' + 'EEED' * 7 + '0',
    '0' + 'EDEE' * 7 + '0', '0' + 'EEED' * 7 + '0', '0' + 'EDEE' * 7 + '0',
    '0' * 30,
]
Cc = ['.' * 24] * 2 + ['0' * 24] + ['0' + '<>' * 11 + '0'] * 3 + [
    '0' + '<>' * 4 + '!?' * 3 + '<>' * 4 + '0', '0' + '<>' * 4 + '?!' * 3 + '<>' * 4 + '0'] + ['0' + '<>' * 11 + '0'] * 2 + ['0' * 24] + [
    '0' + 'jjji' * 5 + 'jj' + '0', '0' + 'jijj' * 5 + 'jj' + '0',
    '0' + 'jjj' + '0' * 7 + 'jj' + '0' * 7 + 'jjj' + '0',
    '0' + 'jij' + '0YYYYY0' + 'jj' + '0EFFEF0' + 'jji' + '0',
    '0' + 'jjj' + '0ZYYYY0' + 'ij' + '0FEEFE0' + 'jjj' + '0',
    '0' + 'ijj' + '0000000' + 'jj' + '0EFFEF0' + 'jij' + '0',
    '0' + 'jjj' + '0EFFEY0' + 'jj' + '0FEEFE0' + 'jjj' + '0',
    '0' + 'jji' + '0EFFEY0' + 'ji' + '0EFFEF0' + 'ijj' + '0',
    '0' + 'jjj' + '9999999' + 'jj' + '9999999' + 'jjj' + '0',
    '0' + 'jjji' * 5 + 'jj' + '0', '0' + 'jijj' * 5 + 'ij' + '0', '0' + 'jjji' * 5 + 'jj' + '0', '0' + 'ijjj' * 5 + 'jj' + '0',
    '0' + 'jjj' + '0' * 7 + 'jj' + '0' * 7 + 'jjj' + '0',
    '0' + 'jij' + '0Z%YYY0' + 'jj' + '0YYYYY0' + 'jji' + '0',
    '0' + 'jjj' + '0ZYYYY0' + 'ij' + '0YYYYY0' + 'jjj' + '0',
    '0' + 'ijj' + '0000000' + 'jj' + '0000000' + 'jij' + '0',
    '0' + 'jjj' + '0YYYYY0' + 'jj' + '0YYYYY0' + 'jjj' + '0',
    '0' + 'jji' + '0YYYYY0' + 'ji' + '0YYYYY0' + 'ijj' + '0',
    '0' + 'jjj' + '9999999' + 'jj' + '9999999' + 'jjj' + '0',
    '0' + 'jjji' * 5 + 'jj' + '0', '0' + 'jijj' * 5 + 'ij' + '0',
    '0' + 'jjjjjjjj' + '000000' + 'jjjjjjjj' + '0',
    '0' + 'jjjijjjj' + '0cddc0' + 'jjjjijjj' + '0',
    '0' + 'jijjjjij' + '0cdec0' + 'jjijjjjj' + '0',
    '0' + 'jjjjjjjj' + '0cddc0' + 'jjjjjjij' + '0',
    '0' + 'jjijjjjj' + '0cddc0' + 'ijjjjjjj' + '0',
    '0' + 'jjjjjijj' + '0cddc0' + 'jjjjjjjj' + '0',
    '0' * 24,
]
gap = ['....'] * 20 + ['2222'] * 19 + ['0000']
shore = ['........'] * 14 + [
    'cdd.....', 'cdd.....', 'cdd.....', 'cdd.....', '.cdd....', '.cdd....', '.cdd....', '.cdd....',
    '..cdd...', '..cdd...', '..cdd...', '..cdd...', 'cd.cdd..', 'cd.cdd..', 'cd.cdd..', '.cdcdd..',
    '.cd.cdd.', '.cd.cdd.', '..cdcdd.', '..cdcdd.', '..cd.cdd', '...cdcdd', '...cdcdd', '...cdcdd',
    '....cdcd', 'bbbbbbbb']
assert len(A) == 40 and len(B) == 40 and len(Cc) == 40 and len(gap) == 40 and len(shore) == 40, (len(A), len(B), len(Cc), len(shore))
sprite('pan_houses', 96, 40, [A[i] + gap[i] + B[i] + Cc[i] + shore[i] for i in range(40)])

# ------------------------------------------------------------------ a bombed site: plaster dust, rubble, willow-herb
rub = [
    '.' * 40 + 'N',
    '.' * 39 + 'NMN',
    '.' * 39 + 'MNM' + '.' * 12 + 'N',
    '.' * 12 + 'N' + '.' * 26 + 'NMN' + '.' * 10 + 'NMN',
    '.' * 11 + 'NMN' + '.' * 26 + 'H' + '.' * 11 + 'MNM',
    '.' * 11 + 'MNM' + '.' * 25 + 'BHB' + '.' * 11 + 'H',
    '.' * 12 + 'H' + '.' * 27 + 'H' + '.' * 10 + 'BHB',
    '.' * 11 + 'BHB' + '.' * 15 + 'FFFF' + '.' * 7 + 'BHB' + '.' * 10 + 'H',
    '.' * 12 + 'H' + '.' * 15 + 'FGGGGF' + '.' * 6 + 'H' + '.' * 10 + 'BHB',
    '.' * 4 + 'FFF' + '.' * 4 + 'BHB' + '.' * 12 + 'FGG9GGEF' + '.' * 4 + 'BHB' + '.' * 5 + 'FGF' + 'H',
    '.' * 2 + 'FGGGGF' + '.' * 4 + 'H' + '.' * 11 + 'FGGGGGEEEF' + '.' * 4 + 'H' + '.' * 3 + 'FGGGGGF',
    '.' + 'FGG9GGEF' + '.' * 2 + 'BHB' + '.' * 6 + 'FGGG9GGEEEEF' + '.' * 2 + 'BHB' + '.' + 'FGGGG9GEF',
    'FGGGGGEEEF' + 'FFHFF' + '.' * 2 + 'FGGGGGGGEEEDDEF' + 'FFHFFF' + 'GGGGGGEEEF' + '.' * 2 + 'FGF',
    'GG9GGEEEDDFGGGGGFFGGGGG9GGGEEEDDDEFGGGGGGGGGGGEEEEDF' + 'FGGGGEF',
    'GGGGEEEDDDGGG9GGGGGGGGGGGGEEEDDDEGGGG9GGGGGGEEEEDDDFGGG9GGEEF',
    'GEGGEEDDDCGGGGGGGEGGGGGGGEEEDDDCEGGGGGGGEGGGEEEDDDCGGGGGGEEEDF',
    'EGEEDDDCCEGGGEGGGGGGEGGGEEDDDCCEGGEGGGGGGGGEEDDDCCEGGGEGGEEDDDC',
    'DEEDDCCCDEEGEEGGEEGGEEEEDDCCCDEEEEGGEEGGEEEDDCCCDEEEEGEEEEDDCCC',
    'DDDCCCCDDDEEEEEEEEEEEDDDDCCCCDDDDEEEEEEEEDDDCCCCDDDDEEEEEDDDCCCC',
    'CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC',
]
sprite('pan_rubble', 64, 20, rub, pad=True)

# a patch of the house front opposite: soot-dark brick (16x16 tile)
sprite('pan_brick', 16, 16, [
    'hhhhghhhhhhhghhh', 'iiiiiiihiiiiiiih', 'iiiiiiihiiiiiiih', 'gggggggggggggggg',
    'iiihiiiiiiihiiii', 'iiihiiiiiiihiiii', 'gggggggggggggggg', 'iiiiiiihiiiiiiih',
    'iiiiiiihiiiiiiih', 'gggggggggggggggg', 'iiihiiiiiiihiiii', 'iiihiiiiiiihiiii',
    'gggggggggggggggg', 'iiiiiiihiiiiiiih', 'iiiiiiihiiiiiiih', 'gggggggggggggggg'])

# the torn poster on a hoarding down at street level, flapping (2 frames):
# alternately covering and uncovering the single word INGSOC
sprite('pan_hoard', 40, 14, [
    '0' * 40,
    '0' + 'd' * 38 + '0', '0' + 'ec' * 19 + '0', '0' + 'd' * 38 + '0', '0' + 'ce' * 19 + '0',
    '0' + 'd' * 38 + '0', '0' + 'ec' * 19 + '0', '0' + 'd' * 38 + '0', '0' + 'ce' * 19 + '0',
    '0' + 'd' * 38 + '0', '0' + 'ec' * 19 + '0', '0' + 'd' * 38 + '0',
    '0' * 40, '0a' + '.' * 36 + 'a0'])
out.append('''@strip pan_flap 22x12 2
0000000000000000000000 0000000000000000000000
0999999999999999999990 0999999999999999999990
0988888888888888888890 0988888888888888888890
0999999999999999999990 0999999999999990000000
0VVVVVVVVVVVVVVVVVVVV0 0VVVVVVVVVVVVV0.......
0VVVVVVVVVVVVVVVVVVV0. 0VVVVVVVVVVV00........
0VVVVVVVVVVVVVVVVVV0.. 0VVVVVVVVV00..........
099999999999999999990. 09999999900...........
0999999999999999990... 099999900.............
099999999999999990.... 0999900...............
00000000000000000..... 000000................
...................... ......................
''')

# police patrol helicopter, far off (2 frames: rotor)
out.append('''@strip heli 16x8 2
.0000000000..... ....000000......
......00........ ......00........
....000000...... ....000000......
...0>>>>>&0..... ...0>>>>>&0.....
..0>>>>>>>>00000 ..0>>>>>>>>00000
...0<<<<<<0..0.. ...0<<<<<<0..0..
....0....0...... ....0....0......
...00000000..... ...00000000.....
''')

# dust and torn paper in the wind (3 frames)
out.append('''@strip eddy 8x8 3
........ ........ ........
...7.... ....7... ........
..7..8.. ...8..7. ..7.8...
.8....7. ..7....8 .8....7.
.7....8. .8....7. ..8..9..
..8..7.. ..7..8.. .9...7..
....7... ...8.... ...7....
........ ........ ........
''')

# window joinery: painted sash frame (nine-slice, corner 8) and glazing bars
sprite('win_frame', 24, 24, [
    '000000000000000000000000',
    '0999999999999999999999 0'.replace(' ', '9'),
    '0988888888888888888887 0'.replace(' ', '9'),
    '098777777777777777777690',
    '098700000000000000000690',
    '09870...............0690',
    '09870...............0690',
    '09870...............0690',
    '09870...............0690',
    '09870...............0690',
    '09870...............0690',
    '09870...............0690',
    '09870...............0690',
    '09870...............0690',
    '09870...............0690',
    '09870...............0690',
    '09870...............0690',
    '09870...............0690',
    '09870...............0690',
    '098700000000000000000690',
    '098666666666666666666690',
    '096666666666666666666650',
    '055555555555555555555550',
    '000000000000000000000000',
])
sprite('win_bar_v', 6, 8, ['098760'] * 8)
sprite('win_bar_h', 8, 6, ['00000000', '99999999', '88888888', '77777777', '66666666', '00000000'])
sprite('win_sill', 16, 10, [
    '0000000000000000', '9999999999999999', '8888888888888888', '8888888888888888', '7777777777777777',
    '6666666666666666', '0000000000000000', 'oooooooooooooooo', 'oooooooooooooooo', 'o.o.o.o.o.o.o.o.'])

open(OUT, 'w').write('\n'.join(out))
print('wrote', OUT)
