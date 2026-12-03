#!/usr/bin/env python3
"""Typing aid for the 48x48 portraits.  Every row below is hand-written as
segments; this script only checks that each row is centred (content length
= 48 - 2*pad) and writes art/portraits.art.  No pixels are generated."""
import os, sys
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'art', 'portraits.art')

def R(p, *segs, sym=True):
    s = ''.join(segs)
    if sym and len(s) != 48 - 2 * p:
        raise SystemExit(f'row pad {p}: content {len(s)} != {48 - 2 * p}: {s}')
    return '.' * p + s

# ------------------------------------------------------------------ Winston
def winston(eyes='n', mouth='n', brows='n', sweat=False):
    H = "'"
    face = {
        14: 'ss#####ssssss#####ss', 15: 'sstttttsssssstttttss',
        16: 'stu9119tsssst9119uts', 17: 'sttuuutsssssstuuutts',
    }
    if brows == 't':
        face[13] = 'ssss##ssssssss##ssss'; face[14] = 'ss###ssssssssss###ss'
    if brows == 'a':
        face[13] = 'ss##ssssssssssss##ss'; face[14] = 'ssss###ssssss###ssss'
    if eyes == 't':
        face[16] = 'st99199tsssst99199ts'; face[17] = 'stt999tssssst999ttss'
    if eyes == 's':
        face[15] = 'ssuuuuusssssuuuuusss'; face[16] = 'stu1111tsssst1111uts'
    m22, m23, m24, m25 = 't`yyyy`t', 's``````s', 'ssyyyyss', 'ssssssss'
    if mouth == 't':
        m22, m24 = 'tttttttt', 'ssttttss'
    rows = [
        '',
        R(18, '0' * 12),
        R(15, '000', H * 12, '000'),
        R(13, '00', H * 18, '00'),
        R(12, '0', "''''''^''''''''^''''''", '0'),
        R(11, '0', "''^'''''^^''''''^'''''^'", '0'),
        R(10, '0', "'^^''''^^''''''^^'''''^^''", '0'),
        R(10, '0', "^^'''^^'''''^^^''''^^''^^^", '0'),
        R(9, '0', "#^^''^^#^''''^^#^'''^^#^''^#", '0'),
        R(9, '0', "##^^^##^^^''^^##^^''^^##^^##", '0'),
        R(9, '0', "###^^tt^^^'^^^^^^'^^^tt^^###", '0'),
        R(9, '0', '##^', 'tt', 's' * 18, 'tt', '^##', '0'),
        R(9, '0', '##^', 't', ('s' * 18 + ('&s' if sweat else 'ss')), 't', '^##', '0'),
        R(9, '0', '#^#', 't', face.get(13, 's' * 18 + ('%s' if sweat else 'ss')), 't', '#^#', '0'),
        R(9, '0', '#^#', 't', face[14], 't', '#^#', '0'),
        R(9, '0', '##^', 't', face[15], 't', '^##', '0'),
        R(9, '0', '#^#', 't', face[16], 't', '#^#', '0'),
        R(9, '0', '#tu', 't', face[17], 't', 'ut#', '0'),
        R(9, '0', '#ts', 't', 'ss', 'sssss', 'ssutss', 'sssss', 'ss', 't', 'st#', '0'),
        R(9, '0', '#tu', 't', 'ts', 'syyss', 'suttus', 'ssyys', 'st', 't', 'ut#', '0'),
        R(9, '0', '#uu', 't', 'ts', 'sssss', 'suvvus', 'sssss', 'st', 't', 'uu#', '0'),
        R(9, '0', '##0', 't', 'tt', 'sssss', 'ssttss', 'sssss', 'tt', 't', '0##', '0'),
        R(10, '0', '#0', 'u', 'ut', 'tsss', m22, 'ssst', 'tu', 'u', '0#', '0'),
        R(10, '0', '#0', 'u', 'ut', 'tsss', m23, 'ssst', 'tu', 'u', '0#', '0'),
        R(11, '00', 'u', 'tu', 'tsss', m24, 'ssst', 'ut', 'u', '00'),
        R(12, '0', 'u', 'ttu', 'sss', m25, 'sss', 'utt', 'u', '0'),
        R(13, '0', 'utt', 'sus', 'ssssssss', 'sus', 'ttu', '0'),
        R(14, '0', 'utttsssssssssstttu', '0'),
        R(15, '0', 'uutttsssssstttuu', '0'),
        R(16, '00', 'uuttttttttuu', '00'),
        R(18, '00', 'uuvvvvuu', '00'),
        R(19, '0', 'uuttttuu', '0'),
        R(19, '0', 'vuttttuv', '0'),
        R(19, '0', 'vuttttuv', '0'),
        # "a smallish, frail figure": narrow shoulders that slope away from a
        # thin neck, the overalls hanging loose on him
        R(15, '00', 'nn', '0', 'vuttttuv', '0', 'nn', '00'),
        R(13, '00', 'nppq', 'r', 'vuttttuv', 'r', 'qppn', '00'),
        R(11, '00', 'nnpppqq', 'r', 'vttttv', 'r', 'qqpppnn', '00'),
        R(10, '0', 'nnnppqqqqq', 'r', 'vttv', 'r', 'qqqqqppnnn', '0'),
        R(9, '0', 'nnnppqqqqqqq', 'r', 'vv', 'r', 'qqqqqqqppnnn', '0'),
        R(8, '0', 'nnnppqqqqqqqqr', '<>', 'rqqqqqqqqppnnn', '0'),
        R(7, '0', 'nnnppqqqqqqqqqr', '<>', 'rqqqqqqqqqppnnn', '0'),
        R(7, '0', 'nn', 'nnnnnnnnn', 'qqq', 'r', '<>', 'rqqqqqqqqqppnnn', '0'),
        R(7, '0', 'nn', 'n', 'ppppppp', 'n', 'qqq', 'r', '<>', 'rqqqqqqqqqppnnn', '0'),
        R(7, '0', 'nn', 'n', 'ppppppp', 'n', 'qqq', 'r', '<>', 'rqqqqqqqqqppnnn', '0'),
        R(7, '0', 'nn', 'n', 'ppppppp', 'n', 'qqq', 'r', '<>', 'rqqqqqqqqqppnnn', '0'),
        R(7, '0', 'nn', 'nnnnnnnnn', 'qqq', 'r', '<>', 'rqqqqqqqqqppnnn', '0'),
        R(7, '0', 'nnnppqqqqqqqqqr', '<>', 'rqqqqqqqqqppnnn', '0'),
        R(7, '0', 'nnnppqqqqqqqqqr', '<>', 'rqqqqqqqqqppnnn', '0'),
    ]
    if mouth == 's':   # mouth wide open, shouting
        rows[22] = R(10, '0', '#0', 'u', 'ut', 'tss', '`00000000`', 'sst', 'tu', 'u', '0#', '0')
        rows[23] = R(10, '0', '#0', 'u', 'ut', 'tss', '`0STTTTS0`', 'sst', 'tu', 'u', '0#', '0')
        rows[24] = R(11, '00', 'u', 'tu', 'tsss', '`0TTTT0`', 'ssst', 'ut', 'u', '00')
        rows[25] = R(12, '0', 'u', 'ttu', 'sss', 's`0000`s', 'sss', 'utt', 'u', '0')
    return rows

