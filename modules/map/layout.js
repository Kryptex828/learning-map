// Skill tree layout: courses grow outward from a hub, sessions sit on rings round it. Taller than wide, so the whole tree fits a phone.
// Pure function of map.json, testable without a browser (layout.test.mjs).
export const BASE = { R: 92, ORBIT: 72, CAP: 84, HUB: 104, GAP: 196, MARGIN: 110 }; // tap radius, key-point orbit, the same for a capstone, hub, least distance between sessions
const LABEL = { w: 400, h: 190 }; // room for a course name in the overview
const rad = (a) => (a * Math.PI) / 180;
const rx = (r) => 250 + 220 * (r - 1);
const ry = (r) => 310 + 277 * (r - 1);
const spot = (r, a) => ({ ring: r, a, x: rx(r) * Math.cos(rad(a)), y: ry(r) * Math.sin(rad(a)) });

// Chosen spots, [ring, angle]: 0 is right, 90 is down. A session not listed here gets a free spot by itself, and never moves these.
const SPOT = {
  'ss-s0': [1, 180], 'ss-m1-s1': [2, 168], 'ss-m2-s1': [2, 190], 'ss-m2-s2': [2, 212], 'ss-m3-s1': [3, 212], 'ss-m3-s2': [3, 196], 'ss-m3-s3': [3, 180], 'ss-m4-s1': [3, 164],
  'jd-s1': [1, -90], 'jd-s2': [1, -133], 'jd-s3': [2, -126], 'jd-s4': [2, -104], 'jd-s5': [2, -82], 'jd-s6': [3, -86], 'jd-s7': [3, -102], 'jd-s8': [3, -119],
  'fl-s1': [1, -45], 'fl-s2': [1, 0], 'fl-s3': [2, 18], 'fl-s4': [2, -5], 'fl-s5': [2, -28], 'fl-s6': [2, -53], 'fl-s7': [3, -64], 'fl-s8': [3, -49], 'fl-s9': [3, -34], 'fl-s10': [3, -19], 'fl-s11': [3, -4], 'fl-s12': [3, 11], 'fl-s13': [3, 26],
  'rm-s1': [1, 45], 'rm-s2': [1, 90], 'rm-s3': [1, 135], 'rm-s4': [2, 140], 'rm-s5': [2, 117], 'rm-s6': [2, 94], 'rm-s7': [2, 71], 'rm-s8d': [2, 46], 'rm-s9c': [3, 43], 'rm-s8': [3, 62], 'rm-s9': [3, 80],
  'rm-s12': [4, 71], 'rm-s13': [4, 86], 'rm-s14': [4, 101], 'rm-s15': [4, 116], 'rm-s16': [3, 116], 'rm-s17': [3, 134], 'rm-s10': [4, 133], 'rm-s11': [4, 146],
  'hab-s1': [4, -131], 'hab-s2': [4, -118], 'hab-s3': [4, -105], 'inf-s1': [4, -92], 'inf-s2': [4, -79], 'inf-s3': [4, -66.5], 'inf-s4': [4, -55], 'inf-s5': [5, -45],
  'ppl-s1': [4, -40], 'ppl-s2': [4, -29.5], 'ppl-s3': [4, -19], 'ppl-s4': [4, -9], 'ppl-s5': [4, 1], 'eco-s1': [4, 11], 'eco-s2': [4, 21], 'eco-s3': [4, 31.5], 'eco-s4': [5, 35], 'eco-s5': [5, 44],
  'fl-s14': [4, 44], 'fl-s15': [4, 56],
};
// Chosen places for the course names, top left corner from the hub. Used while free, otherwise the name finds its own.
const NAME = { course: [-860, 334], jd: [-860, -750], hab: [-770, -1290], inf: [130, -1405], ppl: [550, -1287], eco: [577, 1079], fin: [155, 1173], rel: [-860, 1097] };
export const isCapstone = (n) => /capstone/i.test(n.title);

const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const turnOf = (a, b) => ((b - a + 540) % 360) - 180; // shortest way round, in degrees
const arc = (p, q) => p.ring && p.ring === q.ring && Math.abs(turnOf(p.a, q.a)) < 60; // neighbours on a ring are joined along it
// Points along the line between two spots, ends left out.
const along = (p, q) => Array.from({ length: 11 }, (_, i) => {
  const t = (i + 1) / 12;
  return arc(p, q) ? spot(p.ring, p.a + turnOf(p.a, q.a) * t) : { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
});
const crosses = (a, b, c, d) => { const s = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)); return s(a, b, c) !== s(a, b, d) && s(c, d, a) !== s(c, d, b); };
const HUB = { x: 0, y: 0 };

