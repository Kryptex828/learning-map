// Home: this week, the next session, what is due for recall, and one line per course that opens into its sessions.
import { weekly, activity, sydneyDay, addDays, GOAL } from './streak.js';
import { IC, svg, stop, fmt, model, load } from './common.js';

const dow = (ymd, w) => new Date(ymd + 'T00:00:00Z').toLocaleDateString('en-AU', { weekday: w, timeZone: 'UTC' });
const opened = new Set(); // courses left open stay open when you come back from another tab

export default {
  id: 'home', title: 'Home', icon: IC.home, route: '#/home', schemaVersion: 1, migrations: {}, settings: null,
  storesData: false, // everything comes from the vault, so Settings shows no backup section

  async init(ctx) {
    const { root, esc } = ctx;
    await load(ctx, this.route, (data) => {
      const M = model(data, ctx);
      const { next, due } = M;
      const act = activity(data.nodes);
      const s = weekly(act);
      const today = sydneyDay();
      const recall = due.slice(0, 3);
      const more = data.nodes.filter((n) => n.status === 'available').length - 1;

      ctx.setTitle(s.left ? `${s.left} to go this week` : 'Weekly goal met');
      ctx.setActions(`<span class="goal" role="progressbar" aria-label="Sessions this week" aria-valuemin="0" aria-valuemax="${GOAL}" aria-valuenow="${Math.min(s.count, GOAL)}" aria-valuetext="${s.count} of ${GOAL} sessions this week">${s.count} of ${GOAL}</span>`);

      const week = Array.from({ length: 7 }, (_, i) => addDays(s.start, i)).map((d) => {
        const c = act.filter((x) => x === d).length;
        const said = c > 1 ? `${c} sessions done` : c ? 'session done' : d > today ? 'still to come' : 'no session';
        return `<li class="day" data-on="${c > 0}" data-today="${d === today}"><span class="dot" aria-hidden="true">${c > 1 ? c : c ? svg(IC.check) : ''}</span><span class="dl" aria-hidden="true">${esc(dow(d, 'narrow'))}</span><span class="sr-only">${esc(dow(d, 'long'))}${d === today ? ' (today)' : ''}: ${said}</span></li>`;
      }).join('');

      const nextHtml = () => {
        const before = M.byId.get(next.prereqs.at(-1)); const after = M.opens(next)[0];
        return `<section class="next" style="${M.line(next.track)}" aria-label="Next session">
          <p class="next-in"><span>Next in ${esc(M.trackOf(next))}</span>${more > 0 ? `<span>${more} more ready</span>` : ''}</p>
          <ol class="slice">
            ${before ? `<li data-status="done">${esc(before.title)}, done</li>` : ''}
            <li data-status="available"><h2 class="next-title">${esc(next.title)}</h2></li>
            ${after ? `<li data-status="locked">Then ${esc(after.title)}</li>` : ''}
          </ol>
          ${M.go(M.startPrompt(next), 'Start in Claude')}
        </section>`;
      };

      const courses = data.tracks.map((t) => {
        const mine = data.nodes.filter((n) => n.track === t.id);
        const by = (st) => mine.filter((n) => n.status === st);
        const old = by('done'); const todo = [...by('available'), ...by('locked')];
        const step = (n, i, list) => { // "Needs X" only when X is not simply the row above
          const plain = n.status === 'locked' && n.prereqs.length === 1 && list[i - 1]?.id === n.prereqs[0];
          return `<li><button type="button" class="step" data-id="${esc(n.id)}" data-status="${n.status}">${stop(n.status)}<span class="n-txt"><span class="step-t">${esc(n.title)}</span><span class="sub">${plain ? 'Locked' : esc(M.detail(n))}${due.includes(n) ? '. Recall due' : ''}</span></span></button></li>`;
        };
        return `<details class="track" style="${M.line(t.id)}" data-track="${esc(t.id)}"${opened.has(t.id) ? ' open' : ''}>
          <summary><span class="track-t">${esc(t.title)}</span><span class="track-n">${old.length} of ${mine.length} done</span>${svg(IC.down)}
            <span class="strip" aria-hidden="true">${[...old, ...todo].map((n) => `<i data-status="${n.status}"></i>`).join('')}</span></summary>
          ${old.length && todo.length ? `<details class="old"><summary>${stop('done')}<span class="grow">${old.length} finished</span>${svg(IC.down)}</summary><ol class="steps">${old.map(step).join('')}</ol></details>` : ''}
          <ol class="steps">${(todo.length ? todo : old).map(step).join('')}</ol>
        </details>`;
      }).join('');

      root.innerHTML = `<div class="home">
        <div class="now">
          <ul class="week" aria-label="This week">${week}</ul>
          ${s.run ? `<p class="run">${svg(IC.flame)}${s.run} ${s.run === 1 ? 'week' : 'weeks'} in a row</p>` : ''}
          ${next ? nextHtml() : '<section class="next"><h2 class="next-title">Every session is done</h2><p class="muted">Ask Claude to add more.</p></section>'}
          ${recall.length ? `<section class="recall" aria-label="Recall due"><div class="grow"><h2>${due.length} due for recall</h2>
            <ul>${recall.map((n) => `<li style="${M.line(n.track)}">${esc(n.title)}<span class="sr-only">, ${esc(M.trackOf(n))}</span></li>`).join('')}</ul></div>
            ${M.go(M.recallPrompt(recall), `Recall ${recall.length}`, 'outline')}</section>` : ''}
        </div>
        <section class="courses" aria-labelledby="courses-h"><div class="courses-head"><h2 id="courses-h">Courses</h2><span>${data.nodes.filter((n) => n.status === 'done').length} of ${data.nodes.length} done</span></div>${courses}
          <p class="map-foot">Updated ${esc(fmt(data.generated))}</p></section>
      </div>`;
      root.querySelectorAll('.step').forEach((b) => b.addEventListener('click', () => M.open(b.dataset.id)));
      root.querySelectorAll('.track').forEach((x) => x.addEventListener('toggle', (e) => { if (e.target === x) opened[x.open ? 'add' : 'delete'](x.dataset.track); }));
    });
  },
};