# ------------------------------------------------------------------ O'Brien
def obrien(look='n'):
    eye = 's9119s' if look == 'n' else 's9911s'
    rows = [
        '',
        R(17, '0' * 14),
        R(14, '000', ',,,2,,,,,,,2,,', '000'),
        R(12, '00', ',,2,,' * 4, '00'),
        R(11, '0', ',,,2,,' * 4, '0'),
        R(10, '0', ',,2,,,' * 4, ',,', '0'),
        R(10, '0', '2,,,,2' * 4, ',,', '0'),
        R(10, '0', '3,', 't', 's' * 20, 't', ',3', '0'),
        R(10, '0', '3,', 'ts', 's' * 18, 'st', ',3', '0'),
        R(10, '0', '3,', 't', 's' * 20, 't', ',3', '0'),
        R(10, '0', ',3', 't', 'ss', 'uuuu', 'ssssssss', 'uuuu', 'ss', 't', '3,', '0'),
        R(10, '0', ',3', 't', 's', ',,,,,,', 'ssssss', ',,,,,,', 's', 't', '3,', '0'),
        R(10, '0', ',/', 'ts', '////////', 'ss', '////////', 'st', '/,', '0'),
        R(10, '0', 'tu', 't', 's', '/', '&' + eye[1:], '/', 'ss', '/', '&' + eye[1:], '/', 's', 't', 'ut', '0'),
        R(10, '0', 'tu', 't', 's', '/', 'suuuus', '/', 'ss', '/', 'suuuus', '/', 's', 't', 'ut', '0'),
        R(10, '0', 'tu', 't', 's', '////////', 'tt', '////////', 's', 't', 'ut', '0'),
        R(10, '0', 'uu', 't', 'syyysss', 'suttus', 'sssyyys', 't', 'uu', '0'),
        R(10, '0', '0u', 't', 'syyyss', 'suvvvvus', 'ssyyys', 't', 'u0', '0'),
        R(11, '0', 'u', 't', 'ssssss', 'ssttttss', 'ssssss', 't', 'u', '0'),
        R(11, '0', 'u', 't', 'ssus', 'ssssssssssss', 'suss', 't', 'u', '0'),
        R(11, '0', 'u', 't', 'ssus', 's``````````s', 'suss', 't', 'u', '0'),
        R(11, '0', 'u', 't', 'sssu', 'ss`yyyyyy`ss', 'usss', 't', 'u', '0'),
        R(11, '0', 'u', 't', 's' * 20, 't', 'u', '0'),
        R(11, '0', 'u', 'ts', 'ssuss', 'ssssssss', 'ssuss', 'st', 'u', '0'),
        R(12, '0', 'ut', 's' * 18, 'tu', '0'),
        R(12, '0', 'uts', 's' * 16, 'stu', '0'),
        R(13, '0', 'uuts', 's' * 12, 'stuu', '0'),
        R(14, '0', 'uutt', 's' * 10, 'ttuu', '0'),
        R(15, '0', 'uu', 't' * 12, 'uu', '0'),
        R(13, '0', 'vuu', 't' * 14, 'uuv', '0'),
        R(13, '0', 'vu', 't' * 16, 'uv', '0'),
        R(13, '0', 'vu', 't' * 16, 'uv', '0'),
        R(9, '00', '1222', 'v', 'u', 't' * 14, 'u', 'v', '2221', '00'),
        R(6, '00', '112222333', 'v', 'u', 't' * 10, 'u', 'v', '333222211', '00'),
        R(4, '00', '11122223333', '3', 'v', 'u', 't' * 8, 'u', 'v', '3', '33332222111', '00'),
        R(3, '0', '111222233333', '33', 'v', 'u', 't' * 8, 'u', 'v', '33', '333332222111', '0'),
        R(2, '0', '1112222333333', '333', 'vu', 'tttttt', 'uv', '333', '3333332222111', '0'),
        R(1, '0', '11122223333333', '3333', 'vu', 'tttt', 'uv', '3333', '33333332222111', '0'),
        R(1, '0', '11122223333333', '33333', 'v', 'uttu', 'v', '33333', '33333332222111', '0'),
        R(0, '0', '111222233333333', '333333', 'v', 'tt', 'v', '333333', '333333332222111', '0'),
        R(0, '0', '111222233333333', '3333333', 'vv', '3333333', '333333332222111', '0'),
    ]
    body = R(0, '0', '1112222', '3' * 15, '<>', '3' * 15, '2222111', '0')
    seam = R(0, '0', '1112222', '3' * 5, '2' * 9, '3', '<>', '3' * 15, '2222111', '0')
    while len(rows) < 48:
        rows.append(seam if len(rows) in (42, 46) else body)
    return rows

