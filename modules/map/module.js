// Learning map: progress hero, week strip, and a pannable graph of sessions with done / ready / locked state.
// Data: data/map.json, written by the vault's export_map.py. Fetched network-first (see sw.js), so it also works offline.
import { streak, sydneyDay, addDays } from './streak.js';
import { layout } from './layout.js';

const IC = {
  map: 'M20.5 3l-.16.03L15 5.1 9 3 3.36 4.9c-.21.07-.36.25-.36.48V20.5c0 .28.22.5.5.5l.16-.03L9 18.9l6 2.1 5.64-1.9c.21-.07.36-.25.36-.48V3.5c0-.28-.22-.5-.5-.5zM15 19l-6-2.11V5l6 2.11V19z',
  check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
  play: 'M8 5v14l11-7z',
  lock: 'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z',
  flame: 'M19.48 12.35c-1.57-4.08-7.16-4.3-5.81-10.23.1-.44-.37-.78-.75-.55C9.29 3.71 6.68 8 8.87 13.62c.18.46-.36.89-.75.59-1.81-1.37-2-3.34-1.84-4.75.06-.52-.62-.77-.91-.34C4.69 10.16 4 11.84 4 14.37c.38 5.6 5.11 7.32 6.81 7.54 2.43.31 5.06-.14 6.95-1.87 2.08-1.93 2.84-5.01 1.72-7.69z',
  hourglass: 'M6 2v6h.01L6 8.01 10 12l-4 4 .01.01H6V22h12v-5.99h-.01L18 16l-4-4 4-3.99-.01-.01H18V2H6zm10 14.5V20H8v-3.5l4-4 4 4zm-4-5l-4-4V4h8v3.5l-4 4z',
  copy: 'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z',
  arrow: 'M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z',
};
const STATE_ICON = { done: IC.check, available: IC.play, locked: IC.lock };
const STATE_WORD = { done: 'Done', available: 'Ready', locked: 'Locked' };
const fmt = (ymd, long = true) => new Date(ymd + 'T00:00:00Z').toLocaleDateString('en-AU', { day: 'numeric', month: 'short', ...(long ? { year: 'numeric' } : {}), timeZone: 'UTC' });
const dow = (ymd, w) => new Date(ymd + 'T00:00:00Z').toLocaleDateString('en-AU', { weekday: w, timeZone: 'UTC' });
const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const RING = 2 * Math.PI * 40;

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
      const trackOf = (n) => data.tracks.find((t) => t.id === n.track)?.title || '';
      const done = data.nodes.filter((n) => n.status === 'done').length;
      const total = data.nodes.length;
      const dates = data.nodes.map((n) => n.completed).filter(Boolean);
      const s = streak(dates);
      const next = byId.get(data.next);
      const avail = data.nodes.filter((n) => n.status === 'available').length;
      const streakMsg = s.doneToday ? 'Session done today.'
        : s.atRisk ? (s.restUsed ? 'Rest day used. Finish a session today to keep it.' : 'Finish a session today to keep it.')
          : s.count > 0 ? 'No session yet today. Your rest day covers a skip.'
            : 'No streak yet. Finish a session to start one.';
      ctx.banner(s.atRisk ? `${s.count}-day streak at risk. ${streakMsg}` : '');

      const today = sydneyDay();
      const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
      const doneDays = new Set(dates);
      const weekHtml = week.map((d) => {
        const on = doneDays.has(d);
        return `<li class="day" data-on="${on}" data-today="${d === today}"><span class="dot">${on ? svg(IC.check) : ''}</span><span class="dl" aria-hidden="true">${esc(dow(d, 'narrow'))}</span><span class="sr-only">${esc(dow(d, 'long'))}${d === today ? ' (today)' : ''}: ${on ? 'session done' : 'no session'}</span></li>`;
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
          <span class="n-txt"><span class="title">${esc(n.title)}</span><span class="sub">${esc(short(n))}</span></span>
          ${isNext ? '<span class="badge" aria-hidden="true">Next</span>' : ''}
        </button>`;
      }).join('');
      const lanesHtml = L.lanes.map((l) => {
        const mine = data.nodes.filter((n) => n.track === l.id);
        return `<div class="lane-band" style="top:${l.y}px;height:${l.h}px"><span class="lane-name">${esc(l.title)}<b>${mine.filter((n) => n.status === 'done').length} of ${mine.length} done</b></span></div>`;
      }).join('');
      const edgesHtml = L.edges.map((e) => `<g class="edge" data-state="${e.state}"><path d="${e.d}"/><path class="head" d="${e.head}"/></g>`).join('');

      root.innerHTML = `
        <section class="hero" aria-label="Progress">
          <div class="hero-top">
            <div class="ring" role="progressbar" aria-label="Sessions done" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}" aria-valuetext="${done} of ${total} sessions done">
              <svg viewBox="0 0 96 96" aria-hidden="true"><circle class="track" cx="48" cy="48" r="40"/><circle class="val" cx="48" cy="48" r="40" stroke-dasharray="${((done / total) * RING).toFixed(1)} ${RING.toFixed(1)}"/></svg>
              <div class="ring-n" aria-hidden="true"><b>${done}</b><span>of ${total}</span></div>
            </div>
            <div class="grow">
              <div class="streak-row"><span class="flame" data-live="${s.count > 0}">${svg(IC.flame)}</span><span class="streak-n">${s.count}-day streak</span></div>
              <p class="streak-msg">${esc(streakMsg)}</p>
            </div>
          </div>
          <ul class="week" aria-label="Last 7 days">${weekHtml}</ul>
        </section>
        ${next ? `<section class="next-card" aria-label="Next session">
            <div class="grow"><span class="eyebrow">Next up</span><span class="next-title">${esc(next.title)}</span><span class="next-sub">${esc(trackOf(next))}${avail > 1 ? `. ${avail - 1} more ready` : ''}</span></div>
            <button type="button" class="btn" id="next">Open${svg(IC.arrow)}</button>
          </section>` : '<section class="next-card done-all"><div class="grow"><span class="eyebrow">All clear</span><span class="next-title">Every session is done</span><span class="next-sub">Ask Claude to add more.</span></div></section>'}
        <div class="graph-head"><h2>Session map</h2><span class="hint">Scroll sideways</span></div>
        <div class="graph-scroll" role="region" tabindex="0" aria-label="Session map. Scroll sideways to see all sessions.">
          <div class="graph" style="width:${L.width}px;height:${L.height}px">
            ${lanesHtml}
            <svg class="edges" width="${L.width}" height="${L.height}" viewBox="0 0 ${L.width} ${L.height}" aria-hidden="true">${edgesHtml}</svg>
            ${nodesHtml}
          </div>
        </div>
        <ul class="legend" aria-label="Legend">
          <li><span class="n-ic" data-status="done">${svg(IC.check)}</span>Done</li>
          <li><span class="n-ic" data-status="available">${svg(IC.play)}</span>Ready to start</li>
          <li><span class="n-ic" data-status="locked">${svg(IC.lock)}</span>Locked until its prerequisites are done</li>
        </ul>
        <p class="map-foot">Map updated ${esc(fmt(data.generated))}</p>`;

      const scroller = root.querySelector('.graph-scroll');
      const centre = (id, smooth) => {
        const p = L.pos.get(id); if (!p) return;
        scroller.scrollTo({ left: Math.max(0, p.x + L.g.NW / 2 - scroller.clientWidth / 2), behavior: smooth && !calm() ? 'smooth' : 'auto' });
      };
      if (next) centre(next.id, false);
      else scroller.scrollLeft = scroller.scrollWidth;

      const open = (id) => {
        const n = byId.get(id);
        const unlocks = data.nodes.filter((m) => m.prereqs.includes(n.id));
        const prompt = `Start learning session: ${n.title} (${trackOf(n)}).`;
        const body = document.createElement('div'); body.className = 'node-sheet';
        body.innerHTML = `
          <div class="chips-row"><span class="state-chip" data-status="${n.status}">${svg(STATE_ICON[n.status])}${STATE_WORD[n.status]}</span><span class="track-chip">${esc(trackOf(n))}</span></div>
          ${n.status === 'available' && !n.planned ? '' : `<p class="lead">${esc(detail(n))}</p>`}
          ${n.prereqs.length ? `<h3>Needs</h3><ul class="rel">${n.prereqs.map((p) => { const q = byId.get(p); return `<li data-ok="${q.status === 'done'}">${svg(q.status === 'done' ? IC.check : IC.hourglass)}<span class="grow">${esc(q.title)}</span><span class="rel-s">${q.status === 'done' ? 'Done' : 'Not done'}</span></li>`; }).join('')}</ul>` : ''}
          ${unlocks.length ? `<h3>Opens up</h3><ul class="rel">${unlocks.map((m) => `<li>${svg(IC.arrow)}<span class="grow">${esc(m.title)}</span><span class="rel-s">${STATE_WORD[m.status]}</span></li>`).join('')}</ul>` : ''}
          ${n.status === 'available' ? `<h3>Start it</h3><p class="muted">Paste this into Claude. It marks the session done when you finish.</p>
            <code class="prompt">${esc(prompt)}</code>
            <button type="button" class="btn" id="copy">${svg(IC.copy)}<span>Copy prompt</span></button><p class="sr-only" role="status" id="copy-status"></p>` : ''}
          <div class="actions"><button type="button" class="btn text" id="close">Close</button></div>`;
        const dlg = ctx.sheet(body, { title: n.title });
        body.querySelector('#close').addEventListener('click', () => dlg.close());
        body.querySelector('#copy')?.addEventListener('click', async (e) => {
          const label = e.currentTarget.querySelector('span'); const status = body.querySelector('#copy-status');
          try { await navigator.clipboard.writeText(prompt); label.textContent = 'Copied'; status.textContent = 'Prompt copied'; ctx.haptic(15); }
          catch { label.textContent = 'Select the text above'; status.textContent = 'Could not copy. Select the prompt text and copy it.'; }
        });
      };
      root.querySelectorAll('.node').forEach((b) => b.addEventListener('click', () => open(b.dataset.id)));
      root.querySelector('#next')?.addEventListener('click', () => { centre(next.id, true); open(next.id); });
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
    return { destroy() { ctx.banner(''); } };
  },
};
