// Learning map: weekly goal, next session, recall due, then the sessions as a vertical path (default) or a map you can drag and zoom.
// Data: data/map.json, written by the vault's export_map.py. Fetched network-first (see sw.js), so it also works offline.
import { weekly, activity, dueDate, dueList, sydneyDay, addDays, GOAL } from './streak.js';
import { layout, chain } from './layout.js';
import { attach } from './panzoom.js';

const IC = {
  map: 'M20.5 3l-.16.03L15 5.1 9 3 3.36 4.9c-.21.07-.36.25-.36.48V20.5c0 .28.22.5.5.5l.16-.03L9 18.9l6 2.1 5.64-1.9c.21-.07.36-.25.36-.48V3.5c0-.28-.22-.5-.5-.5zM15 19l-6-2.11V5l6 2.11V19z',
  check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
  play: 'M8 5v14l11-7z',
  lock: 'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z',
  flame: 'M19.48 12.35c-1.57-4.08-7.16-4.3-5.81-10.23.1-.44-.37-.78-.75-.55C9.29 3.71 6.68 8 8.87 13.62c.18.46-.36.89-.75.59-1.81-1.37-2-3.34-1.84-4.75.06-.52-.62-.77-.91-.34C4.69 10.16 4 11.84 4 14.37c.38 5.6 5.11 7.32 6.81 7.54 2.43.31 5.06-.14 6.95-1.87 2.08-1.93 2.84-5.01 1.72-7.69z',
  hourglass: 'M6 2v6h.01L6 8.01 10 12l-4 4 .01.01H6V22h12v-5.99h-.01L18 16l-4-4 4-3.99-.01-.01H18V2H6zm10 14.5V20H8v-3.5l4-4 4 4zm-4-5l-4-4V4h8v3.5l-4 4z',
  copy: 'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z',
  plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z',
  minus: 'M5 11h14v2H5z',
  fit: 'M5 5h5V3H3v7h2zm5 14H5v-5H3v7h7zm11-5h-2v5h-5v2h7zm-2-4h2V3h-7v2h5z',
  close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  link: 'M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z',
  arrow: 'M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z',
};
// Opens Claude with the prompt filled in and the vault picked; you still press send.
// Documented at support.claude.com/en/articles/14898120. Without the app installed it opens in the browser.
const claude = (prompt) => 'https://claude.ai/code/new?repo=' + encodeURIComponent('Kryptex828/brain-vault') + '&q=' + encodeURIComponent(prompt);
const STATE_ICON = { done: IC.check, available: IC.play, locked: IC.lock };
const STATE_WORD = { done: 'Done', available: 'Ready', locked: 'Locked' };
const fmt = (ymd, long = true) => new Date(ymd + 'T00:00:00Z').toLocaleDateString('en-AU', { day: 'numeric', month: 'short', ...(long ? { year: 'numeric' } : {}), timeZone: 'UTC' });
const dow = (ymd, w) => new Date(ymd + 'T00:00:00Z').toLocaleDateString('en-AU', { weekday: w, timeZone: 'UTC' });
const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const RING = 2 * Math.PI * 40;