# ------------------------------------------------------------------ the dark-haired girl
def julia(look='n'):
    eyeL, eyeR = ('u9,,0', 'u9,,0') if look == 'n' else ('0,,9u', '0,,9u')
    rows = [
        '',
        R(17, '0' * 14),
        R(14, '000', ',,_,,,,,,,,_,,', '000'),
        R(12, '00', ',_,,,' * 4, '00'),
        R(11, '0', ',,_,,,' * 4, '0'),
        R(10, '0', ',_,,,,' * 4, ',,', '0'),
        R(9, '0', ',,,_,,' * 4, ',,,,', '0'),
        R(9, '0', ',,_,,', ',,,', 't', 's' * 10, 't', ',,,', ',,_,,', '0'),
        R(9, '0', ',_,,,', ',,', 't', 's' * 12, 't', ',,', ',,,_,', '0'),
        R(9, '0', ',,_,,', 't', 's' * 16, 't', ',,_,,', '0'),
        R(9, '0', ',_,,,', 's', ',,,,', 's' * 8, ',,,,', 's', ',,,_,', '0'),
        R(9, '0', ',,_,,', 's', 'tttt', 's' * 8, 'tttt', 's', ',,_,,', '0'),
        R(9, '0', ',_,,,', 's', eyeL, 'ssssss', eyeR, 's', ',,,_,', '0'),
        R(9, '0', ',,_,,', 's', 'tuuut', 'ssssss', 'tuuut', 's', ',,_,,', '0'),
        R(9, '0', ',_,,,', 's', 'susss', 'ssttss', 'sssus', 's', ',,,_,', '0'),
        R(9, '0', ',,_,,', 's', 'sysus', 'ssuuss', 'susys', 's', ',,_,,', '0'),
        R(9, '0', ',_,,,', 's', 'sssss', 'suvvus', 'sssss', 's', ',,,_,', '0'),
        R(9, '0', ',,_,,', 't', 'sssss', 'ssssss', 'sssss', 't', ',,_,,', '0'),
        R(9, '0', ',_,,,', 't', 'ssss', '`UVVVVU`', 'ssss', 't', ',,,_,', '0'),
        R(9, '0', ',,_,,', 't', 'ssss', 's`UUUU`s', 'ssss', 't', ',,_,,', '0'),
        R(9, '0', ',_,,,', 'u', 'tsss', 'ssssssss', 'ssst', 'u', ',,,_,', '0'),
        R(9, '0', ',,_,,', 'u', 'tt', 's' * 12, 'tt', 'u', ',,_,,', '0'),
        R(9, '0', ',_,,,', '0', 'utt', 's' * 10, 'ttu', '0', ',,,_,', '0'),
        R(9, '0', ',,,_,', ',,', '0', 'uts', 's' * 6, 'stu', '0', ',,', ',_,,,', '0'),
        R(9, '0', ',_,,,', ',,,', '0', 'uuttttttuu', '0', ',,,', ',,,_,', '0'),
        R(9, '0', ',,,_,', ',,,,,', '0', 'uttttu', '0', ',,,,,', ',_,,,', '0'),
        R(9, '0', ',_,,,', ',,,,,', '0', 'uttttu', '0', ',,,,,', ',,,_,', '0'),
        R(9, '0', ',,,_,', ',,,,,', '0', 'vuttuv', '0', ',,,,,', ',_,,,', '0'),
        R(7, '00', ',_,,,,_,', 'nnp', 'r', 'vuttuv', 'r', 'pnn', ',_,,,,_,', '00'),
        R(5, '00', ',,_,,,,,,', 'nnppq', 'r', 'vttv', 'r', 'qppnn', ',,,,,,_,,', '00'),
        R(4, '0', ',,,_,,,,,,', 'nnppqqq', 'r', 'vv', 'r', 'qqqppnn', ',,,,,,_,,,', '0'),
        R(3, '0', 'nnn', ',,_,,,,', 'pppqqqqqr', '<>', 'rqqqqqppp', ',,,,_,,', 'nnn', '0'),
        R(2, '0', 'nnnn', ',,_,,', 'ppqqqqqqqqr', '<>', 'rqqqqqqqqpp', ',,_,,', 'nnnn', '0'),
        R(1, '0', 'nnnn', ',_,,', 'pppqqqqqqqqqr', '<>', 'rqqqqqqqqqppp', ',,_,', 'nnnn', '0'),
        R(0, '0', 'nnnnnp', ',,,', 'ppqqqqqqqqqqr', '<>', 'rqqqqqqqqqqpp', ',,,', 'pnnnnn', '0'),
        R(0, '0', 'nnnnnpp', ',,', 'pqqqqqqqqqqqr', '<>', 'rqqqqqqqqqqqp', ',,', 'ppnnnnn', '0'),
    ]
    body = R(0, '0', 'nnnnnppp', 'q' * 13, 'r', '<>', 'r', 'q' * 13, 'pppnnnnn', '0')
    while len(rows) < 48:
        rows.append(body)
    return rows

