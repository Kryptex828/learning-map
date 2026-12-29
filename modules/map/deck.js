// Pure flashcard logic. data/cards.json: { id: { points: [..], cards: [[question, right, wrong, wrong, wrong, why]] } }
export function shuffle(list, rand = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Up to n shuffled cards from the given sessions, each with its four answers shuffled.
export const makeDeck = (cards, ids, n = Infinity, rand = Math.random) => shuffle(ids.flatMap((id) => (cards[id]?.cards || []).map((c) => ({ id, c }))), rand)
  .slice(0, n)
  .map(({ id, c: [q, right, a, b, d, why] }) => ({ id, q, why, options: shuffle([{ t: right, ok: true }, { t: a, ok: false }, { t: b, ok: false }, { t: d, ok: false }], rand) }));