// The cheapest free spot: close to what it needs, no line through another session, and the tree no wider than it has to be.
function place(from, taken, lines) {
  let best = null; let low = Infinity;
  const halfW = Math.max(rx(3), ...taken.map((p) => Math.abs(p.x))); const halfH = Math.max(ry(4), ...taken.map((p) => Math.abs(p.y)));
  const drawn = lines.map(([p, q]) => along(p, q));
  const last = Math.max(3, ...taken.map((p) => p.ring)) + 1;
  for (let r = 1; r <= last; r++) {
    for (let a = -180; a < 180; a += 3) {
      const s = spot(r, a);
      if (taken.some((p) => dist(p, s) < BASE.GAP)) continue;
      let cost = Math.max(0, Math.abs(s.x) - halfW) * 4 + Math.max(0, Math.abs(s.y) - halfH) * 2 + from.reduce((t, f) => t + dist(f, s), 0);
      if (cost >= low) continue;
      for (const f of from) {
        const way = along(f, s);
        cost += 900 * taken.filter((p) => p !== f && way.some((w) => dist(w, p) < BASE.CAP + 6)).length
          + 500 * lines.filter(([p, q]) => p !== f && q !== f && crosses(f, s, p, q)).length;
      }
      cost += 900 * drawn.filter((way) => way.some((w) => dist(w, s) < BASE.CAP + 6)).length;
      if (cost < low) { low = cost; best = s; }
    }
  }
  return best; // never null: the last ring is always empty
}

const off = (x, y, p) => Math.hypot(Math.max(x - p.x, 0, p.x - x - LABEL.w), Math.max(y - p.y, 0, p.y - y - LABEL.h)); // from a name to a point
// The free patch nearest to the course's own sessions, for its name.
function label(mine, taken, lines, others, b, at) {
  const pts = [...taken, ...lines.flatMap(([p, q]) => along(p, q).map((w) => ({ ...w, thin: true })))];
  const clear = (x, y) => !pts.some((p) => off(x, y, p) < (p.thin ? 12 : BASE.R)) && off(x, y, HUB) >= BASE.HUB + 20
    && !others.some((o) => x < o.x + LABEL.w + 20 && o.x < x + LABEL.w + 20 && y < o.y + LABEL.h && o.y < y + LABEL.h);
  if (at && clear(...at)) return { x: at[0], y: at[1] };
  let best = null; let low = Infinity;
  for (let y = b.y0 - LABEL.h; y <= b.y1; y += 20) {
    for (let x = b.x0; x <= b.x1 - LABEL.w; x += 20) {
      const gap = (p) => off(x, y, p);
      const cost = mine.reduce((s, p) => s + gap(p), 0) / mine.length + Math.min(...mine.map(gap)) * 2 + (Math.max(0, b.y0 - y) + Math.max(0, y + LABEL.h - b.y1)) * 0.3;
      if (cost >= low || !clear(x, y)) continue;
      low = cost; best = { x, y };
    }
  }
  return best || { x: b.x0, y: b.y0 - LABEL.h * (others.length + 1) };
}

