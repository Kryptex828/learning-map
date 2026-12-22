// Run: node modules/map/layout.test.mjs  (also imported by selftest.html). Checks the graph layout on the real map.json shape.
import { layout, chain, G } from './layout.js';
import { fit, bound, zoomAt, reveal, MAX } from './panzoom.js';

const n = (id, track, prereqs = [], status = 'locked') => ({ id, title: id, track, prereqs, status });
const sample = {
  tracks: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }],
  nodes: [n('a1', 'a', [], 'done'), n('a2', 'a', ['a1'], 'done'), n('b1', 'b', [], 'done'), n('b2', 'b', ['b1'], 'done'),
    n('b3', 'b', ['b2'], 'available'), n('b4', 'b', ['b2'], 'available'), n('b5', 'b', ['b3', 'b4']), n('b6', 'b', ['b5'])],
};

export function results() {
  const L = layout(sample);
  const p = (id) => L.pos.get(id);
  const out = [];
  const t = (name, ok) => out.push(['layout: ' + name, !!ok]);
  t('every node gets a position', sample.nodes.every((x) => p(x.id)));
  t('a node sits below all its prereqs', sample.nodes.every((x) => x.prereqs.every((q) => p(x.id).y > p(q).y)));
  t('levels follow the longest path', p('b5').level === 3 && p('b6').level === 4 && p('a2').level === 1);
  t('branch siblings share a level but not a column', p('b3').level === p('b4').level && p('b3').col !== p('b4').col);
  const boxes = sample.nodes.map((x) => ({ id: x.id, ...p(x.id) }));
  const clash = boxes.some((a, i) => boxes.some((b, j) => j > i && a.x < b.x + G.NW && b.x < a.x + G.NW && a.y < b.y + G.NH && b.y < a.y + G.NH));
  t('no two nodes overlap', !clash);
  t('lanes do not overlap and contain their nodes', L.lanes[0].x + L.lanes[0].w <= L.lanes[1].x && boxes.every((b) => { const ln = L.lanes.find((l) => l.id === p(b.id).lane); return b.x >= ln.x && b.x + G.NW <= ln.x + ln.w; }));
  t('one edge per prereq link', L.edges.length === sample.nodes.reduce((s, x) => s + x.prereqs.length, 0));
  t('edge states: done, active, pending', L.edges.find((e) => e.to === 'b2').state === 'done' && L.edges.find((e) => e.to === 'b3').state === 'active' && L.edges.find((e) => e.to === 'b5').state === 'pending');
  t('canvas fits every node', boxes.every((b) => b.x + G.NW <= L.width && b.y + G.NH <= L.height));
  const big = layout(sample, 2);
  t('size scales with the font size (k = 2 doubles node and canvas)', big.g.NW === 2 * G.NW && big.width > L.width * 1.9 && big.pos.get('b6').y > L.pos.get('b6').y * 1.9);
  const cyc = layout({ tracks: sample.tracks, nodes: [n('x', 'a', ['y']), n('y', 'a', ['x'])] });
  t('a cycle does not hang', cyc.pos.size === 2);
  const K = layout({ ...sample, links: [{ a: 'b1', b: 'a2', why: 'w' }, { a: 'a1', b: 'gone', why: 'w' }] });
  t('links: drawn between the facing sides, unknown ids skipped, no effect on positions', K.links.length === 1 && K.links[0].d.startsWith(`M${p('a2').x + G.NW} `) && K.links[0].d.endsWith(` ${p('b1').x} ${p('b1').y + G.NH / 2}`) && K.pos.get('b6').y === p('b6').y && L.links.length === 0);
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
  const r = results(); r.forEach(([name, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + name));
  const bad = r.filter(([, ok]) => !ok).length; console.log(`${r.length - bad}/${r.length} pass`); process.exit(bad ? 1 : 0);
}
