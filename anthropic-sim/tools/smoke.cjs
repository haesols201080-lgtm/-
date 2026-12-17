// Smoke test: plays Act 1 (the Seoul studio and the laptop) from application to offer, and checks the title screen.
// usage: python3 -m http.server 8765 &   node tools/smoke.cjs [http://127.0.0.1:8765/]
// Needs Playwright with Chromium. Software WebGL is slow, so the test drives the story through the DOM, not the 3D view.
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:8765/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/GL Driver|GPU stall/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  const ok = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) process.exitCode = 1; };
  const until = async (fn, ms = 240000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn).catch(() => false)) return true; await sleep(400); } return false; };
  const click = sel => p.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sel);
  const stage = () => p.evaluate(() => window.__dbg && __dbg.GAME.stage);
  const advance = async (n = 1) => { for (let i = 0; i < n; i++) { await p.keyboard.press('Space'); await sleep(120); } };
  // answer every open dialogue until fn() is true: Space for lines, 1 for choices
  const talkUntil = async (fn, ms = 120000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn).catch(() => false)) return true; const ch = await p.evaluate(() => document.querySelectorAll('#dlg:not(.hidden) .choices button').length); await p.keyboard.press(ch ? 'Digit1' : 'Space'); await sleep(250); } return false; };

  await p.goto(base + '?q=low', { waitUntil: 'commit', timeout: 120000 });
  ok(await until(() => !document.querySelector('#title').classList.contains('hidden')), 'title screen shows');
  ok(await p.evaluate(() => /비공식/.test(document.querySelector('#title').textContent)), 'title carries the unofficial-fan-game notice');
  await click('#tsrc'); ok(await p.evaluate(() => /OpenStreetMap/.test(document.querySelector('#panel').textContent)), 'sources panel lists data sources'); await click('#pclose');

  await click('#tnew');
  ok(await until(() => __dbg.ENG.active.name === 'seoul'), 'new game starts in the Seoul studio');
  await sleep(4500);
  await p.evaluate(() => __dbg.api.openLaptop('browser'));
  await click('#jobs'); await click('.job'); await click('#apply');
  await p.evaluate(() => { const i = document.querySelector('#nm'); i.value = '테스트'; i.dispatchEvent(new Event('input')); });
  await click('.opt[data-v=own]'); await click('#ack input'); await click('#go');
  ok(await until(() => __dbg.GAME.mail.length === 1), 'application confirmation mail arrives');
  await p.keyboard.press('Escape');
  ok(await until(() => __dbg.GAME.stage === 'a1-mail'), 'closing the laptop moves to the next chapter');
  ok(await until(() => __dbg.GAME.mail.some(m => /anthropic-careers\.net/.test(m.addr))), 'phishing mail arrives from a look-alike domain');
  await sleep(500); await p.evaluate(() => __dbg.api.openLaptop('mail'));
  await p.evaluate(() => { const m = __dbg.GAME.mail.find(m => /anthropic-careers/.test(m.addr)); __dbg.LAP.mailSel = m.id; __dbg.api.lapGo('mail'); });
  await click('.mail .acts button.p');
  await p.evaluate(() => { const m = __dbg.GAME.mail.find(m => /dana/.test(m.addr)); __dbg.LAP.mailSel = m.id; __dbg.api.lapGo('mail'); });
  await click('.mail .acts button.p');
  ok(await until(() => __dbg.GAME.flags.phish === 'reported' && __dbg.GAME.flags.booked), 'phishing reported and recruiter call booked');
  ok(await until(() => __dbg.GAME.stage === 'a1-recruiter'), 'recruiter call starts');
  ok(await talkUntil(() => __dbg.GAME.stage === 'a1-code'), 'recruiter call finishes');
  await p.evaluate(() => __dbg.api.lapGo('mail'));
  await p.evaluate(() => { const m = __dbg.GAME.mail.find(m => /Coding Assessment/.test(m.subj)); __dbg.LAP.mailSel = m.id; __dbg.api.lapGo('mail'); });
  await click('.mail .acts button.p');
  ok(await until(() => __dbg.GAME.code && __dbg.GAME.code.levels), 'coding assessment opens');
  const right = await p.evaluate(() => __dbg.GAME.code.levels.map(l => l.ok));
  for (let lv = 0; lv < 4; lv++) {
    await talkUntil(() => !document.querySelector('#dlg') || document.querySelector('#dlg').classList.contains('hidden'), 3000);
    await click(`.ide .snip:nth-child(${right[lv] + 1})`); await sleep(300);
  }
  ok(await until(() => __dbg.GAME.code.at === 4), 'all four assessment levels pass');
  ok(await talkUntil(() => __dbg.GAME.stage === 'a1-hm'), 'moves to the hiring-manager interview');
  ok(await talkUntil(() => __dbg.GAME.stage === 'a1-onsite'), 'hiring-manager interview finishes');
  ok(await talkUntil(() => __dbg.GAME.stage === 'a1-offer', 240000), 'onsite with the culture interview finishes');
  await until(() => __dbg.GAME.mail.some(m => m.subj === 'References'));
  await p.evaluate(() => { __dbg.api.openLaptop('mail'); const m = __dbg.GAME.mail.find(m => m.subj === 'References'); __dbg.LAP.mailSel = m.id; __dbg.api.lapGo('mail'); });
  await click('.mail .acts button.p');
  ok(await talkUntil(() => __dbg.GAME.mail.some(m => /Welcome to Anthropic/.test(m.subj)), 120000), 'offer accepted, welcome mail arrives');
  ok(await until(() => __dbg.GAME.stage === 'a2-day1'), 'Act 2 begins (first day in San Francisco)');
  ok(await until(() => __dbg.ENG.active.name !== 'seoul', 60000), 'scene switches to San Francisco');
  const sc = await p.evaluate(() => __dbg.GAME.score); console.log('score', JSON.stringify(sc));
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
