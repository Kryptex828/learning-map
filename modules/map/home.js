// Home: this week, a shelf of sessions ready to start, what is due for recall, and the courses. A course opens on its own page (#/home/<course>).
import { weekly, activity, sydneyDay, addDays, GOAL } from './streak.js';
import { IC, svg, fmt, model, load } from './common.js';

const dow = (ymd, w) => new Date(ymd + 'T00:00:00Z').toLocaleDateString('en-AU', { weekday: w, timeZone: 'UTC' });

function drawHome(ctx, data) {
  const { root, esc } = ctx;
  const M = model(data, ctx);
  const act = activity(data.nodes);
  const s = weekly(act);
  const today = sydneyDay();
  const recall = M.due.slice(0, 3);
  const ready = data.nodes.filter((n) => n.status === 'available').sort((a, b) => (b === M.next) - (a === M.next));

  const week = Array.from({ length: 7 }, (_, i) => addDays(s.start, i)).map((d) => {
    const c = act.filter((x) => x === d).length;
    const said = c > 1 ? `${c} sessions done` : c ? 'session done' : d > today ? 'still to come' : 'no session';
    return `<li class="day" data-on="${c > 0}" data-today="${d === today}"><span class="dl" aria-hidden="true">${esc(dow(d, 'narrow'))}</span><span class="dot" aria-hidden="true">${c > 1 ? c : c ? svg(IC.check) : ''}</span><span class="sr-only">${esc(dow(d, 'long'))}${d === today ? ' (today)' : ''}: ${said}</span></li>`;
  }).join('');

  const cards = ready.map((n) => `<li class="card" data-id="${esc(n.id)}" style="${M.line(n.track)}">
      <button type="button" class="card-open" data-open="${esc(n.id)}"><span class="cover">${M.cover(n)}</span>
        <span class="card-t"><span class="card-in">${esc(M.trackOf(n))}, ${esc(M.label(n).toLowerCase())}</span><span class="card-name">${esc(M.name(n))}</span>${n.planned ? '<span class="card-in">Notes not written yet</span>' : ''}</span></button>
      ${M.go(M.startPrompt(n), 'Start')}</li>`).join('');

  const tiles = data.tracks.map((t) => {
    const mine = M.inTrack(t.id); const old = mine.filter((n) => n.status === 'done').length;
    const face = mine.find((n) => n.status === 'available') || mine.at(-1);
    return `<li><a class="tile" href="#/home/${encodeURIComponent(t.id)}" data-track="${esc(t.id)}" style="${M.line(t.id)}"><span class="cover">${face ? M.cover(face) : ''}</span><span class="tile-t">${esc(t.title)}<span>${old} of ${mine.length} done</span></span></a></li>`;
  }).join('');

  root.innerHTML = `<div class="home">
    <section class="wk" aria-label="This week">
      <p class="goal"><span role="progressbar" aria-label="Sessions this week" aria-valuemin="0" aria-valuemax="${GOAL}" aria-valuenow="${Math.min(s.count, GOAL)}" aria-valuetext="${s.count} of ${GOAL} sessions this week">${s.left ? `${s.left} more to reach ${GOAL} this week` : `Goal met, ${s.count} this week`}</span>${s.run ? `, ${s.run} ${s.run === 1 ? 'week' : 'weeks'} in a row` : ''}</p>
      <ul class="week">${week}</ul></section>
    <section class="next" aria-label="Ready to start">${cards ? `<ul class="shelf">${cards}</ul>` : '<div class="clear"><h2>Every session is done</h2><p class="muted">Ask Claude to add more.</p></div>'}</section>
    ${recall.length ? `<section class="recall" aria-labelledby="recall-h"><div class="head"><h2 id="recall-h">Recall</h2><span>${M.due.length} due</span></div>
      <ul class="rows">${recall.map((n) => `<li><button type="button" class="row-open" data-open="${esc(n.id)}"><span class="thumb">${M.cover(n)}</span><span class="grow">${esc(M.name(n))}<span class="sub">${esc(M.trackOf(n))}</span></span></button>${M.pill(M.recallPrompt([n]), 'Recall', n)}</li>`).join('')}</ul>
      ${recall.length > 1 ? M.go(M.recallPrompt(recall), `Recall these ${recall.length} together`, 'tonal mix') : ''}</section>` : ''}
    <section class="courses" aria-labelledby="courses-h"><div class="head"><h2 id="courses-h">Courses</h2><span>${data.nodes.filter((n) => n.status === 'done').length} of ${data.nodes.length} done</span></div>
      <ul class="tiles">${tiles}</ul><p class="map-foot">Updated ${esc(fmt(data.generated))}</p></section>
  </div>`;
  root.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => M.open(b.dataset.open)));
}

