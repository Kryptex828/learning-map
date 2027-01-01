// Run: node modules/map/layout.test.mjs  (also imported by selftest.html). Checks the tree layout on a small sample and on the real map.json, now and after it grows.
import { layout, chain, orbitTurn, BASE } from './layout.js';
import { fit, bound, zoomAt, reveal, MAX } from './panzoom.js';

const n = (id, track, prereqs = [], status = 'locked') => ({ id, title: id, track, prereqs, status });
const sample = {
  tracks: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }],
  nodes: [n('a1', 'a', [], 'done'), n('a2', 'a', ['a1'], 'done'), n('b1', 'b', [], 'done'), n('b2', 'b', ['b1'], 'done'),
    n('b3', 'b', ['b2'], 'available'), n('b4', 'b', ['b2'], 'available'), n('b5', 'b', ['b3', 'b4']), n('b6', 'b', ['b5'])],
};

const gaps = (L) => { const p = [...L.pos.values()]; return Math.min(...p.flatMap((a, i) => p.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y)))); };
const inside = (L) => [...L.pos.values()].every((p) => p.x >= BASE.R && p.y >= BASE.R && p.x <= L.width - BASE.R && p.y <= L.height - BASE.R) && L.labels.every((l) => l.x >= 0 && l.y >= 0 && l.x + l.w <= L.width && l.y + l.h <= L.height);
const readable = (L) => L.labels.every((l, i) => [...L.pos.values()].every((p) => Math.hypot(Math.max(l.x - p.x, 0, p.x - l.x - l.w), Math.max(l.y - p.y, 0, p.y - l.y - l.h)) >= BASE.R)
  && L.labels.every((m, j) => j <= i || l.x + l.w <= m.x || m.x + m.w <= l.x || l.y + l.h <= m.y || m.y + m.h <= l.y));
const grow = (data, per) => { // the same list with `per` new sessions at the end of every course
  const o = structuredClone(data);
  for (const t of o.tracks) { let last = o.nodes.filter((x) => x.track === t.id).at(-1)?.id; for (let i = 0; i < per; i++) { o.nodes.push(n(`${t.id}-new${i}`, t.id, last ? [last] : [])); last = `${t.id}-new${i}`; } }
  return o;
};

export function results(real) {
  const L = layout(sample);
  const p = (id) => L.pos.get(id);
  const out = [];
  const t = (name, ok) => out.push(['layout: ' + name, !!ok]);
  t('every node gets a position', sample.nodes.every((x) => p(x.id)));
  t('no two sessions overlap', gaps(L) > BASE.ORBIT * 2);
  t('the canvas holds every session and course name', inside(L));
  t('one edge per prereq link, plus one from the hub to each first session', L.edges.filter((e) => e.from).length === sample.nodes.reduce((s, x) => s + x.prereqs.length, 0) && L.edges.filter((e) => !e.from).map((e) => e.to).join() === 'a1,b1');
  t('edge states: done, active, pending', L.edges.find((e) => e.to === 'b2').state === 'done' && L.edges.find((e) => e.to === 'b3').state === 'active' && L.edges.find((e) => e.to === 'b5').state === 'pending');
  const big = layout(sample, 2);
  t('size scales with the font size (k = 2 doubles everything)', big.g.R === 2 * BASE.R && big.width === L.width * 2 && big.pos.get('b6').y === p('b6').y * 2);
  for (const [name, data] of [['today', real], ['1 more each', grow(real, 1)], ['12 more each', grow(real, 12)], ['a new course', grow({ ...real, tracks: [...real.tracks, { id: 'zz', title: 'New course' }] }, 3)]]) {
    const M = layout(data);
    t(`real list, ${name}: all placed, none overlap, all on the canvas, course names clear`, M.pos.size === data.nodes.length && gaps(M) > BASE.ORBIT * 2 && inside(M) && M.labels.length === data.tracks.length && readable(M));
  }
  const now = layout(real); const later = layout(grow(real, 12)); const shift = (id) => [later.pos.get(id).x - now.pos.get(id).x, later.pos.get(id).y - now.pos.get(id).y].map(Math.round).join();
  t('new sessions never move the ones already there', new Set(real.nodes.map((x) => shift(x.id))).size === 1);
  const turn = orbitTurn({ x: 0, y: 0 }, 4, [{ x: 1, y: 0 }, { x: -1, y: 0 }]);
  t('key points keep clear of the lines', Math.abs(Math.abs(Math.sin(2 * turn)) - 1) < 0.02);
  const cyc = layout({ tracks: sample.tracks, nodes: [n('x', 'a', ['y']), n('y', 'a', ['x'])] });
  t('a cycle does not hang', cyc.pos.size === 2);
  const K = layout({ ...sample, links: [{ a: 'b1', b: 'a2', why: 'w' }, { a: 'a1', b: 'gone', why: 'w' }] });
  t('links: drawn from centre to centre, unknown ids skipped, no effect on positions', K.links.length === 1 && K.links[0].d.startsWith(`M${p('b1').x} ${p('b1').y}Q`) && K.links[0].d.endsWith(` ${p('a2').x} ${p('a2').y}`) && K.pos.get('b6').y === p('b6').y && L.links.length === 0);
  const c = chain(sample.nodes, 'b3');
  t('chain: everything before and after, not siblings or other courses', [...c.before].sort().join() === 'b1,b2' && [...c.after].sort().join() === 'b5,b6');
  const vp = { w: 360, h: 500 }; const size = { w: 1200, h: 1500 }; const near = (a, b) => Math.abs(a - b) < 1e-6;
  const f = fit(vp, size, 60);
  t('fit: the whole map shows above the panel', f.x >= 0 && f.y >= 0 && f.x + size.w * f.s <= vp.w && f.y + size.h * f.s <= vp.h - 60);
  const z = zoomAt({ x: -40, y: 10, s: 0.5 }, 1.5, 100, 200, 0.1);
  t('zoom: the point under the finger stays put', near((100 + 40) / 0.5, (100 - z.x) / z.s) && near((200 - 10) / 0.5, (200 - z.y) / z.s));
  t('zoom: stops at the limits', zoomAt(f, 99, 0, 0, 0.1).s === MAX && zoomAt(f, 0.001, 0, 0, 0.1).s === 0.1);
  const far = bound({ x: 9e9, y: -9e9, s: 1 }, vp, size);
  t('pan: the map cannot be lost off screen', far.x === vp.w / 2 && far.y === vp.h / 2 - size.h);
  const box = { x: 900, y: 1200, w: 168, h: 84 }; const r = reveal({ x: 0, y: 0, s: 1 }, box, vp, 100);
  t('reveal: brings a card into the free area, and leaves a visible one alone', r.x + 900 >= 0 && r.x + 1068 <= 360 && r.y + 1284 <= 400 && near(reveal(r, box, vp, 100).x, r.x) && near(reveal(r, box, vp, 100).y, r.y));
  return out;
}

if (typeof process !== 'undefined' && process.argv[1]?.endsWith('layout.test.mjs')) {
  const { readFileSync } = await import('node:fs');
  const r = results(JSON.parse(readFileSync(new URL('../../data/map.json', import.meta.url), 'utf8'))); r.forEach(([name, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + name));
  const bad = r.filter(([, ok]) => !ok).length; console.log(`${r.length - bad}/${r.length} pass`); process.exit(bad ? 1 : 0);
}
