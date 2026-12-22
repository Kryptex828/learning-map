// Free pan and zoom for the map: drag, pinch, mouse wheel, keyboard. The maths is pure (layout.test.mjs); attach() wires it to a viewport.
// A view is { x, y, s }: canvas point p shows at p * s + (x, y) on screen.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const MAX = 2;
const EDGE = 12;

// Shows the whole canvas; `foot` is the strip at the bottom covered by the info panel.
export function fit(vp, size, foot = 0) {
  const h = Math.max(1, vp.h - foot);
  const s = clamp(Math.min((vp.w - EDGE * 2) / size.w, (h - EDGE * 2) / size.h), 0.05, 1);
  return { s, x: (vp.w - size.w * s) / 2, y: (h - size.h * s) / 2 };
}
// Free movement, but the middle of the screen always stays over the map, so it cannot be lost.
export const bound = (v, vp, size) => ({ s: v.s, x: clamp(v.x, vp.w / 2 - size.w * v.s, vp.w / 2), y: clamp(v.y, vp.h / 2 - size.h * v.s, vp.h / 2) });
// Zooms by f and keeps the screen point (px, py) over the same spot of the map.
export function zoomAt(v, f, px, py, min) {
  const s = clamp(v.s * f, min, MAX);
  return { s, x: px - (px - v.x) * (s / v.s), y: py - (py - v.y) * (s / v.s) };
}
// Smallest move that brings a box fully into the free area between the course names (`head`) and the panel (`foot`).
export function reveal(v, box, vp, foot = 0, head = 0) {
  const shift = (a, b, lo, hi) => (a < lo || b - a > hi - lo ? lo - a : b > hi ? hi - b : 0);
  const l = box.x * v.s + v.x; const t = box.y * v.s + v.y;
  return { s: v.s, x: v.x + shift(l, l + box.w * v.s, EDGE, vp.w - EDGE), y: v.y + shift(t, t + box.h * v.s, EDGE + head, vp.h - foot - EDGE) };
}
const union = (boxes) => {
  const x = Math.min(...boxes.map((b) => b.x)); const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
};

export function attach(el, canvas, size, { foot = () => 0, head = () => 0, onChange = () => {} } = {}) {
  let v = { x: 0, y: 0, s: 1 }; let atFit = true; let dragged = false; let start = null;
  const pts = new Map();
  const vp = () => ({ w: el.clientWidth, h: el.clientHeight });
  const minS = () => fit(vp(), size, foot()).s * 0.8;
  const set = (next, glide = false) => {
    v = bound(next, { w: vp().w, h: vp().h - foot() }, size); atFit = false; // the free area above the panel
    canvas.classList.toggle('glide', glide);
    canvas.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.s})`;
    onChange(v);
  };
  const local = (e) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const mid = () => { const p = [...pts.values()]; const n = p.length; return { n, x: p.reduce((a, q) => a + q.x, 0) / n, y: p.reduce((a, q) => a + q.y, 0) / n, d: n > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 }; };

  const api = {
    get view() { return v; },
    get atFit() { return atFit; },
    to(next) { set(next); },
    fit(glide = true) { set(fit(vp(), size, foot()), glide); atFit = true; },
    zoom(f) { const { w, h } = vp(); set(zoomAt(v, f, w / 2, (h - foot()) / 2, minS()), true); },
    reveal(box, around = []) { // shows the neighbours too when they fit; the box itself always wins
      const to = (from, b) => reveal(from, b, vp(), foot(), head() * v.s);
      set(to(to(v, union([box, ...around])), box), true);
    },
    showAll(boxes) { // zooms out, never in, until every box is in the free area
      const { w, h } = vp(); const u = union(boxes); const top = EDGE + head() * v.s; const room = h - foot() - EDGE - top;
      const s = clamp(Math.min((w - EDGE * 2) / u.w, room / u.h), minS(), v.s);
      set({ s, x: (w - u.w * s) / 2 - u.x * s, y: top + (room - u.h * s) / 2 - u.y * s }, true);
    },
    centre(box, s) { const { w, h } = vp(); set({ s, x: w / 2 - (box.x + box.w / 2) * s, y: (h - foot() + head() * s) / 2 - (box.y + box.h / 2) * s }, true); },
  };

  el.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    if (!pts.size) { dragged = false; start = local(e); }
    pts.set(e.pointerId, local(e));
  });
  el.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    const a = mid(); pts.set(e.pointerId, local(e)); const b = mid();
    if (!dragged) {
      if (b.n < 2 && Math.hypot(b.x - start.x, b.y - start.y) < 8) return; // still a tap
      dragged = true; pts.forEach((_, id) => { try { el.setPointerCapture(id); } catch { /* pointer already gone */ } });
    }
    let next = { s: v.s, x: v.x + b.x - a.x, y: v.y + b.y - a.y };
    if (b.n > 1 && a.d > 0) next = zoomAt(next, b.d / a.d, b.x, b.y, minS());
    set(next);
  });
  const end = (e) => pts.delete(e.pointerId);
  // Not lostpointercapture: on touch it also fires when setPointerCapture above takes over from the card, which would end the drag.
  for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, end);
  // A mouse released outside the map before the drag started sends no pointerup here.
  el.addEventListener('pointerleave', (e) => { if (!dragged) end(e); });
  el.addEventListener('click', (e) => { if (dragged && e.detail) { e.stopPropagation(); e.preventDefault(); } dragged = false; }, true); // a drag is not a tap
  el.addEventListener('wheel', (e) => {
    e.preventDefault(); const p = local(e);
    set(zoomAt(v, Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * (e.ctrlKey ? 0.01 : 0.002)), p.x, p.y, minS()));
  }, { passive: false });
  el.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const move = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[e.key];
    if (move) set({ s: v.s, x: v.x + move[0], y: v.y + move[1] }, true);
    else if (e.key === '+' || e.key === '=') api.zoom(1.5);
    else if (e.key === '-') api.zoom(1 / 1.5);
    else if (e.key === '0') api.fit();
    else return;
    e.preventDefault();
  });
  const ro = new ResizeObserver(() => { if (!el.clientWidth) return; if (atFit) api.fit(false); else set(v); }); // rotation, or the view being shown
  ro.observe(el);
  return api;
}
