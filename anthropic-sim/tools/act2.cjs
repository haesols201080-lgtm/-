// Act 2 test: plays the first week (Mon–Fri) start to finish with an in-page autopilot and checks it reaches the end without page errors.
// The autopilot answers dialogue (choice N, default 1), answers laptop prompts, teleports to each waypoint and uses the nearest item.
// usage: python3 -m http.server 8765 &   node tools/act2.cjs [http://127.0.0.1:8765/] [choice]
// Needs Playwright with Chromium. Software WebGL is slow: a full week takes about 25–30 minutes.
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:8765/', pick = +(process.argv[3] || 1);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const AUTOPILOT = `// In-page autopilot for Act 2: advances dialogue (first choice), answers laptop prompts, teleports to waypoints and uses nearby items.
window.__ap = { log: [], last: '', idle: 0, t0: Date.now() };
window.__apTick = setInterval(() => {
  const D = __dbg, G = D.GAME, L = D.LAP, P = D.PLAYER, HQ = D.HQ;
  const lg = s => { if (__ap.last !== s) { __ap.log.push(((Date.now() - __ap.t0) / 1000).toFixed(0) + 's ' + G.stage + ' | ' + s); __ap.last = s; } };
  if (D.DLG.open && D.DLG.adv) { const c = document.querySelectorAll('#dlg .choices button'); lg('dlg ' + (document.querySelector('#dlg .who').textContent.slice(0, 14)) + ': ' + document.querySelector('#dlg .txt').textContent.slice(0, 36) + (c.length ? ' [' + c.length + ']' : '')); D.DLG.adv(c.length ? String(Math.min(window.__pick || 1, c.length)) : 'next'); return; }
  if (L.open) {
    const tb = document.querySelector('#laptop .term .opts button'); if (tb) { lg('term> ' + tb.textContent.slice(0, 40)); tb.click(); __ap.idle = 0; return; }
    const cb = document.querySelector('#laptop .comp button'); if (cb) { lg('chat> ' + cb.textContent.slice(0, 40)); cb.click(); __ap.idle = 0; return; }
    if (G.termPrompt && L.app !== 'term') { D.api.lapGo('term'); return; }
    if (G.chat && G.chat.prompt && (L.app !== 'chat' || L.chatSel !== G.chat.prompt.ch)) { L.chatSel = G.chat.prompt.ch; D.api.lapGo('chat'); return; }
    if (++__ap.idle > 5) { __ap.idle = 0; lg('close laptop (' + L.app + ')'); D.api.closeLaptop(); } return;
  }
  __ap.idle = 0;
  if (D.ENG.block) return; // a card or fade is playing
  const w = D.WP.target, S = D.ENG.scenes.sf;
  if (!w || D.ENG.active !== S) return;
  const label = D.WP.label;
  const F = w.y > HQ.F8 - 2 ? HQ.F8 : (P.floor > HQ.F8 - 2 ? P.floor : P.floor);
  const d = Math.hypot(P.pos.x - w.x, P.pos.z - w.z);
  if (label === '게이트') { P.pos.set(HQ.gateX - 1.2, 0, w.z); lg('through the gate'); return; }
  if (d > 1.2) { P.pos.set(w.x + .3, 0, w.z + .3); if (w.y > HQ.F8 - 2) P.floor = HQ.F8; lg('teleport → ' + label + ' (' + w.x.toFixed(1) + ',' + w.z.toFixed(1) + ')'); return; }
  const it = S.items.filter(i => i.cond() && Math.hypot(i.pos.x - P.pos.x, i.pos.z - P.pos.z) < i.r + .8 && Math.abs(i.pos.y - (P.floor + 1.2)) < 2.5).sort((a, b) => Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z) - Math.hypot(b.pos.x - P.pos.x, b.pos.z - P.pos.z))[0];
  if (it) { lg('use ' + it.label); it.use(); }
}, 1500);
`;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/GL Driver|GPU stall/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await p.goto(base + '?stage=a2-day1&q=low', { waitUntil: 'commit', timeout: 120000 });
  const t0 = Date.now();
  while (Date.now() - t0 < 300000 && !(await p.evaluate(() => window.__dbg && __dbg.HQ && __dbg.HQ.rooms && __dbg.GAME.stage === 'a2-day1').catch(() => false))) await sleep(1000);
  await p.evaluate(`window.__pick = ${pick};` + AUTOPILOT);
  let seen = 0, stage = '';
  while (Date.now() - t0 < 3000000) {
    await sleep(20000);
    const r = await p.evaluate(n => ({ log: __ap.log.slice(n), stage: __dbg.GAME.stage }), seen).catch(() => null); if (!r) continue;
    seen += r.log.length; for (const l of r.log) console.log(l); stage = r.stage;
    if (stage === 'end') break;
  }
  const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
  ok(stage === 'end', 'the week reaches the end (stage: ' + stage + ')');
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await b.close();
})();
