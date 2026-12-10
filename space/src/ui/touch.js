// Touch controls for phones and tablets: a floating move stick on the left, look / flight stick
// on the right, and context buttons that stand in for the keyboard (they emit the same key codes,
// so every action goes through the one input path the desktop uses).

const BTN = [
  // id, label, key code (or 'mine'), contexts, hold, position
  ['mine', '채굴', 'mine', 'foot', true, 'p0 big'],
  ['jump', '점프', 'Space', 'foot', true, 'p1'],
  ['scan', '스캔', 'KeyC', 'foot fly', false, 'p2'],
  ['light', '손전등', 'KeyF', 'foot', false, 'p3'],
  ['board', '탑승', 'KeyE', 'board', false, 'p4 acc'],
  ['takeoff', '이륙', 'Space', 'landed', false, 'p0 big acc'],
  ['leave', '하선', 'KeyE', 'landed', false, 'p1'],
  ['boost', '부스트', 'ShiftLeft', 'fly', true, 'p0 big'],
  ['pulse', '펄스', 'Space', 'fly', true, 'p1'],
  ['target', '목표', 'KeyT', 'fly', true, 'p3'],
  ['land', '착륙', 'KeyE', 'land', false, 'p4 acc'],
];

export class TouchControls {
  constructor(opts) {
    this.o = opts; // { key(code, down), mine(down), gesture(), sens(), invert() }
    this.enabled = false;
    this.ctx = '';
    this.joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.look = { id: null, lx: 0, ly: 0, ox: 0, oy: 0, dx: 0, dy: 0 };
    this.stick = { on: false, x: 0, y: 0 };
    this.held = new Map(); // pointerId -> button element

    const root = document.createElement('div');
    root.id = 'touchui';
    root.hidden = true;
    root.innerHTML = `
      <div class="tjoy rest" id="tjoy"><i></i></div>
      <div class="tstick" id="tstick" hidden><i></i></div>
      <div class="tbar">
        <button data-k="Escape" aria-label="메뉴"><span class="ham"></span></button>
        <button data-k="KeyM">지도</button>
        <button data-k="Tab">제작</button>
      </div>
      <div class="tbtns">${BTN.map(([id, t, k, c, h, p]) => `<button class="tb ${p}" data-id="${id}" data-k="${k}" data-ctx="${c}"${h ? ' data-hold="1"' : ''}>${t}</button>`).join('')}</div>`;
    document.body.appendChild(root);
    this.root = root;
    this.joyEl = root.querySelector('#tjoy');
    this.stickEl = root.querySelector('#tstick');

    const down = (e) => this.down(e), move = (e) => this.move(e), up = (e) => this.up(e);
    root.addEventListener('pointerdown', down, { passive: false });
    root.addEventListener('pointermove', move, { passive: false });
    root.addEventListener('pointerup', up);
    root.addEventListener('pointercancel', up);
    root.addEventListener('lostpointercapture', up);
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    // iOS still sends touchmove scroll/zoom unless the touch itself is cancelled
    root.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    root.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  }

  enable(on) {
    this.enabled = on;
    document.body.classList.toggle('touch', on);
  }

  // which buttons are shown: foot / board / landed / fly / land
  setContext(flags, visible) {
    this.root.hidden = !visible;
    if (!visible) { this.releaseAll(); return; }
    const key = flags.join(' ');
    if (key === this.ctx) return;
    this.ctx = key;
    const set = new Set(flags);
    for (const b of this.root.querySelectorAll('.tb')) {
      const show = b.dataset.ctx.split(' ').some((c) => set.has(c));
      if (!show && this.isHeld(b)) this.release(b);
      b.hidden = !show;
    }
    // the right-hand touch becomes an absolute flight stick while flying
    this.flying = set.has('fly');
    if (!this.flying) { this.stick.on = false; this.stickEl.hidden = true; }
  }

  isHeld(b) { for (const v of this.held.values()) if (v === b) return true; return false; }

