// Builds the ground plan from src/sf-data.js: the asphalt area (union of all streets, curb returns rounded
// like real SF corners), the raised sidewalk/land area (land minus streets) and the shoreline.
// usage: node tools/ground.mjs  → writes src/sf-ground.js
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ClipperLib = require('clipper-lib');
const root = new URL('..', import.meta.url).pathname;
const SF = new Function(fs.readFileSync(root + 'src/sf-data.js', 'utf8') + ';return SF;')();

const SC = 100; // clipper works in integer centimetres
const VEH = ['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'service', 'busway', 'motorway', 'motorway_link', 'secondary_link', 'tertiary_link', 'living_street'];
const R = 705, CORNER = 4.2;

function offsetLine(pts, off) {
  if (!off) return pts;
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    let mit = 1;
    if (i > 0 && i < pts.length - 1) { const d1x = p[0] - a[0], d1z = p[1] - a[1], l1 = Math.hypot(d1x, d1z) || 1; mit = 1 / Math.max(.5, (-tz) * (-d1z / l1) + tx * (d1x / l1)); }
    out.push([p[0] + (-tz) * off * mit, p[1] + tx * off * mit]);
  }
  return out;
}
const toPath = pts => pts.map(([x, z]) => ({ X: Math.round(x * SC), Y: Math.round(z * SC) }));
const circle = (r, n = 160) => Array.from({ length: n }, (_, i) => ({ X: Math.round(Math.cos(i / n * Math.PI * 2) * r * SC), Y: Math.round(Math.sin(i / n * Math.PI * 2) * r * SC) }));

// 1. each street as a buffered polyline (asymmetric curbs from the sidewalk analysis)
const co = new ClipperLib.ClipperOffset(2, 4);
let n = 0;
for (const r of SF.roads) {
  if (!VEH.includes(r.k) || r.br) continue;
  let pts = []; for (let i = 0; i < r.p.length; i += 2) pts.push([r.p[i], r.p[i + 1]]);
  if (pts.length < 2) continue;
  let hw = r.w / 2;
  if (r.el != null) { pts = offsetLine(pts, (r.er - r.el) / 2); hw = (r.el + r.er) / 2; }
  const c1 = new ClipperLib.ClipperOffset(2, 4); c1.AddPath(toPath(pts), ClipperLib.JoinType.jtRound, ClipperLib.EndType.etOpenRound);
  const sol = new ClipperLib.Paths(); c1.Execute(sol, hw * SC);
  for (const p of sol) co.AddPath(p, ClipperLib.JoinType.jtRound, ClipperLib.EndType.etClosedPolygon);
  n++;
}
// 2. union (offset 0 of all) then close (dilate+erode) to round the curb returns
let roads = new ClipperLib.Paths(); co.Execute(roads, 0);
const cl = new ClipperLib.Clipper(); cl.AddPaths(roads, ClipperLib.PolyType.ptSubject, true);
let uni = new ClipperLib.Paths(); cl.Execute(ClipperLib.ClipType.ctUnion, uni, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero);
const off = (paths, d) => { const c = new ClipperLib.ClipperOffset(2, 3); c.AddPaths(paths, ClipperLib.JoinType.jtRound, ClipperLib.EndType.etClosedPolygon); const s = new ClipperLib.Paths(); c.Execute(s, d * SC); return s; };
uni = off(off(uni, CORNER), -CORNER);
// 3. shoreline from The Embarcadero (fit a line, push 28 m to the water side)
const emb = SF.roads.filter(r => r.n === 'The Embarcadero').flatMap(r => { const a = []; for (let i = 0; i < r.p.length; i += 2) a.push([r.p[i], r.p[i + 1]]); return a; });
let shore = null;
if (emb.length > 3) {
  let mx = 0, mz = 0; for (const p of emb) { mx += p[0]; mz += p[1]; } mx /= emb.length; mz /= emb.length;
  let sxx = 0, sxz = 0, szz = 0; for (const p of emb) { const dx = p[0] - mx, dz = p[1] - mz; sxx += dx * dx; sxz += dx * dz; szz += dz * dz; }
  const a = .5 * Math.atan2(2 * sxz, sxx - szz); let nx = -Math.sin(a), nz = Math.cos(a); if (nx * mx + nz * mz < 0) { nx = -nx; nz = -nz; }
  shore = { x: +(mx + nx * 28).toFixed(1), z: +(mz + nz * 28).toFixed(1), nx: +nx.toFixed(4), nz: +nz.toFixed(4) };
}
const halfPlane = () => { // land side of the shore as a big quad
  if (!shore) return null; const { x, z, nx, nz } = shore, tx = -nz, tz = nx, B = 6000;
  return [[x + tx * B, z + tz * B], [x + tx * B - nx * B, z + tz * B - nz * B], [x - tx * B - nx * B, z - tz * B - nz * B], [x - tx * B, z - tz * B]].map(([a, b]) => ({ X: Math.round(a * SC), Y: Math.round(b * SC) }));
};
const clip = (subj, clipP, type) => { const c = new ClipperLib.Clipper(); c.AddPaths(subj, ClipperLib.PolyType.ptSubject, true); c.AddPaths(clipP, ClipperLib.PolyType.ptClip, true); const t = new ClipperLib.PolyTree(); c.Execute(type, t, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero); return t; };
const disk = [circle(R)];
const hp = halfPlane();
const landArea = hp ? (() => { const t = clip(disk, [hp], ClipperLib.ClipType.ctIntersection); return ClipperLib.Clipper.PolyTreeToPaths(t); })() : disk;
const roadTree = clip(uni, landArea, ClipperLib.ClipType.ctIntersection);
const roadPaths = ClipperLib.Clipper.PolyTreeToPaths(roadTree);
const landTree = clip(landArea, roadPaths, ClipperLib.ClipType.ctDifference);
// outer ring (beyond the mapped radius) for the far ground
const outerTree = (() => { const big = [[-3000, -3000], [3000, -3000], [3000, 3000], [-3000, 3000]].map(([a, b]) => ({ X: a * SC, Y: b * SC })); let t = clip([big], [circle(R - 1)], ClipperLib.ClipType.ctDifference); if (hp) t = clip(ClipperLib.Clipper.PolyTreeToPaths(t), [hp], ClipperLib.ClipType.ctIntersection); return t; })();