// k scales every size with the user's font size (1 = 16 px root).
export function layout(data, k = 1) {
  const byId = new Map(data.nodes.map((n) => [n.id, n]));
  const raw = new Map(data.nodes.filter((n) => SPOT[n.id]).map((n) => [n.id, spot(...SPOT[n.id])]));
  const taken = [...raw.values()];
  const lines = [];
  const join = (n) => { for (const p of n.prereqs.length ? n.prereqs.map((i) => raw.get(i)) : [HUB]) if (p) lines.push([p, raw.get(n.id)]); };
  data.nodes.filter((n) => raw.has(n.id)).forEach(join);
  // the rest in the order of the list, each after what it needs; a cycle (rejected by the export) is broken where it is met
  const visit = (n, open = new Set()) => {
    if (!n || raw.has(n.id) || open.has(n.id)) return;
    open.add(n.id); n.prereqs.forEach((p) => visit(byId.get(p), open));
    const from = n.prereqs.map((p) => raw.get(p)).filter(Boolean);
    const s = place(from.length ? from : [HUB], taken, lines);
    raw.set(n.id, s); taken.push(s); join(n);
  };
  data.nodes.forEach((n) => visit(n));

  const xs = taken.map((p) => p.x); const ys = taken.map((p) => p.y);
  const b = { x0: Math.min(-BASE.HUB, ...xs) - BASE.MARGIN, x1: Math.max(BASE.HUB, ...xs) + BASE.MARGIN, y0: Math.min(-BASE.HUB, ...ys) - BASE.MARGIN, y1: Math.max(BASE.HUB, ...ys) + BASE.MARGIN + 40 };
  const names = [];
  for (const t of data.tracks) {
    const mine = data.nodes.filter((n) => n.track === t.id).map((n) => raw.get(n.id));
    if (mine.length) names.push({ id: t.id, title: t.title, ...label(mine, taken, lines, names, b, NAME[t.id]) });
  }
  const top = Math.min(b.y0, ...names.map((l) => l.y)); const end = Math.max(b.y1, ...names.map((l) => l.y + LABEL.h));
  const X = (x) => (x - b.x0) * k; const Y = (y) => (y - top) * k;
  const pos = new Map([...raw].map(([id, p]) => [id, { ring: p.ring, a: p.a, x: X(p.x), y: Y(p.y) }]));
  const hub = { x: X(0), y: Y(0), r: BASE.HUB * k };
  const d = (p, q) => (arc(p, q)
    ? `M${p.x} ${p.y}A${rx(p.ring) * k} ${ry(p.ring) * k} 0 0 ${turnOf(p.a, q.a) > 0 ? 1 : 0} ${q.x} ${q.y}` : `M${p.x} ${p.y}L${q.x} ${q.y}`);

  const state = (from, n) => (from && from.status !== 'done') || n.status === 'locked' ? 'pending' : n.status === 'done' ? 'done' : 'active';
  const edges = data.nodes.flatMap((n) => (n.prereqs.length
    ? n.prereqs.map((p) => ({ from: p, to: n.id, state: state(byId.get(p), n), d: d(pos.get(p), pos.get(n.id)) }))
    : [{ from: null, to: n.id, state: state(null, n), d: d(hub, pos.get(n.id)) }]));
  edges.sort((p, q) => (q.state === 'pending') - (p.state === 'pending')); // coloured lines are drawn over grey ones
  // related sessions: a curve that leans in towards the hub
  const links = (data.links || []).filter((l) => pos.has(l.a) && pos.has(l.b)).map((l) => {
    const p = pos.get(l.a); const q = pos.get(l.b); const lean = (u, v, h) => (u + v) / 2 * 0.65 + h * 0.35;
    return { a: l.a, b: l.b, d: `M${p.x} ${p.y}Q${lean(p.x, q.x, hub.x)} ${lean(p.y, q.y, hub.y)} ${q.x} ${q.y}` };
  });
  return {
    pos, hub, edges, links, width: (b.x1 - b.x0) * k, height: (end - top) * k,
    labels: names.map((l) => ({ id: l.id, title: l.title, x: X(l.x), y: Y(l.y), w: LABEL.w * k, h: LABEL.h * k, side: l.x + LABEL.w / 2 < -150 ? 'left' : l.x + LABEL.w / 2 > 150 ? 'right' : 'center' })),
    g: Object.fromEntries(Object.entries(BASE).map(([n, v]) => [n, v * k])),
  };
}

// Angle (radians) of the first of k key points round a session, turned so they stay clear of the lines running into it.
export function orbitTurn(p, k, ends) {
  const angles = ends.map((q) => Math.atan2(q.y - p.y, q.x - p.x));
  const off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  let best = 0; let most = -1;
  for (let t = 0; t < 24; t++) {
    const a = (t / 24) * ((2 * Math.PI) / k);
    const clear = Math.min(...Array.from({ length: k }, (_, i) => Math.min(...angles.map((l) => off(l, a + (i * 2 * Math.PI) / k)))));
    if (clear > most + 1e-6) { most = clear; best = a; }
  }
  return best;
}

// Everything a session builds on (before) and everything it leads to (after), direct or not.
export function chain(nodes, id) {
  const walk = (next) => {
    const seen = new Set(); const todo = [id];
    while (todo.length) for (const m of next(todo.pop())) if (m !== id && !seen.has(m)) { seen.add(m); todo.push(m); }
    return seen;
  };
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return { before: walk((i) => byId.get(i).prereqs), after: walk((i) => nodes.filter((n) => n.prereqs.includes(i)).map((n) => n.id)) };
}