function drawCourse(ctx, data, id) {
  const { root, esc } = ctx;
  const M = model(data, ctx);
  const t = data.tracks.find((x) => x.id === id);
  if (!t) { ctx.navigate('#/home'); return; }
  const mine = M.inTrack(id);
  const old = mine.filter((n) => n.status === 'done').length;
  const from = Math.max(0, mine.findIndex((n) => n.status !== 'done') - 1); // open on the last finished session, with the earlier ones folded away
  const first = old === mine.length ? 0 : from;
  ctx.setTitle(t.title);
  const row = (n) => {
    const i = mine.indexOf(n);
    const plain = n.status === 'locked' && n.prereqs.length === 1 && mine[i - 1]?.id === n.prereqs[0]; // "Needs X" only when X is not simply the row above
    const more = n.status === 'done' ? `done ${fmt(n.completed, false)}${M.due.includes(n) ? ', recall due' : ''}` : n.status === 'available' ? (n.planned ? 'notes not written yet' : 'ready') : plain ? 'locked' : 'n' + M.detail(n).slice(1);
    return `<li data-status="${n.status}"><button type="button" class="row-open step" data-open="${esc(n.id)}" data-id="${esc(n.id)}" data-status="${n.status}"><span class="thumb"${n.status === 'locked' ? ' data-locked' : ''}>${M.cover(n)}</span><span class="grow">${esc(M.name(n))}<span class="sub">${esc(M.label(n))}, ${esc(more)}</span></span>${n.status === 'done' ? `<span class="mark">${svg(IC.check)}</span>` : n.status === 'locked' ? `<span class="mark" data-locked>${svg(IC.lock)}</span>` : ''}</button>${n.status === 'available' ? M.pill(M.startPrompt(n), 'Start', n) : ''}</li>`;
  };
  const face = mine.find((n) => n.status === 'available') || mine.at(-1);
  root.innerHTML = `<div class="course" style="${M.line(id)}"><div class="cover">${face ? M.cover(face) : ''}</div>
    <div class="course-b"><h1>${esc(t.title)}</h1><p class="muted">${old} of ${mine.length} sessions done</p>
      ${first ? `<details class="earlier"><summary><span class="grow">${first} earlier ${first === 1 ? 'session' : 'sessions'}</span>${svg(IC.down)}</summary><ol class="rows">${mine.slice(0, first).map(row).join('')}</ol></details>` : ''}
      <ol class="rows">${mine.slice(first).map(row).join('')}</ol></div></div>`;
  root.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => M.open(b.dataset.open)));
}

export default {
  id: 'home', title: 'Home', icon: IC.home, route: '#/home', schemaVersion: 1, migrations: {}, settings: null,
  storesData: false, // everything comes from the vault, so Settings shows no backup section
  async init(ctx) {
    const id = ctx.sub[0] && decodeURIComponent(ctx.sub[0]);
    await load(ctx, id ? '#/home/' + ctx.sub[0] : this.route, (data) => (id ? drawCourse(ctx, data, id) : drawHome(ctx, data)));
  },
};
