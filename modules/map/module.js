// Learning map: sessions grouped by track, with done / available / locked state, a Next button and the streak.
// Data: data/map.json, written by the vault's export_map.py. Fetched network-first (see sw.js), so it also works offline.
import { streak } from './streak.js';

const IC = {
  map: 'M20.5 3l-.16.03L15 5.1 9 3 3.36 4.9c-.21.07-.36.25-.36.48V20.5c0 .28.22.5.5.5l.16-.03L9 18.9l6 2.1 5.64-1.9c.21-.07.36-.25.36-.48V3.5c0-.28-.22-.5-.5-.5zM15 19l-6-2.11V5l6 2.11V19z',
  done: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z',
  ready: 'M10 16.5l6-4.5-6-4.5v9zM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z',
  lock: 'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z',
  flame: 'M19.48 12.35c-1.57-4.08-7.16-4.3-5.81-10.23.1-.44-.37-.78-.75-.55C9.29 3.71 6.68 8 8.87 13.62c.18.46-.36.89-.75.59-1.81-1.37-2-3.34-1.84-4.75.06-.52-.62-.77-.91-.34C4.69 10.16 4 11.84 4 14.37c.38 5.6 5.11 7.32 6.81 7.54 2.43.31 5.06-.14 6.95-1.87 2.08-1.93 2.84-5.01 1.72-7.69z',
};
const STATE_ICON = { done: IC.done, available: IC.ready, locked: IC.lock };
const fmt = (ymd) => new Date(ymd + 'T00:00:00Z').toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

export default {
  id: 'map',
  title: 'Map',
  icon: IC.map,
  route: '#/map',
  schemaVersion: 1,
  migrations: {},
  settings: null,

  async init(ctx) {
    const { root, esc } = ctx;

    const draw = (data) => {
      const byId = new Map(data.nodes.map((n) => [n.id, n]));
      const unmet = (n) => n.prereqs.map((p) => byId.get(p)).filter((p) => p.status !== 'done');
      const subOf = (n) => (n.status === 'done' ? `Done ${fmt(n.completed)}`
        : n.status === 'available' ? (n.planned ? 'Ready. Notes not written yet' : 'Ready to start')
          : 'Needs ' + unmet(n).map((p) => p.title).join(' and '));
      const done = data.nodes.filter((n) => n.status === 'done').length;
      const total = data.nodes.length;
      const s = streak(data.nodes.map((n) => n.completed).filter(Boolean));
      const next = byId.get(data.next);
      const avail = data.nodes.filter((n) => n.status === 'available').length;
      const streakMsg = s.doneToday ? 'Session done today.'
        : s.atRisk ? (s.restUsed ? 'Rest day used. Finish a session today to keep it.' : 'Finish a session today to keep it.')
          : s.count > 0 ? 'No session yet today. Your rest day covers a skip.'
            : 'No streak yet. Finish a session to start one.';
      ctx.banner(s.atRisk ? `${s.count}-day streak at risk. ${streakMsg}` : '');

      const lanes = data.tracks.map((t) => {
        const items = data.nodes.filter((n) => n.track === t.id).map((n) => `<li><button type="button" class="node" data-id="${esc(n.id)}" data-status="${n.status}">${svg(STATE_ICON[n.status])}<span class="grow"><span class="title">${esc(n.title)}</span><span class="sub">${esc(subOf(n))}</span></span></button></li>`);
        return `<h2 class="section-title">${esc(t.title)}</h2><ol class="lane">${items.join('')}</ol>`;
      }).join('');

      root.innerHTML = `
        <section class="card summary" aria-label="Progress">
          <div class="streak-row">${svg(IC.flame)}<div><div class="streak-n">${s.count}-day streak</div><div class="sub">${esc(streakMsg)}</div></div></div>
          <div><progress max="${total}" value="${done}" aria-label="Sessions done"></progress><div class="sub">${done} of ${total} sessions done. Map updated ${esc(fmt(data.generated))}</div></div>
          ${next ? `<button type="button" class="btn tonal" id="next">Next: ${esc(next.title)}</button>${avail > 1 ? `<div class="sub">${avail - 1} more ready</div>` : ''}`
    : '<div class="sub">All sessions done. Ask Claude to add more.</div>'}
        </section>${lanes}`;

      const open = (id) => {
        const n = byId.get(id);
        const tr = data.tracks.find((t) => t.id === n.track);
        const unlocks = data.nodes.filter((m) => m.prereqs.includes(n.id));
        const body = document.createElement('div'); body.className = 'node-sheet';
        body.innerHTML = `<p class="muted">${esc(tr.title)}. ${esc(subOf(n))}</p>
          ${n.prereqs.length ? `<h3>Needs</h3><ul>${n.prereqs.map((p) => `<li>${esc(byId.get(p).title)}: ${byId.get(p).status === 'done' ? 'done' : 'not done'}</li>`).join('')}</ul>` : ''}
          ${unlocks.length ? `<h3>Unlocks</h3><ul>${unlocks.map((m) => `<li>${esc(m.title)}</li>`).join('')}</ul>` : ''}
          ${n.status === 'available' ? '<p>Ask Claude to start this session. It marks the session done when you finish.</p>' : ''}`;
        ctx.sheet(body, { title: n.title });
      };
      root.querySelectorAll('.node').forEach((b) => b.addEventListener('click', () => open(b.dataset.id)));
      root.querySelector('#next')?.addEventListener('click', () => {
        root.querySelector(`.node[data-id="${CSS.escape(next.id)}"]`)?.scrollIntoView({ block: 'center' });
        open(next.id);
      });
    };

    const load = async () => {
      root.innerHTML = '<div class="list" aria-busy="true"><div class="list-item"><div class="skeleton grow" style="height:20px"></div></div></div>';
      try {
        const res = await fetch('data/map.json');
        if (!res.ok) throw new Error('HTTP ' + res.status);
        draw(await res.json());
      } catch (e) {
        root.innerHTML = `<div class="error-box" role="alert">${ctx.icon(ctx.ICONS.error)}<h2>The map could not load</h2><p>Check your connection and try again.</p><button class="btn tonal" id="retry" type="button">Try again</button></div>`;
        root.querySelector('#retry').onclick = load;
      }
    };
    await load();
    return { destroy() { ctx.banner(''); } };
  },
};
