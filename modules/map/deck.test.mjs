// Deck logic and a shape check of the public cards. Node: `node modules/map/deck.test.mjs`. Browser: selftest.html imports results(cards, map).
import { makeDeck } from './deck.js';

export function results(cards, map) {
  const r = [];
  const t = (name, ok) => r.push([name, !!ok]);
  const ids = new Set(map.nodes.map((n) => n.id));
  t('cards: every entry is a known session', Object.keys(cards).every((id) => ids.has(id)));
  t('cards: every card has a question, four different answers and a reason', Object.values(cards).every((s) => s.points.length && s.cards.length
    && s.cards.every((c) => c.length === 6 && c.every((x) => typeof x === 'string' && x) && new Set(c.slice(1, 5)).size === 4)));
  const all = makeDeck(cards, Object.keys(cards));
  t('deck: all cards once, four answers, one right', all.length === Object.values(cards).reduce((a, s) => a + s.cards.length, 0)
    && new Set(all.map((c) => c.id + c.q)).size === all.length && all.every((c) => c.options.length === 4 && c.options.filter((o) => o.ok).length === 1));
  t('deck: capped, only from the asked sessions, unknown ids skipped', makeDeck(cards, ['rm-s1', 'nope'], 3).length === 3 && makeDeck(cards, ['rm-s1']).every((c) => c.id === 'rm-s1') && makeDeck(cards, ['nope']).length === 0);
  t('deck: the right answer is not always first', new Set(all.map((c) => c.options.findIndex((o) => o.ok))).size > 1);
  return r;
}

if (typeof process !== 'undefined' && process.argv[1]?.endsWith('deck.test.mjs')) {
  const { readFileSync } = await import('node:fs');
  const read = (f) => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url), 'utf8'));
  const r = results(read('cards.json'), read('map.json'));
  for (const [n, ok] of r) console.log((ok ? 'PASS ' : 'FAIL ') + n);
  process.exit(r.every(([, ok]) => ok) ? 0 : 1);
}
