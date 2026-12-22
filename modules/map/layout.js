// Graph layout: one column per track, one row per dependency level (top to bottom), branches side by side.
// Tall rather than wide, so the whole map fits a phone screen. Pure function of map.json, testable without a browser (layout.test.mjs).
export const BASE = { NW: 160, NH: 72, GX: 8, GY: 32, LANE_TOP: 184, LANE_PAD: 8, LANE_GAP: 8, SX: 24 }; // SX: middle of the stop, from the left of its box
export const G = BASE;

// k scales every size with the user's font size (1 = 16 px root), so bigger text still fits inside each node.
export function layout(data, k = 1) {
  const G = Object.fromEntries(Object.entries(BASE).map(([a, b]) => [a, b * k]));
  const byId = new Map(data.nodes.map((n) => [n.id, n]));
  const memo = new Map();
  const level = (n, seen = new Set()) => { // longest path from a root; a cycle (rejected by the export) counts as a root
    if (memo.has(n.id)) return memo.get(n.id);
    if (seen.has(n.id)) return 0;
    seen.add(n.id);
    const l = n.prereqs.length ? 1 + Math.max(...n.prereqs.map((p) => level(byId.get(p), seen))) : 0;
    memo.set(n.id, l);
    return l;
  };
  data.nodes.forEach((n) => level(n));

  const maxLevel = Math.max(0, ...memo.values());
  const height = G.LANE_TOP + (maxLevel + 1) * G.NH + maxLevel * G.GY + G.LANE_PAD * 2;
  const pos = new Map();
  const lanes = [];
  let x = 0;
  for (const t of data.tracks) {
    const mine = data.nodes.filter((n) => n.track === t.id).sort((a, b) => memo.get(a.id) - memo.get(b.id));
    const taken = new Map(); // level -> columns used
    let cols = 1;
    for (const n of mine) {
      const l = memo.get(n.id);
      const used = taken.get(l) || new Set();
      const first = n.prereqs.map((p) => pos.get(p)).find((p) => p && p.lane === t.id);
      let c = first ? first.col : 0;
      while (used.has(c)) c++;
      used.add(c); taken.set(l, used);
      cols = Math.max(cols, c + 1);
      pos.set(n.id, { lane: t.id, col: c, level: l, x: x + G.LANE_PAD + c * (G.NW + G.GX), y: G.LANE_TOP + l * (G.NH + G.GY) });
    }
    const w = G.LANE_PAD * 2 + cols * G.NW + (cols - 1) * G.GX;
    lanes.push({ id: t.id, title: t.title, x, w, cols });
    x += w + G.LANE_GAP;
  }
  const width = Math.max(0, x - G.LANE_GAP);

  const edges = [];
  for (const n of data.nodes) {
    for (const pid of n.prereqs) {
      const a = pos.get(pid); const b = pos.get(n.id); const from = byId.get(pid);
      // stop to stop: straight down, or across in the gap above the later stop with rounded corners, like a train map
      const x1 = a.x + G.SX; const y1 = a.y + G.NH / 2; const x2 = b.x + G.SX; const y2 = b.y + G.NH / 2;
      const ym = b.y - G.GY / 2; const r = G.GY / 2; const side = Math.sign(x2 - x1) * r;
      edges.push({
        from: pid, to: n.id,
        state: from.status !== 'done' || n.status === 'locked' ? 'pending' : n.status === 'done' ? 'done' : 'active',
        d: `M${x1} ${y1}` + (side ? `V${ym - r}Q${x1} ${ym} ${x1 + side} ${ym}H${x2 - side}Q${x2} ${ym} ${x2} ${ym + r}` : '') + `V${y2}`,
      });
    }
  }
  edges.sort((a, b) => (b.state === 'pending') - (a.state === 'pending')); // coloured lines are drawn over grey ones
  // related sessions: a curve between the facing sides of the two cards
  const links = (data.links || []).filter((l) => pos.has(l.a) && pos.has(l.b)).map((l) => {
    const [a, b] = [pos.get(l.a), pos.get(l.b)].sort((p, q) => p.x - q.x);
    const x1 = a.x + G.NW; const x2 = b.x; const y1 = a.y + G.NH / 2; const y2 = b.y + G.NH / 2; const bend = Math.max(24, (x2 - x1) / 2);
    return { a: l.a, b: l.b, d: `M${x1} ${y1}C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}` };
  });
  return { pos, lanes, edges, links, width, height, g: G };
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