# ------------------------------------------------------------------ the little sandy-haired woman
def sandy(expr='n'):
    f = {14: ('s', 'yyss', 'suttus', 'ssyy', 's'), 15: ('s', 'ssss', 'ssvvss', 'ssss', 's'),
         17: ('ssss', 's``````s', 'ssss'), 18: ('ssss', 'ssttttss', 'ssss'),
         11: ('s', 'u919', 'ssssss', '919u', 's')}
    if expr == 'p':     # flushed bright pink, mouth opening and shutting
        f[14] = ('y', 'yyyy', 'yuttuy', 'yyyy', 'y'); f[15] = ('y', 'yyyy', 'ysvvsy', 'yyyy', 'y')
        f[17] = ('ysss', 's`0000`s', 'sssy'); f[18] = ('ssss', 'ss`00`ss', 'ssss')
        f[11] = ('s', 'u9119'[:4], 'ssssss', '9119'[:4], 's')
    rows = [
        '',
        R(18, '0' * 12),
        R(15, '000', 'GGFGGGGGFGGG', '000'),
        R(13, '00', 'GFGGG' * 3 + 'GFG', '00'),
        R(12, '0', 'GGFGGEG' * 3 + 'G', '0'),
        R(11, '0', 'FGGGEGGF' * 3, '0'),
        R(11, '0', 'GEGGFGGE' * 3, '0'),
        R(11, '0', 'EGF', 't', 's' * 16, 't', 'FGE', '0'),
        R(11, '0', 'EFE', 't', 's' * 16, 't', 'EFE', '0'),
        R(11, '0', 'EFE', 't', 's', 'EEEE', 's' * 6, 'EEEE', 's', 't', 'EFE', '0'),
        R(11, '0', 'EEu', 't', 's', 'tttt', 's' * 6, 'tttt', 's', 't', 'uEE', '0'),
        R(11, '0', 'Etu', 't', *f[11], 't', 'utE', '0'),
        R(11, '0', 'Etu', 't', 's', 'tuut', 's' * 6, 'tuut', 's', 't', 'utE', '0'),
        R(11, '0', 'Eut', 't', 's', 'ssss', 'ssutss', 'ssss', 's', 't', 'tuE', '0'),
        R(12, '0', 'Eu', 't', *f[14], 't', 'uE', '0'),
        R(12, '0', 'Eu', 't', *f[15], 't', 'uE', '0'),
        R(13, '0', 'u', 't', 's' * 16, 't', 'u', '0'),
        R(13, '0', 'u', 't', *f[17], 't', 'u', '0'),
        R(13, '0', 'u', 't', *f[18], 't', 'u', '0'),
        R(14, '0', 'ut', 's' * 14, 'tu', '0'),
        R(15, '0', 'utt', 's' * 10, 'ttu', '0'),
        R(16, '0', 'uu', 't' * 10, 'uu', '0'),
        R(18, '00', 'vuttttuv', '00'),
        R(19, '0', 'vuttttuv', '0'),
        R(19, '0', 'vuttttuv', '0'),
        R(19, '0', 'vuttttuv', '0'),
        # a small woman: narrow, rounded shoulders
        R(13, '00', 'nnnp', 'r', 'vuttttuv', 'r', 'pnnn', '00'),
        R(11, '00', 'nnppqq', 'r', 'vuttttuv', 'r', 'qqppnn', '00'),
        R(10, '0', 'nnnppqqqq', 'r', 'vttttv', 'r', 'qqqqppnnn', '0'),
        R(9, '0', 'nnnppqqqqqq', 'r', 'vttv', 'r', 'qqqqqqppnnn', '0'),
        R(9, '0', 'nnnppqqqqqqq', 'r', 'vv', 'r', 'qqqqqqqppnnn', '0'),
    ]
    body = R(9, '0', 'nnnppqqqqqqq', 'r', '<>', 'r', 'qqqqqqqppnnn', '0')
    pocket = R(9, '0', 'nnp', 'nnnnnnn', 'qq', 'r', '<>', 'r', 'qqqqqqqppnnn', '0')
    pk2 = R(9, '0', 'nnp', 'n', 'ppppp', 'n', 'qq', 'r', '<>', 'r', 'qqqqqqqppnnn', '0')
    while len(rows) < 48:
        i = len(rows)
        rows.append(pocket if i in (36, 41) else pk2 if 36 < i < 41 else body)
    return rows

def emit(name, rows, out):
    assert len(rows) == 48, (name, len(rows))
    out.append(f'@sprite {name} 48x48 pad=1')
    out.extend(r if r else '.' for r in rows)
    out.append('')

out = ['# 48x48 dialogue portraits, hand-typed (see tools/authoring/portraits.py).',
       '# Expressions are separately written rows, not recoloured copies.', '@group portraits', '']
emit('pt_winston_n', winston(), out)
emit('pt_winston_t', winston(eyes='t', mouth='t', brows='t', sweat=True), out)
emit('pt_winston_s', winston(mouth='s', brows='a', eyes='s'), out)
emit('pt_obrien_n', obrien(), out)
emit('pt_obrien_l', obrien('l'), out)
emit('pt_julia_n', julia(), out)
emit('pt_julia_l', julia('l'), out)
emit('pt_sandy_n', sandy(), out)
emit('pt_sandy_p', sandy('p'), out)
open(OUT, 'w').write('\n'.join(out))
print('wrote', OUT)
