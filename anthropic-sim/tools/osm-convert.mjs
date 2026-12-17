// Converts OpenStreetMap Overpass JSON (buildings+highways, and street-detail nodes)
// into compact local-coordinate data for the game. Usage:
//   node tools/osm-convert.mjs <ways.json> <nodes.json> <out.js> [extra.json] [sf-street-trees.json]
// Map data © OpenStreetMap contributors, ODbL. Street trees: DataSF Street Tree List (PDDL).
import fs from 'node:fs';
const [,, waysPath, nodesPath, outPath, extraPath, treesPath] = process.argv;
const W = JSON.parse(fs.readFileSync(waysPath, 'utf8')).elements;
const N = JSON.parse(fs.readFileSync(nodesPath, 'utf8')).elements;

const ways = W.filter(e => e.type === 'way');
const byName = n => ways.filter(w => w.tags && w.tags.name === n && w.tags.highway && !['footway','service','steps'].includes(w.tags.highway));
// origin = node shared by 1st Street and Howard Street
const first = new Set(byName('1st Street').flatMap(w => w.nodes));
let originId = null;
for (const w of byName('Howard Street')) for (const id of w.nodes) if (first.has(id)) originId = id;
let lat0, lon0;
for (const w of ways) { const i = w.nodes ? w.nodes.indexOf(originId) : -1; if (i >= 0) { lat0 = w.geometry[i].lat; lon0 = w.geometry[i].lon; break; } }
if (lat0 === undefined) throw new Error('origin not found');
const kx = Math.cos(lat0 * Math.PI / 180) * 111320, kz = 110540;
const proj = (lat, lon) => [(lon - lon0) * kx, -(lat - lat0) * kz];
// Howard Street direction (toward the Bay = increasing lon)
let dx = 0, dz = 0;
for (const w of byName('Howard Street')) for (let i = 1; i < w.geometry.length; i++) {
  const a = proj(w.geometry[i-1].lat, w.geometry[i-1].lon), b = proj(w.geometry[i].lat, w.geometry[i].lon);
  let sx = b[0]-a[0], sz = b[1]-a[1]; if (sx < 0) { sx = -sx; sz = -sz; }
  if (Math.hypot(a[0], a[1]) < 400) { dx += sx; dz += sz; }
}
const ang = Math.atan2(dz, dx); // rotate by -ang so Howard runs along +X
const c = Math.cos(-ang), s = Math.sin(-ang);
const P = (lat, lon) => { const [x, z] = proj(lat, lon); return [x*c - z*s, x*s + z*c]; };
const r1 = v => Math.round(v * 10) / 10;
const R = 720;
const near = pts => pts.some(([x, z]) => Math.hypot(x, z) < R);
const num = v => { if (v == null) return null; const m = String(v).match(/[\d.]+/); return m ? parseFloat(m[0]) : null; };

const buildings = [];
for (const w of ways) {
  const t = w.tags || {}; if (!t.building || !w.geometry) continue;
  let pts = w.geometry.map(g => P(g.lat, g.lon));
  if (pts.length > 2) { const a = pts[0], b = pts[pts.length-1]; if (a[0] === b[0] && a[1] === b[1]) pts.pop(); }
  if (pts.length < 3 || !near(pts)) continue;
  let h = num(t.height); const lv = num(t['building:levels']);
  if (h == null) h = lv ? lv * 3.6 : 12;
  const o = { p: pts.flat().map(r1), h: r1(h) };
  const mh = num(t.min_height); if (mh) o.mh = r1(mh);
  if (t.name) o.n = t.name;
  if (t['addr:housenumber'] && t['addr:street']) o.a = t['addr:housenumber'] + ' ' + t['addr:street'];
  if (t['building:colour']) o.c = t['building:colour'];
  if (t['building:material']) o.m = t['building:material'];
  if (t.building !== 'yes') o.t = t.building;
  buildings.push(o);
}

