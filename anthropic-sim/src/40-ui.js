// ===================== HUD helpers: toasts, screen fades =====================
function toast(title, body, ic = 'i', color = '#d97757', ms = 7000) {
  const box = $('#toasts'); if (!box) return;
  const t = el('div', 'toast', `<div class="ic" style="background:${color}">${esc(ic)}</div><div><b>${esc(title)}</b>${esc(body)}</div>`);
  box.appendChild(t); while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { t.style.transition = 'opacity .5s'; t.style.opacity = 0; setTimeout(() => t.remove(), 600); }, ms);
}
// fade to black, run fn while the screen is dark, fade back in; input is blocked meanwhile
function fadeTo(fn, hold = .45) {
  const f = $('#fade'); ENG.block++; f.style.opacity = 1;
  setTimeout(() => { try { fn(); } finally { setTimeout(() => { f.style.opacity = 0; ENG.block = Math.max(0, ENG.block - 1); }, hold * 1000); } }, 650);
}