export default {
  id: 'map',
  title: 'Map',
  icon: IC.map,
  route: '#/map',
  schemaVersion: 1,
  migrations: {},
  settings: null,
  storesData: false, // everything comes from the vault, so Settings shows no backup section

  async init(ctx) {
    const { root, esc } = ctx;

    const draw = (data) => {
      if (!data.nodes.length) {
        root.innerHTML = `<div class="empty">${svg(IC.map)}<h2>No sessions yet</h2><p>Ask Claude to add the first session to the learning map.</p></div>`;
        return;
      }
      const byId = new Map(data.nodes.map((n) => [n.id, n]));
      const unmet = (n) => n.prereqs.map((p) => byId.get(p)).filter((p) => p.status !== 'done');
      const detail = (n) => (n.status === 'done' ? `Done ${fmt(n.completed)}`
        : n.status === 'available' ? (n.planned ? 'Ready. Notes not written yet' : 'Ready to start')
          : 'Needs ' + unmet(n).map((p) => p.title).join(' and '));
      const short = (n) => (n.status === 'done' ? `Done ${fmt(n.completed, false)}` : n.status === 'available' ? (n.planned ? 'Ready, no notes' : 'Ready') : 'Locked');
      const code = (n) => n.title.match(/^(M\d+ )?S\d+/)?.[0] || n.title.slice(0, 5); // all that fits on a card when zoomed out
      const trackOf = (n) => data.tracks.find((t) => t.id === n.track)?.title || '';
      const related = (id) => (data.links || []).filter((l) => l.a === id || l.b === id).map((l) => ({ n: byId.get(l.a === id ? l.b : l.a), why: l.why })).filter((r) => r.n);
      const done = data.nodes.filter((n) => n.status === 'done').length;
      const total = data.nodes.length;
      const act = activity(data.nodes);
      const s = weekly(act);
      const today = sydneyDay();
      const next = byId.get(data.next);
      const avail = data.nodes.filter((n) => n.status === 'available').length;
      const goalTitle = s.left ? `${s.left} to go this week` : 'Weekly goal met';
      const goalMsg = (s.run ? `${s.run} ${s.run === 1 ? 'week' : 'weeks'} in a row. ` : '') + `${done} of ${total} sessions done.`;
      const due = dueList(data.nodes);
      const recall = due.slice(0, 3);
      const startPrompt = (n) => `Start learning session ${n.id}: ${n.title} (${trackOf(n)}). When I finish, use the learning-map skill to mark it done.`;
      const donePrompt = (n) => `I already finished learning session ${n.id}: ${n.title} (${trackOf(n)}), but it was not logged. Ask me what date I finished it, then use the learning-map skill to mark it done.`;
      const recallPrompt = (list) => `Run a cold recall review of ${list.length === 1 ? 'this finished session' : 'these finished sessions, mixed together'}: ${list.map((n) => `${n.id} ${n.title}`).join('; ')}. Ask one question at a time and let me answer before you show anything. Then use the learning-map skill to log each one I recalled well.`;
      const go = (prompt, label, cls = '') => `<a class="btn ${cls}" href="${esc(claude(prompt))}" target="_blank" rel="noopener">${esc(label)}${svg(IC.arrow)}</a>`;

      const week = Array.from({ length: 7 }, (_, i) => addDays(s.start, i));
      const doneDays = new Set(act);
      const weekHtml = week.map((d) => {
        const on = doneDays.has(d);
        return `<li class="day" data-on="${on}" data-today="${d === today}" data-future="${d > today}"><span class="dot">${on ? svg(IC.check) : ''}</span><span class="dl" aria-hidden="true">${esc(dow(d, 'narrow'))}</span><span class="sr-only">${esc(dow(d, 'long'))}${d === today ? ' (today)' : ''}: ${on ? 'session done' : d > today ? 'still to come' : 'no session'}</span></li>`;
      }).join('');

      // The lane holding the next session goes first, so the screen opens on live work, not a finished track.
      const tracks = [...data.tracks].sort((a, b) => (b.id === next?.track) - (a.id === next?.track));
      const k = Math.min(2, Math.max(1, parseFloat(getComputedStyle(document.documentElement).fontSize) / 16));
      const L = layout({ ...data, tracks }, k);
      const order = tracks.flatMap((t) => data.nodes.filter((n) => n.track === t.id));
      const nodesHtml = order.map((n, i) => {
        const p = L.pos.get(n.id);
        const isNext = next && n.id === next.id;
        return `<button type="button" class="node" data-id="${esc(n.id)}" data-status="${n.status}"${isNext ? ' data-next="true"' : ''} style="left:${p.x}px;top:${p.y}px;width:${L.g.NW}px;height:${L.g.NH}px;--i:${i}" aria-label="${esc(n.title)}. ${esc(detail(n))}.${isNext ? ' Next up.' : ''}">
          <span class="n-ic">${svg(STATE_ICON[n.status])}</span>
          <span class="code" aria-hidden="true">${esc(code(n))}</span>
          <span class="n-txt"><span class="title">${esc(n.title)}</span><span class="sub">${esc(short(n))}</span></span>
          ${isNext ? '<span class="badge" aria-hidden="true">Next</span>' : ''}
        </button>`;
      }).join('');
      const lanesHtml = L.lanes.map((l) => {
        const mine = data.nodes.filter((n) => n.track === l.id);
        return `<div class="lane-band" style="left:${l.x}px;width:${l.w}px"><span class="lane-name">${esc(l.title)}<b>${mine.filter((n) => n.status === 'done').length} of ${mine.length} done</b></span></div>`;
      }).join('');
      const edgesHtml = L.edges.map((e) => `<g class="edge" data-from="${esc(e.from)}" data-to="${esc(e.to)}" data-state="${e.state}"><path d="${e.d}"/><path class="head" d="${e.head}"/></g>`).join('')
        + L.links.map((l) => `<path class="link" data-a="${esc(l.a)}" data-b="${esc(l.b)}" d="${l.d}"/>`).join('');

      const step = (n) => `<li><button type="button" class="step" data-id="${esc(n.id)}" data-status="${n.status}"${next?.id === n.id ? ' data-next="true"' : ''}>
          <span class="n-ic" data-status="${n.status}">${svg(STATE_ICON[n.status])}</span>
          <span class="n-txt"><span class="step-t">${esc(n.title)}</span><span class="sub">${esc(detail(n))}${due.includes(n) ? '. Recall due' : ''}</span></span></button></li>`;
      const pathHtml = tracks.map((t) => {
        const mine = data.nodes.filter((n) => n.track === t.id).sort((a, b) => L.pos.get(a.id).level - L.pos.get(b.id).level);
        const by = (st) => mine.filter((n) => n.status === st);
        const old = by('done');
        return `<section class="track" aria-label="${esc(t.title)}"><h3>${esc(t.title)}<span>${old.length} of ${mine.length} done</span></h3>
          ${old.length ? `<details><summary>${svg(IC.check)}<span class="grow">${old.length} finished</span><span class="more" aria-hidden="true"></span></summary><ol class="steps">${old.map(step).join('')}</ol></details>` : ''}
          <ol class="steps">${[...by('available'), ...by('locked')].map(step).join('')}</ol></section>`;
      }).join('');

      root.innerHTML = `
        <section class="hero" aria-label="Progress">
          <div class="hero-top">
            <div class="ring" role="progressbar" aria-label="Sessions this week" aria-valuemin="0" aria-valuemax="${GOAL}" aria-valuenow="${Math.min(s.count, GOAL)}" aria-valuetext="${s.count} of ${GOAL} sessions this week">
              <svg viewBox="0 0 96 96" aria-hidden="true"><circle class="track" cx="48" cy="48" r="40"/>${s.count ? `<circle class="val" cx="48" cy="48" r="40" stroke-dasharray="${(Math.min(1, s.count / GOAL) * RING).toFixed(1)} ${RING.toFixed(1)}"/>` : ''}</svg>
              <div class="ring-n" aria-hidden="true"><b>${s.count}</b><span>of ${GOAL}</span></div>
            </div>
            <div class="grow">
              <div class="streak-row">${s.run ? `<span class="flame">${svg(IC.flame)}</span>` : ''}<span class="streak-n">${esc(goalTitle)}</span></div>
              <p class="streak-msg">${esc(goalMsg)}</p>
            </div>
          </div>
          <ul class="week" aria-label="This week">${weekHtml}</ul>
        </section>
        ${next ? `<section class="next-card" aria-label="Next session">
            <div class="grow"><span class="eyebrow">Next up</span><span class="next-title">${esc(next.title)}</span><span class="next-sub">${esc(trackOf(next))}${avail > 1 ? `. ${avail - 1} more ready` : ''}</span></div>
            ${go(startPrompt(next), 'Start')}
          </section>` : '<section class="next-card done-all"><div class="grow"><span class="eyebrow">All clear</span><span class="next-title">Every session is done</span><span class="next-sub">Ask Claude to add more.</span></div></section>'}
        ${recall.length ? `<section class="next-card recall" aria-label="Recall due">
            <div class="grow"><span class="eyebrow">Recall due</span><ul>${recall.map((n) => `<li>${esc(n.title)}<span class="next-sub">${esc(trackOf(n))}</span></li>`).join('')}</ul>${due.length > recall.length ? `<span class="next-sub">${due.length - recall.length} more after these</span>` : ''}</div>
            ${go(recallPrompt(recall), 'Recall', 'tonal')}
          </section>` : ''}
        <div class="graph-head"><h2>Sessions</h2>
          <div class="tools" role="group" aria-label="Map zoom" hidden>
            <button type="button" class="icon-btn" data-zoom="out" aria-label="Zoom out">${svg(IC.minus)}</button>
            <button type="button" class="icon-btn" data-zoom="in" aria-label="Zoom in">${svg(IC.plus)}</button>
            <button type="button" class="icon-btn" data-zoom="fit" aria-label="Show the whole map">${svg(IC.fit)}</button>
          </div>
          <div class="seg" role="group" aria-label="View"><button type="button" data-view="path" aria-pressed="true">Path</button><button type="button" data-view="map" aria-pressed="false">Map</button></div></div>
        <div id="path">${pathHtml}</div>
        <div id="graph" hidden>
          <div class="viewport" role="region" tabindex="0" aria-label="Session map. Drag to move, pinch to zoom. With a keyboard: arrow keys, plus, minus, and 0 for the whole map.">
            <div class="graph" style="width:${L.width}px;height:${L.height}px">
              ${lanesHtml}
              <svg class="edges" width="${L.width}" height="${L.height}" viewBox="0 0 ${L.width} ${L.height}" aria-hidden="true">${edgesHtml}</svg>
              ${nodesHtml}
            </div>
          </div>
          <section class="info" aria-label="Connections" aria-live="polite"></section>
        </div>
        <p class="map-foot">Map updated ${esc(fmt(data.generated))}</p>`;

      const graph = root.querySelector('.graph');
      const info = root.querySelector('.info');
      const laneNames = root.querySelectorAll('.lane-name');
      let far = null; let lastS = 0;
      const pz = attach(root.querySelector('.viewport'), graph, { w: L.width, h: L.height }, {
        foot: () => info.offsetHeight + 8,
        head: () => Math.max(...[...laneNames].map((el) => el.offsetHeight)),
        onChange: (v) => {
          if (v.s !== lastS) { lastS = v.s; graph.style.setProperty('--inv', 1 / v.s); }
          const isFar = v.s * k < 0.7; // card text would be under 9 px: show the session number instead
          if (isFar !== far) { far = isFar; graph.toggleAttribute('data-far', far); }
          const down = Math.min(Math.max(0, -v.y / v.s), L.height - L.g.LANE_TOP); // course names stay in view as you move down
          laneNames.forEach((el) => { el.style.transform = `translateY(${down}px)`; });
        },
      });
      const boxOf = (id) => { const p = L.pos.get(id); return { x: p.x, y: p.y, w: L.g.NW, h: L.g.NH }; };
      const hop = (n, why = '') => `<li><button type="button" class="hop" data-hop="${esc(n.id)}"><span class="n-ic" data-status="${n.status}">${svg(STATE_ICON[n.status])}</span><span class="grow">${esc(n.title)}<span class="sr-only">. ${STATE_WORD[n.status]}. Show on the map</span>${why ? `<span class="next-sub">${esc(trackOf(n))}. ${esc(why)}</span>` : ''}</span></button></li>`;
      let selected = null;
      const select = (id) => {
        selected = id;
        const n = byId.get(id);
        const c = n && chain(data.nodes, id);
        const on = n && new Set([id, ...c.before, ...c.after]);
        const rel = n ? related(id) : [];
        graph.toggleAttribute('data-picked', !!n);
        root.querySelectorAll('.link').forEach((l) => l.toggleAttribute('data-on', !!n && (l.dataset.a === id || l.dataset.b === id)));
        root.querySelectorAll('.node').forEach((b) => {
          b.toggleAttribute('data-on', !!on?.has(b.dataset.id));
          b.toggleAttribute('data-related', rel.some((r) => r.n.id === b.dataset.id));
          if (b.dataset.id === id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
        });
        root.querySelectorAll('.edge').forEach((e) => {
          const { from, to } = e.dataset;
          const inChain = n && ((c.before.has(from) && (to === id || c.before.has(to))) || (c.after.has(to) && (from === id || c.after.has(from))));
          e.toggleAttribute('data-on', !!inChain);
          e.toggleAttribute('data-direct', !!n && (from === id || to === id));
        });
        if (!n) {
          info.innerHTML = `<div class="info-top"><p class="grow">Tap a session to see how it connects.</p>${next ? '<button type="button" class="btn tonal" id="find">Find next</button>' : ''}</div>`;
          info.querySelector('#find')?.addEventListener('click', () => { select(next.id); pz.centre(boxOf(next.id), 1); });
          return;
        }
        const needs = n.prereqs.map((p) => byId.get(p));
        const opens = data.nodes.filter((m) => m.prereqs.includes(id));
        const col = (title, list, none) => `<div><h3>${title}</h3>${list.length ? `<ul>${list.map(hop).join('')}</ul>` : `<p class="none">${none}</p>`}</div>`;
        info.innerHTML = `<div class="info-top"><div class="grow"><p class="info-t">${esc(n.title)}</p><p class="next-sub">${esc(trackOf(n))}. ${STATE_WORD[n.status]}. ${c.before.size} before it, ${c.after.size} after.</p></div>
            <button type="button" class="btn tonal" id="details">Details</button><button type="button" class="icon-btn" id="clear" aria-label="Clear selection">${svg(IC.close)}</button></div>
          <div class="links">${col('Needs', needs, 'Nothing. It starts here.')}${col('Opens up', opens, 'Nothing yet.')}</div>
          ${rel.length ? `<div class="links"><div><h3>Related in other courses</h3><ul>${rel.map((r) => hop(r.n, r.why)).join('')}</ul></div></div>` : ''}`;
        info.querySelector('#details').addEventListener('click', () => open(id));
        info.querySelector('#clear').addEventListener('click', () => { select(null); root.querySelector('.viewport').focus({ preventScroll: true }); });
        info.querySelectorAll('[data-hop]').forEach((b) => b.addEventListener('click', () => {
          select(b.dataset.hop); info.querySelector('#details').focus({ preventScroll: true }); // the tapped button is gone
        }));
        if (far && rel.length) pz.showAll([id, ...rel.map((r) => r.n.id)].map(boxOf)); // from the overview, show both ends of every link
        else pz.reveal(boxOf(id), [...needs, ...opens].map((m) => boxOf(m.id)));
      };
      select(null);
      root.querySelectorAll('[data-zoom]').forEach((b) => b.addEventListener('click', () => (b.dataset.zoom === 'fit' ? pz.fit() : pz.zoom(b.dataset.zoom === 'in' ? 1.5 : 1 / 1.5))));
      root.querySelector('#graph').addEventListener('keydown', (e) => { if (e.key === 'Escape' && selected) select(null); });
      root.querySelectorAll('.node').forEach((b) => {
        b.addEventListener('click', () => (b.dataset.id === selected ? open(selected) : select(b.dataset.id))); // second tap opens the details
        b.addEventListener('focus', () => { if (b.matches(':focus-visible')) pz.reveal(boxOf(b.dataset.id)); });
      });
      root.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
        root.querySelectorAll('[data-view]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        root.querySelector('#path').hidden = b.dataset.view !== 'path';
        root.querySelector('#graph').hidden = root.querySelector('.tools').hidden = b.dataset.view !== 'map';
        scrollTo(0, 0);
      }));

      const open = (id) => {
        const n = byId.get(id);
        const unlocks = data.nodes.filter((m) => m.prereqs.includes(n.id));
        const prompt = n.status === 'done' ? recallPrompt([n]) : startPrompt(n);
        const body = document.createElement('div'); body.className = 'node-sheet';
        body.innerHTML = `
          <div class="chips-row"><span class="state-chip" data-status="${n.status}">${svg(STATE_ICON[n.status])}${STATE_WORD[n.status]}</span><span class="track-chip">${esc(trackOf(n))}</span></div>
          ${n.status === 'available' && !n.planned ? '' : `<p class="lead">${esc(detail(n))}${n.status === 'done' ? `. Recall ${dueDate(n) <= today ? 'due now' : 'due ' + fmt(dueDate(n))}` : ''}</p>`}
          ${n.prereqs.length ? `<h3>Needs</h3><ul class="rel">${n.prereqs.map((p) => { const q = byId.get(p); return `<li data-ok="${q.status === 'done'}">${svg(q.status === 'done' ? IC.check : IC.hourglass)}<span class="grow">${esc(q.title)}</span><span class="rel-s">${q.status === 'done' ? 'Done' : 'Not done'}</span></li>`; }).join('')}</ul>` : ''}
          ${unlocks.length ? `<h3>Opens up</h3><ul class="rel">${unlocks.map((m) => `<li>${svg(IC.arrow)}<span class="grow">${esc(m.title)}</span><span class="rel-s">${STATE_WORD[m.status]}</span></li>`).join('')}</ul>` : ''}
          ${related(id).length ? `<h3>Related in other courses</h3><ul class="rel">${related(id).map((r) => `<li>${svg(IC.link)}<span class="grow">${esc(r.n.title)}<span class="next-sub">${esc(trackOf(r.n))}. ${esc(r.why)}</span></span><span class="rel-s">${STATE_WORD[r.n.status]}</span></li>`).join('')}</ul>` : ''}
          ${n.status !== 'locked' ? `<h3>${n.status === 'done' ? 'Recall it' : 'Start it'}</h3><p class="muted">Opens Claude with this filled in. Check it, then send.</p>
            <code class="prompt">${esc(prompt)}</code>
            ${go(prompt, n.status === 'done' ? 'Recall in Claude' : 'Start in Claude')}
            <button type="button" class="btn tonal" id="copy">${svg(IC.copy)}<span>Copy prompt</span></button><p class="sr-only" role="status" id="copy-status"></p>${n.status === 'available' ? go(donePrompt(n), 'Already did it? Mark done', 'text') : ''}` : ''}
          <div class="actions"><button type="button" class="btn text" id="close">Close</button></div>`;
        const dlg = ctx.sheet(body, { title: n.title });
        body.querySelector('#close').addEventListener('click', () => dlg.close());
        body.querySelector('#copy')?.addEventListener('click', async (e) => {
          const label = e.currentTarget.querySelector('span'); const status = body.querySelector('#copy-status');
          try { await navigator.clipboard.writeText(prompt); label.textContent = 'Copied'; status.textContent = 'Prompt copied'; ctx.haptic(15); }
          catch { label.textContent = 'Select the text above'; status.textContent = 'Could not copy. Select the prompt text and copy it.'; }
        });
      };
      root.querySelectorAll('.step').forEach((b) => b.addEventListener('click', () => open(b.dataset.id)));
    };

    const load = async () => {
      root.innerHTML = `<div aria-busy="true" aria-label="Loading the map">
        <div class="hero"><div class="skeleton" style="height:96px"></div></div>
        <div class="skeleton" style="height:76px;margin-top:12px;border-radius:20px"></div>
        <div class="skeleton" style="height:260px;margin-top:24px;border-radius:20px"></div></div>`;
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
  },
};