// sidewalk centerlines (footway=sidewalk) → used to place curbs: curb ≈ sidewalk line − 2.2 m
const SW = [];
if (extraPath) for (const e of JSON.parse(fs.readFileSync(extraPath, 'utf8')).elements) {
  const t = e.tags || {}; if (e.type !== 'way' || t.footway !== 'sidewalk' || !e.geometry) continue;
  const pts = e.geometry.map(g => P(g.lat, g.lon)); for (let i = 1; i < pts.length; i++) SW.push([pts[i - 1], pts[i]]);
}
function edgesFromSidewalks(pts, half) {
  const dl = [], dr = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 4) continue;
    const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, nx = -tz, nz = tx;
    for (let s = 2; s < L - 2; s += 4) {
      const px = a[0] + tx * s, pz = a[1] + tz * s;
      for (const sd of [1, -1]) {
        let best = 1e9;
        for (const [c, d] of SW) {
          const ex = d[0] - c[0], ez = d[1] - c[1], el = Math.hypot(ex, ez); if (el < .5) continue;
          if (Math.abs((ex * tx + ez * tz) / el) < .94) continue;
          // ray p + n*sd*u intersects segment c-d
          const rx = nx * sd, rz = nz * sd, den = rx * ez - rz * ex; if (Math.abs(den) < 1e-6) continue;
          const u = ((c[0] - px) * ez - (c[1] - pz) * ex) / den, v = ((c[0] - px) * rz - (c[1] - pz) * rx) / den;
          if (u > 3 && u < 24 && v >= 0 && v <= 1 && u < best) best = u;
        }
        if (best < 1e9) (sd > 0 ? dr : dl).push(best - 2.2);
      }
    }
  }
  const med = a => { if (a.length < 2) return null; a.sort((x, y) => x - y); return a[a.length >> 1]; };
  let l = med(dl), r = med(dr);
  const lo = half * .55, hi = half * 1.6 + 2;
  l = l == null ? half : Math.min(hi, Math.max(lo, l)); r = r == null ? half : Math.min(hi, Math.max(lo, r));
  return [l, r];
}
const ROAD = { primary: 14, secondary: 13, tertiary: 11, residential: 8, unclassified: 8, service: 5, busway: 10, pedestrian: 6, living_street: 6, motorway: 14, motorway_link: 8, secondary_link: 8, tertiary_link: 7 };
const roads = [], crossings = [], footways = [];
for (const w of ways) {
  const t = w.tags || {}; if (!t.highway || !w.geometry) continue;
  const pts = w.geometry.map(g => P(g.lat, g.lon));
  if (!near(pts)) continue;
  if (t.highway === 'footway' && t.footway === 'crossing') { crossings.push(pts.flat().map(r1)); continue; }
  if (ROAD[t.highway] == null) continue;
  if (t.tunnel && t.tunnel !== 'no') continue;
  const lanes = num(t.lanes);
  // curb-to-curb width from lane / parking / bikeway tags (SF: ~3.2 m lanes, 2.4 m parking)
  const side = (key, sd) => t[key + ':' + sd] ?? t[key + ':both'] ?? null;
  const park = sd => { const v = side('parking:lane', sd) ?? side('parking', sd) ?? side('parking:lanes', sd); return v && !/^(no|separate|none)/.test(v) ? 1 : 0; };
  const bike = sd => { const v = side('cycleway', sd) ?? (sd === 'right' ? t.cycleway : null); return v === 'track' ? 2 : v === 'lane' || v === 'buffered_lane' ? 1 : 0; };
  const pk = park('left') | (park('right') << 1), cyL = bike('left'), cyR = bike('right');
  const defL = { primary: 4, secondary: 3, tertiary: 2, residential: 2, unclassified: 2, living_street: 1, service: 1, busway: 1, pedestrian: 1, motorway: 3, motorway_link: 2, secondary_link: 2, tertiary_link: 1 };
  const nl = lanes || defL[t.highway] || 2;
  let wd = nl * (t.highway === 'service' ? 3.0 : 3.2) + ((pk & 1) ? 2.4 : 0) + ((pk & 2) ? 2.4 : 0) + [0, 1.7, 2.9][cyL] + [0, 1.7, 2.9][cyR];
  if (t.highway === 'service' && t.service && t.service !== 'alley') wd = Math.min(wd, 4);
  if (t.highway === 'pedestrian') wd = ROAD.pedestrian;
  const o = { p: pts.flat().map(r1), w: r1(wd), k: t.highway };
  if (pk) o.pk = pk; if (cyL || cyR) o.cyl = [cyL, cyR];
  if (t.trolley_wire === 'yes') o.tw = 1;
  if (SW.length && !(t.bridge && t.bridge !== 'no') && !['service', 'busway', 'pedestrian', 'motorway', 'motorway_link'].includes(t.highway)) {
    const [el, er] = edgesFromSidewalks(pts, wd / 2); o.el = r1(el); o.er = r1(er);
  }
  if (t['lanes:psv'] || t['lanes:bus'] || t['busway:left'] || t['busway:right'] || t['lanes:bus:forward'] || t['lanes:bus:backward']) o.bus = 1;
  if (t.name) o.n = t.name;
  if (t.oneway === 'yes' || t.oneway === '-1') o.ow = t.oneway === '-1' ? -1 : 1;
  if (lanes) o.l = lanes;
  if (t.bridge && t.bridge !== 'no') o.br = num(t.layer) || 1;
  if (t['cycleway'] || t['cycleway:left'] || t['cycleway:right'] || t['cycleway:both']) o.cy = 1;
  roads.push(o);
}

