// Run: node modules/map/layout.test.mjs  (also imported by selftest.html). Checks the graph layout on the real map.json shape.
import { layout, G } from './layout.js';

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
  t('a node sits right of all its prereqs', sample.nodes.every((x) => x.prereqs.every((q) => p(x.id).x > p(q).x)));
  t('levels follow the longest path', p('b5').level === 3 && p('b6').level === 4 && p('a2').level === 1);
  t('branch siblings share a level but not a row', p('b3').level === p('b4').level && p('b3').row !== p('b4').row);
  const boxes = sample.nodes.map((x) => ({ id: x.id, ...p(x.id) }));
  const clash = boxes.some((a, i) => boxes.some((b, j) => j > i && a.x < b.x + G.NW && b.x < a.x + G.NW && a.y < b.y + G.NH && b.y < a.y + G.NH));
  t('no two nodes overlap', !clash);
  t('lanes do not overlap and contain their nodes', L.lanes[0].y + L.lanes[0].h <= L.lanes[1].y && boxes.every((b) => { const ln = L.lanes.find((l) => l.id === p(b.id).lane); return b.y >= ln.y && b.y + G.NH <= ln.y + ln.h; }));
  t('one edge per prereq link', L.edges.length === sample.nodes.reduce((s, x) => s + x.prereqs.length, 0));
  t('edge states: done, active, pending', L.edges.find((e) => e.to === 'b2').state === 'done' && L.edges.find((e) => e.to === 'b3').state === 'active' && L.edges.find((e) => e.to === 'b5').state === 'pending');
  t('canvas fits every node', boxes.every((b) => b.x + G.NW <= L.width && b.y + G.NH <= L.height));
  const big = layout(sample, 2);
  t('size scales with the font size (k = 2 doubles node and canvas)', big.g.NW === 2 * G.NW && big.width > L.width * 1.9 && big.pos.get('b6').x > L.pos.get('b6').x * 1.9);
  const cyc = layout({ tracks: sample.tracks, nodes: [n('x', 'a', ['y']), n('y', 'a', ['x'])] });
  t('a cycle does not hang', cyc.pos.size === 2);
  return out;
}

if (typeof process !== 'undefined' && process.argv[1]?.endsWith('layout.test.mjs')) {
  const r = results(); r.forEach(([name, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + name));
  const bad = r.filter(([, ok]) => !ok).length; console.log(`${r.length - bad}/${r.length} pass`); process.exit(bad ? 1 : 0);
}