// PolyTree → [{o:[x,z,...], h:[[...],...]}]
function treeOut(tree) {
  const out = [];
  const flat = p => { const a = []; for (const q of ClipperLib.Clipper.CleanPolygon(p, 3)) a.push(+(q.X / SC).toFixed(2), +(q.Y / SC).toFixed(2)); return a; };
  const walk = node => { for (const ch of node.Childs()) { if (ch.IsHole()) continue; const o = { o: flat(ch.Contour()), h: [] }; for (const hole of ch.Childs()) { o.h.push(flat(hole.Contour())); walk(hole); } if (o.o.length >= 6) out.push(o); } };
  walk(tree); return out;
}
// 4. building remainders: footprint area that no building:part covers (OSM often maps only the tower as a part).
//    Plazas mapped inside the outline stay open. Rendered at the outline's height.
const flatPts = f => { const a = []; for (let i = 0; i < f.length; i += 2) a.push([f[i], f[i + 1]]); return a; };
const inPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const pArea = P => { let a = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); return Math.abs(a / 2); };
const bPts = SF.buildings.map(b => flatPts(b.p));
const partsBy = new Map();
for (const p of SF.parts) {
  const pts = flatPts(p.p); if (pts.length < 3) continue; let cx = 0, cz = 0; for (const q of pts) { cx += q[0]; cz += q[1]; } cx /= pts.length; cz /= pts.length;
  let best = -1, ba = 1e12; bPts.forEach((P, i) => { if (P.length > 2 && inPoly(cx, cz, P)) { const a = pArea(P); if (a < ba) { ba = a; best = i; } } });
  if (best >= 0) { if (!partsBy.has(best)) partsBy.set(best, []); pts.h = p.h; pts.mh = p.mh || 0; partsBy.get(best).push(pts); }
}
const plazas = SF.areas.filter(a => a.k === 'plaza' && !a.lay && !a.lvl).map(a => toPath(flatPts(a.p)));
const rem = [];
for (const [bi, parts] of partsBy) {
  const b = SF.buildings[bi]; if (!b.h || b.mh || b.t === 'train_station' || /Transit Center/.test(b.n || '')) continue;
  const hmax = Math.max(...parts.map(q => q.h || 0));
  const P = bPts[bi], A = pArea(P), pa = parts.reduce((s, q) => s + pArea(q), 0);
  if (pa < A * .55) continue; // runtime uses the outline itself then
  let t = clip([toPath(P)], parts.map(toPath).concat(plazas, roadPaths), ClipperLib.ClipType.ctDifference);
  let r = off(off(ClipperLib.Clipper.PolyTreeToPaths(t), -1.6), 1.6); // drop slivers thinner than ~3 m
  for (const q of r) { const pts = q.map(v => [v.X / SC, v.Y / SC]); if (pArea(pts) < 45) continue; 
    // height: the outline's when it is lower than the tallest part (then it describes the base); otherwise the
    // lower part this piece shares the most edge with (a podium), else a 12 m podium
    let h = b.h;
    if (b.h >= hmax - 1) {
      h = 12; let best = 0; const grown = off([q], 1.5);
      for (const pp of parts) { if (!pp.h || pp.h >= hmax - 1 || pp.h < 5) continue; const it = ClipperLib.Clipper.PolyTreeToPaths(clip(grown, [toPath(pp)], ClipperLib.ClipType.ctIntersection)); const ia = it.reduce((s2, z) => s2 + pArea(z.map(v => [v.X / SC, v.Y / SC])), 0); if (ia > best) { best = ia; h = pp.h; } }
    }
    rem.push([bi, h, ...ClipperLib.Clipper.CleanPolygon(q, 8).flatMap(v => [+(v.X / SC).toFixed(2), +(v.Y / SC).toFixed(2)])]); }
}
const road = treeOut(roadTree), land = treeOut(landTree), outer = treeOut(outerTree);
fs.writeFileSync(root + 'src/sf-ground.js', '// Generated by tools/ground.mjs from OpenStreetMap data (ODbL).\nconst SFG = ' + JSON.stringify({ road, land, outer, shore, R, rem }) + ';\n');
const cnt = a => a.reduce((s, p) => s + p.o.length / 2 + p.h.reduce((t, h) => t + h.length / 2, 0), 0);
console.log('streets', n, 'road polys', road.length, 'verts', cnt(road), '| land polys', land.length, 'verts', cnt(land), '| outer', outer.length, '| remainders', rem.length, '| bytes', fs.statSync(root + 'src/sf-ground.js').size);