  down(e) {
    if (e.pointerType === 'mouse') return; // desktop mouse keeps its own path
    e.preventDefault();
    this.o.gesture();
    const b = e.target.closest('button');
    try { this.root.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (b) {
      this.held.set(e.pointerId, b);
      b.classList.add('on');
      if (navigator.vibrate) try { navigator.vibrate(8); } catch (err) { /* ignore */ }
      const k = b.dataset.k;
      if (k === 'mine') this.o.mine(true); else this.o.key(k, true);
      if (!b.dataset.hold && k !== 'mine') { this.o.key(k, false); }
      return;
    }
    const W = innerWidth;
    if (e.clientX < W * 0.42 && this.joy.id === null) {
      const j = this.joy;
      j.id = e.pointerId; j.ox = e.clientX; j.oy = e.clientY; j.x = 0; j.y = 0;
      this.joyEl.classList.remove('rest');
      this.joyEl.style.left = j.ox + 'px'; this.joyEl.style.top = j.oy + 'px';
      this.joyEl.firstElementChild.style.transform = 'translate(0px,0px)';
    } else if (this.look.id === null) {
      const l = this.look;
      l.id = e.pointerId; l.lx = l.ox = e.clientX; l.ly = l.oy = e.clientY;
      if (this.flying) {
        this.stick.on = true; this.stick.x = 0; this.stick.y = 0;
        this.stickEl.hidden = false;
        this.stickEl.style.left = l.ox + 'px'; this.stickEl.style.top = l.oy + 'px';
        this.stickEl.firstElementChild.style.transform = 'translate(0px,0px)';
      }
    }
  }

  move(e) {
    if (e.pointerType === 'mouse') return;
    e.preventDefault();
    const R = Math.min(70, Math.max(46, Math.min(innerWidth, innerHeight) * 0.13));
    if (e.pointerId === this.joy.id) {
      const j = this.joy;
      let dx = e.clientX - j.ox, dy = e.clientY - j.oy;
      const l = Math.hypot(dx, dy);
      // the base follows the thumb when it drifts far, so the stick never "runs out"
      if (l > R * 1.6) { const k = (l - R * 1.6) / l; j.ox += dx * k; j.oy += dy * k; this.joyEl.style.left = j.ox + 'px'; this.joyEl.style.top = j.oy + 'px'; dx = e.clientX - j.ox; dy = e.clientY - j.oy; }
      const m = Math.min(1, Math.hypot(dx, dy) / R);
      const a = Math.atan2(dy, dx);
      j.x = Math.cos(a) * m; j.y = Math.sin(a) * m;
      this.joyEl.firstElementChild.style.transform = `translate(${j.x * R}px,${j.y * R}px)`;
    } else if (e.pointerId === this.look.id) {
      const l = this.look;
      if (this.flying && this.stick.on) {
        const R2 = R * 1.35;
        let sx = (e.clientX - l.ox) / R2, sy = (e.clientY - l.oy) / R2;
        const n = Math.hypot(sx, sy); if (n > 1) { sx /= n; sy /= n; }
        this.stick.x = sx; this.stick.y = sy;
        this.stickEl.firstElementChild.style.transform = `translate(${sx * R2}px,${sy * R2}px)`;
      } else {
        // coalesced events give the full finger path on fast swipes
        const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
        if (evs && evs.length) { const last = evs[evs.length - 1]; l.dx += last.clientX - l.lx; l.dy += last.clientY - l.ly; l.lx = last.clientX; l.ly = last.clientY; }
        else { l.dx += e.clientX - l.lx; l.dy += e.clientY - l.ly; l.lx = e.clientX; l.ly = e.clientY; }
      }
    }
  }

  up(e) {
    if (e.pointerType === 'mouse') return;
    const b = this.held.get(e.pointerId);
    if (b) { this.release(b); this.held.delete(e.pointerId); return; }
    if (e.pointerId === this.joy.id) {
      this.joy.id = null; this.joy.x = 0; this.joy.y = 0;
      this.joyEl.classList.add('rest');
      this.joyEl.style.left = ''; this.joyEl.style.top = '';
      this.joyEl.firstElementChild.style.transform = 'translate(0px,0px)';
    } else if (e.pointerId === this.look.id) {
      this.look.id = null;
      this.stick.on = false; this.stick.x = 0; this.stick.y = 0;
      this.stickEl.hidden = true;
    }
  }

  release(b) {
    b.classList.remove('on');
    const k = b.dataset.k;
    if (k === 'mine') this.o.mine(false);
    else if (b.dataset.hold) this.o.key(k, false);
    for (const [id, v] of this.held) if (v === b) this.held.delete(id);
  }

  releaseAll() {
    for (const b of [...this.held.values()]) this.release(b);
    this.held.clear();
    this.joy.id = null; this.joy.x = this.joy.y = 0;
    this.look.id = null; this.look.dx = this.look.dy = 0;
    this.stick.on = false; this.stick.x = this.stick.y = 0;
    this.joyEl.classList.add('rest'); this.joyEl.style.left = ''; this.joyEl.style.top = '';
    this.joyEl.firstElementChild.style.transform = '';
    this.stickEl.hidden = true;
  }

  // look delta in screen pixels since the last call
  takeLook() {
    const d = { x: this.look.dx, y: this.look.dy };
    this.look.dx = 0; this.look.dy = 0;
    return d;
  }
}
