// Galaxy map: a rotatable 3D star chart drawn on a 2D canvas around the current system.
import * as THREE from 'three';
import { starsNear, blackbody } from '../world/galaxy.js';

export class GalaxyMap {
  constructor(canvas, onSelect) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.onSelect = onSelect;
    this.yaw = 0.6; this.pitch = 0.55; this.zoom = 1;
    this.stars = [];
    this.center = new THREE.Vector3();
    this.current = null;
    this.sel = null;
    this.range = 30;
    this.visited = new Set();
    // one pointer rotates (a short tap selects), two pointers pinch to zoom
    const pts = new Map();
    let drag = null, pinch = 0;
    canvas.addEventListener('pointerdown', (e) => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, moved: 0 };
      else { drag = null; const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      p.x = e.clientX; p.y = e.clientY;
      if (pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0 && d > 0) this.zoom = Math.max(0.5, Math.min(3, this.zoom * d / pinch));
        pinch = d;
        return;
      }
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      drag.x = e.clientX; drag.y = e.clientY;
      this.yaw += dx * 0.006; this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch + dy * 0.006));
    });
    const end = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (e.type === 'pointerup' && drag && drag.moved < (e.pointerType === 'touch' ? 14 : 6)) this.pick(e.clientX, e.clientY);
      drag = null; pinch = 0;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', (e) => { this.zoom = Math.max(0.5, Math.min(3, this.zoom * Math.exp(-e.deltaY * 0.001))); e.preventDefault(); }, { passive: false });
  }
  open(current, visited) {
    this.current = current;
    this.visited = visited;
    this.center.copy(current.pos);
    this.stars = starsNear(current.pos, 70);
    if (!this.stars.find((s) => s.id === current.id)) this.stars.push(current);
    this.sel = null;
    this.resize();
  }
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.c.width = this.c.clientWidth * dpr; this.c.height = this.c.clientHeight * dpr;
    this.dpr = dpr;
  }
  project(p) {
    const W = this.c.width, H = this.c.height;
    const v = p.clone().sub(this.center);
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    let x = v.x * cy - v.z * sy, z = v.x * sy + v.z * cy;
    let y = v.y * cp - z * sp; z = v.y * sp + z * cp;
    const f = Math.min(W, H) * 0.012 * this.zoom;
    const persp = 220 / (220 + z * 2);
    return { x: W / 2 + x * f * persp, y: H / 2 - y * f * persp, z, s: persp };
  }
  pick(cx, cy) {
    const r = this.c.getBoundingClientRect();
    const x = (cx - r.left) * this.dpr, y = (cy - r.top) * this.dpr;
    let best = null, bd = 28 * this.dpr;
    for (const s of this.stars) {
      const p = this.project(s.pos);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bd) { bd = d; best = s; }
    }
    this.sel = best;
    if (this.onSelect) this.onSelect(best);
  }
  draw(t) {
    const g = this.g, W = this.c.width, H = this.c.height;
    g.clearRect(0, 0, W, H);
    // grid plane
    g.strokeStyle = 'rgba(241,237,228,0.07)'; g.lineWidth = 1;
    for (let i = -6; i <= 6; i++) {
      const a = this.project(this.center.clone().add(new THREE.Vector3(i * 10, 0, -60)));
      const b = this.project(this.center.clone().add(new THREE.Vector3(i * 10, 0, 60)));
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      const c = this.project(this.center.clone().add(new THREE.Vector3(-60, 0, i * 10)));
      const d = this.project(this.center.clone().add(new THREE.Vector3(60, 0, i * 10)));
      g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(d.x, d.y); g.stroke();
    }
    // jump range ring
    g.strokeStyle = 'rgba(169,219,230,0.35)'; g.setLineDash([6 * this.dpr, 6 * this.dpr]);
    g.beginPath();
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const p = this.project(this.center.clone().add(new THREE.Vector3(Math.cos(a) * this.range, 0, Math.sin(a) * this.range)));
      i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y);
    }
    g.stroke(); g.setLineDash([]);
    const list = this.stars.map((s) => ({ s, p: this.project(s.pos) })).sort((a, b) => b.p.z - a.p.z);
    for (const { s, p } of list) {
      const col = blackbody(s.temp).map((c) => Math.round(Math.pow(c, 1 / 2.2) * 255));
      const base = this.project(new THREE.Vector3(s.pos.x, this.center.y, s.pos.z));
      g.strokeStyle = 'rgba(241,237,228,0.12)';
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(base.x, base.y); g.stroke();
      const r = (1.1 + s.rf * 1.3) * this.dpr * Math.min(1.6, p.s) * Math.sqrt(this.zoom);
      const grd = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3);
      grd.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},0.5)`); grd.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`);
      g.fillStyle = grd; g.beginPath(); g.arc(p.x, p.y, r * 3, 0, Math.PI * 2); g.fill();
      g.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fill();
      const isCur = this.current && s.id === this.current.id;
      if (isCur || s === this.sel || this.visited.has(s.id)) {
        g.font = `${(isCur || s === this.sel ? 600 : 400)} ${13 * this.dpr}px "IBM Plex Sans KR", sans-serif`;
        g.fillStyle = s === this.sel ? '#a9dbe6' : isCur ? '#f1ede4' : 'rgba(241,237,228,0.55)';
        g.fillText(isCur ? `${s.name} (현재 위치)` : s.name, p.x + r + 8 * this.dpr, p.y + 4 * this.dpr);
      }
      if (s === this.sel) {
        g.strokeStyle = '#a9dbe6'; g.lineWidth = 1.5 * this.dpr;
        const k = r + 6 * this.dpr + Math.sin(t * 4) * 2 * this.dpr;
        g.strokeRect(p.x - k, p.y - k, k * 2, k * 2);
        g.lineWidth = 1;
      }
    }
  }
}
