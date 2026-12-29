// Memory: reread a finished session's key points and test yourself with flashcards. #/memory, #/memory/<id>, #/memory/<id>/cards, #/memory/mix
// Practice only: nothing is stored or sent, so it never changes the recall schedule.
import { IC, svg, model, load } from './common.js';
import { makeDeck } from './deck.js';

const MIX = 10; // cards in a mixed deck
let run = null; // the deck in progress, kept so that switching apps or tabs does not restart it

function drawList(ctx, data, cards) {
  const { root, esc } = ctx;
  const M = model(data, ctx);
  const done = data.nodes.filter((n) => n.status === 'done');
  const row = (n) => {
    const count = cards[n.id]?.cards.length;
    return `<li><a class="row-open" href="#/memory/${encodeURIComponent(n.id)}" data-id="${esc(n.id)}"><span class="thumb">${M.cover(n)}</span><span class="grow">${esc(M.name(n))}<span class="sub">${esc(M.label(n))}, ${count ? `${count} cards` : 'no cards yet'}</span></span></a></li>`;
  };
  const groups = data.tracks.map((t) => ({ t, mine: done.filter((n) => n.track === t.id) })).filter((g) => g.mine.length)
    .map((g) => `<section style="${M.line(g.t.id)}"><div class="head"><h2>${esc(g.t.title)}</h2></div><ul class="rows">${g.mine.map(row).join('')}</ul></section>`).join('');
  root.innerHTML = `<div class="mem">${done.some((n) => cards[n.id]) ? `<a class="btn" href="#/memory/mix">Mixed deck, ${MIX} cards</a>` : ''}
    ${groups || '<p class="muted">Finish a session and it shows up here.</p>'}</div>`;
}

function drawSession(ctx, data, cards, n) {
  const { root, esc } = ctx;
  const M = model(data, ctx);
  const s = cards[n.id];
  ctx.setTitle(M.name(n));
  root.innerHTML = `<div class="mem"><p class="muted">${esc(M.trackOf(n))}, ${esc(M.label(n).toLowerCase())}</p>
    ${s ? `<ul class="points">${s.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul><a class="btn" href="#/memory/${encodeURIComponent(n.id)}/cards">Flashcards, ${s.cards.length} cards</a>`
    : '<p>No key points or cards for this session yet.</p>'}</div>`;
}

function drawDeck(ctx, data, cards, ids, size) {
  const { root, esc } = ctx;
  const M = model(data, ctx);
  const key = location.hash;
  if (run?.key !== key || run.i >= run.items.length) run = { key, items: makeDeck(cards, ids, size), i: 0, right: 0, picked: null };
  if (!run.items.length) { ctx.navigate('#/memory'); return; }

  const show = () => {
    const c = run.items[run.i];
    if (!c) {
      root.innerHTML = `<div class="mem"><h2 class="q" tabindex="-1">${run.right} of ${run.items.length} right</h2><button type="button" class="btn" id="again">Another go</button><a class="btn text" href="#/memory">Back to Memory</a></div>`;
      root.querySelector('#again').onclick = () => { run = null; drawDeck(ctx, data, cards, ids, size); };
      root.querySelector('.q').focus();
      return;
    }
    const answered = run.picked !== null;
    const ok = answered && c.options[run.picked].ok;
    const opts = c.options.map((o, i) => {
      const mark = !answered ? '' : o.ok ? 'right' : i === run.picked ? 'wrong' : '';
      return `<li><button type="button" class="opt" data-i="${i}"${mark ? ` data-mark="${mark}"` : ''}${answered ? ' aria-disabled="true"' : ''}><span class="grow">${esc(o.t)}</span>${mark ? `${svg(mark === 'right' ? IC.check : IC.close)}<span class="sr-only">, ${mark === 'right' ? 'the right answer' : 'your answer, wrong'}</span>` : ''}</button></li>`;
    }).join('');
    root.innerHTML = `<div class="mem"><p class="muted">Card ${run.i + 1} of ${run.items.length}, ${esc(M.name(M.byId.get(c.id)))}</p><h2 class="q" tabindex="-1">${esc(c.q)}</h2>
      <ul class="opts">${opts}</ul>
      <div role="status">${answered ? `<p class="verdict">${ok ? 'Right.' : 'Not quite.'} ${esc(c.why)}</p>` : ''}</div>
      ${answered ? `<button type="button" class="btn" id="next">${run.i + 1 < run.items.length ? 'Next card' : 'See score'}</button>` : ''}</div>`;
    root.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => {
      if (run.picked !== null) return;
      run.picked = +b.dataset.i;
      if (c.options[run.picked].ok) run.right++;
      ctx.haptic(15);
      show();
      root.querySelector('#next').focus({ preventScroll: true });
      root.querySelector('#next').scrollIntoView({ block: 'nearest' });
    }));
    root.querySelector('#next')?.addEventListener('click', () => { run.i++; run.picked = null; show(); scrollTo(0, 0); root.querySelector('.q')?.focus({ preventScroll: true }); });
  };
  show();
}

export default {
  id: 'memory', title: 'Memory', icon: IC.cards, route: '#/memory', schemaVersion: 1, migrations: {}, settings: null, storesData: false,

  async init(ctx) {
    const hash = location.hash;
    const [id, view] = ctx.sub.map(decodeURIComponent);
    const res = await fetch('data/cards.json'); // a failure shows the shell's "could not load" screen with a retry
    if (!res.ok) throw new Error('Cards could not load (HTTP ' + res.status + ')');
    const cards = await res.json();
    if (location.hash !== hash) return; // moved on while loading: all screens share one root
    await load(ctx, hash, (data) => {
      const done = data.nodes.filter((n) => n.status === 'done');
      if (!id) { drawList(ctx, data, cards); return; }
      if (id === 'mix') { ctx.setTitle('Mixed deck'); drawDeck(ctx, data, cards, done.map((n) => n.id), MIX); return; }
      const n = done.find((x) => x.id === id);
      if (!n) { ctx.navigate('#/memory'); return; }
      if (view === 'cards') { ctx.setTitle(model(data, ctx).name(n)); drawDeck(ctx, data, cards, [n.id]); } else drawSession(ctx, data, cards, n);
    });
  },
};