// smooth curb offsets along each street (same name, nearby) so curbs don't jump at way joints
{
  const mid = r => [(r.p[0] + r.p[r.p.length - 2]) / 2, (r.p[1] + r.p[r.p.length - 1]) / 2];
  const dir = r => { const dx = r.p[r.p.length - 2] - r.p[0], dz = r.p[r.p.length - 1] - r.p[1], L = Math.hypot(dx, dz) || 1; return [dx / L, dz / L]; };
  const res = roads.map(r => {
    if (r.el == null || !r.n) return null; const [mx, mz] = mid(r), [dx, dz] = dir(r); const L = [], Rr = [];
    for (const q of roads) { if (q.n !== r.n || q.el == null) continue; const [qx, qz] = mid(q); if (Math.hypot(qx - mx, qz - mz) > 110) continue; const [ex, ez] = dir(q); const same = ex * dx + ez * dz; if (Math.abs(same) < .8) continue; if (same > 0) { L.push(q.el); Rr.push(q.er); } else { L.push(q.er); Rr.push(q.el); } }
    const med = a => { a.sort((x, y) => x - y); return a[a.length >> 1]; };
    return [med(L), med(Rr)];
  });
  roads.forEach((r, i) => { if (res[i]) { r.el = r1(res[i][0]); r.er = r1(res[i][1]); } });
}
const pt = e => P(e.lat, e.lon).map(r1);
const out = { trees: [], lamps: [], signals: [], benches: [], bus: [], shops: [], subway: [], bikes: [], bins: [], parks: [] };
for (const e of N) {
  const t = e.tags || {};
  if (e.type === 'node') {
    const p = pt(e); if (Math.hypot(p[0], p[1]) > R) continue;
    if (t.natural === 'tree') out.trees.push(...p);
    else if (t.highway === 'street_lamp') out.lamps.push(...p);
    else if (t.highway === 'traffic_signals') out.signals.push(...p);
    else if (t.amenity === 'bench') out.benches.push(...p);
    else if (t.highway === 'bus_stop') out.bus.push([...p, t.name || '']);
    else if (t.railway === 'subway_entrance') out.subway.push([...p, t.name || '']);
    else if (t.amenity === 'bicycle_parking' || t.amenity === 'bicycle_rental') out.bikes.push(...p);
    else if (t.amenity === 'waste_basket') out.bins.push(...p);
    else if (['cafe','restaurant','fast_food','bar','bank'].includes(t.amenity) || (t.shop && t.name)) {
      if (t.name) out.shops.push([...p, t.name, t.amenity || t.shop]);
    }
  } else if (e.type === 'way' && e.geometry && (t.leisure === 'park' || t.leisure === 'garden' || t.landuse === 'grass')) {
    const pts = e.geometry.map(g => P(g.lat, g.lon)); if (!near(pts)) continue;
    out.parks.push({ p: pts.flat().map(r1), n: t.name || '' });
  }
}
// ---------- extra layers: building parts, ground areas, paths, barriers ----------
const parts = [], areas = [], paths = [], barriers = [];
if (extraPath) {
  const X = JSON.parse(fs.readFileSync(extraPath, 'utf8')).elements;
  const ring = e => { let pts = (e.geometry || []).map(g => P(g.lat, g.lon)); if (pts.length > 2) { const a = pts[0], b = pts[pts.length - 1]; if (Math.abs(a[0] - b[0]) < .01 && Math.abs(a[1] - b[1]) < .01) pts.pop(); } return pts; };
  const closed = e => { const g = e.geometry; return g && g.length > 3 && Math.abs(g[0].lat - g[g.length - 1].lat) < 1e-7 && Math.abs(g[0].lon - g[g.length - 1].lon) < 1e-7; };
  for (const e of X) {
    const t = e.tags || {};
    if (e.type === 'relation') { // multipolygon building parts: use outer rings
      if (!t['building:part'] || !e.members) continue;
      for (const m of e.members) if (m.role === 'outer' && m.geometry) { const pts = m.geometry.map(g => P(g.lat, g.lon)); if (pts.length > 3 && near(pts)) parts.push(partOf(t, pts)); }
      continue;
    }
    if (e.type !== 'way' || !e.geometry) continue;
    const lay = num(t.layer), lvl = num(t.level);
    if (t['building:part']) { const pts = ring(e); if (pts.length > 2 && near(pts)) parts.push(partOf(t, pts)); continue; }
    let k = null;
    if (t.amenity === 'parking' && !/multi|underground|rooftop/.test(t.parking || '')) k = 'parking';
    else if (t.highway === 'pedestrian' && closed(e)) k = 'plaza';
    else if (t['area:highway']) k = 'ah:' + t['area:highway'];
    else if (t.place === 'square') k = 'plaza';
    else if (t.landuse === 'grass' || t.natural === 'grassland' || t.leisure === 'common') k = 'grass';
    else if (t.leisure === 'garden' || t.leisure === 'park' || t.leisure === 'dog_park') k = t.leisure === 'garden' ? 'garden' : 'park';
    else if (t.natural === 'scrub' || t.natural === 'shrubbery' || t.barrier === 'hedge' && closed(e)) k = 'shrub';
    else if (t.natural === 'water' || t.amenity === 'fountain' || t.leisure === 'swimming_pool') k = 'water';
    else if (t.man_made === 'planter') k = 'planter';
    else if (t.leisure === 'outdoor_seating') k = 'seating';
    else if (t.leisure === 'playground' || t.leisure === 'pitch') k = t.leisure;
    else if (t.landuse === 'construction') k = 'construction';
    else if (t.landuse === 'forest') k = 'forest';
    if (k && closed(e)) { const pts = ring(e); if (pts.length > 2 && near(pts)) { const o = { p: pts.flat().map(r1), k }; if (lay) o.lay = lay; if (lvl) o.lvl = lvl; if (t.name) o.n = t.name; if (t.surface) o.s = t.surface; areas.push(o); } continue; }
    const pts = e.geometry.map(g => P(g.lat, g.lon)); if (!near(pts)) continue;
    if (t.highway === 'footway' || t.highway === 'path' || t.highway === 'steps' || t.highway === 'cycleway') {
      if (t.footway === 'sidewalk' || t.footway === 'crossing') continue;
      if (t.tunnel && t.tunnel !== 'no') continue;
      const o = { p: pts.flat().map(r1), k: t.highway }; if (lay) o.lay = lay; if (lvl != null) o.lvl = lvl; if (t.bridge && t.bridge !== 'no') o.br = 1; if (t.indoor === 'yes' || t.tunnel === 'building_passage') o.in = 1; if (t.surface) o.s = t.surface; if (num(t.width)) o.w = num(t.width);
      paths.push(o); continue;
    }
    if (t.barrier && ['wall', 'fence', 'retaining_wall', 'hedge', 'kerb', 'guard_rail', 'handrail'].includes(t.barrier)) { const o = { p: pts.flat().map(r1), k: t.barrier }; if (num(t.height)) o.h = num(t.height); if (lay) o.lay = lay; barriers.push(o); }
  }
}
function partOf(t, pts) {
  let h = num(t.height); const lv = num(t['building:levels']); const mlv = num(t['building:min_level']);
  if (h == null) h = lv != null ? lv * 3.6 : null;
  let mh = num(t.min_height); if (mh == null && mlv != null) mh = mlv * 3.6;
  const o = { p: pts.flat().map(r1), h: h == null ? null : r1(h) };
  if (mh) o.mh = r1(mh);
  if (t['roof:shape'] && t['roof:shape'] !== 'flat') o.rs = t['roof:shape'];
  if (num(t['roof:height'])) o.rh = num(t['roof:height']);
  if (t['roof:colour']) o.rc = t['roof:colour'];
  if (t['building:colour']) o.c = t['building:colour'];
  if (t['building:material']) o.m = t['building:material'];
  if (t.name) o.n = t.name;
  return o;
}
// ---------- street trees (DataSF): species group, trunk diameter (in) ----------
// 0 plane 1 laurel-fig 2 brisbane-box 3 s.magnolia 4 pear 5 ginkgo 6 maple(decid.) 7 nz-xmas 8 victorian-box 9 palm 10 gum 11 evergreen-other 12 deciduous-other
const stree = [];
if (treesPath) {
  const T = JSON.parse(fs.readFileSync(treesPath, 'utf8'));
  const grp = sp => {
    const s = sp.toLowerCase();
    if (/potential site|paved over|stump|^tree\(s\)|^:/.test(s) || !s.trim()) return -1;
    if (/platanus|london plane|sycamore/.test(s)) return 0;
    if (/ficus|laurel fig/.test(s)) return 1;
    if (/lophostemon|brisbane box/.test(s)) return 2;
    if (/magnolia grandiflora|southern magnolia|little gem/.test(s)) return 3;
    if (/pyrus|pear/.test(s)) return 4;
    if (/ginkgo|maidenhair/.test(s)) return 5;
    if (/acer|maple|liquidambar|sweetgum|tilia|linden|ulmus|elm|fraxinus|ash|liriodendron|tulip|prunus|plum|cherry|zelkova|betula|birch|quercus/.test(s)) return /quercus agrifolia|live oak|ilex/.test(s) ? 11 : 6;
    if (/metrosideros|christmas/.test(s)) return 7;
    if (/pittosporum|victorian box/.test(s)) return 8;
    if (/phoenix|palm|washingtonia|syagrus|trachycarpus/.test(s)) return 9;
    if (/eucalyptus|corymbia|gum/.test(s)) return 10;
    return 11;
  };
  for (const r of T) {
    const lat = +r.latitude, lon = +r.longitude; if (!lat || !lon) continue;
    const g = grp(r.species || ''); if (g < 0) continue;
    const [x, z] = P(lat, lon); if (Math.hypot(x, z) > R) continue;
    stree.push(r1(x), r1(z), g, Math.min(60, +r.mapdbh || (r.dbhrange === '3' ? 14 : r.dbhrange === '2' ? 8 : 4)));
  }
}
// north direction in game coordinates (for the sun)
const nvec = [ -s * -1, c * -1 ]; // rotated (0,-1)
const meta = { lat0, lon0, rot: ang, north: [r1(0*c - (-1)*s), r1(0*s + (-1)*c)], src: 'OpenStreetMap contributors (ODbL), ' + new Date().toISOString().slice(0,10) };
meta.src += '; street trees: DataSF Street Tree List (PDDL)';
const data = { meta, buildings, roads, crossings, ...out, parts, areas, paths, barriers, stree };
fs.writeFileSync(outPath, '// Generated by tools/osm-convert.mjs. Map data © OpenStreetMap contributors (ODbL).\nconst SF = ' + JSON.stringify(data) + ';\n');
console.log('origin', lat0, lon0, 'rot(deg)', (ang*180/Math.PI).toFixed(1), 'north', meta.north);
console.log('buildings', buildings.length, 'roads', roads.length, 'crossings', crossings.length, Object.fromEntries(Object.entries(out).map(([k,v]) => [k, Array.isArray(v) ? v.length : 0])));
console.log('parts', parts.length, 'areas', areas.length, 'paths', paths.length, 'barriers', barriers.length, 'stree', stree.length / 4);
console.log('bytes', fs.statSync(outPath).size);
for (const b of buildings) if (/Foundry|Salesforce/.test(b.n || '')) { const xs = b.p.filter((_, i) => i % 2 === 0), zs = b.p.filter((_, i) => i % 2); console.log(b.n, b.a, 'h', b.h, 'x', Math.min(...xs), Math.max(...xs), 'z', Math.min(...zs), Math.max(...zs), 'pts', b.p.length/2); }
