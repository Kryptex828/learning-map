// Shared by the Home and Map screens: loading map.json, wording, Claude links and the session sheet.
// Data: data/map.json, written by the vault's export_map.py. Fetched network-first (see sw.js), so it also works offline.
import { dueDate, dueList, sydneyDay } from './streak.js';
import { art } from './art.js';

export const IC = {
  home: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z',
  map: 'M20.5 3l-.16.03L15 5.1 9 3 3.36 4.9c-.21.07-.36.25-.36.48V20.5c0 .28.22.5.5.5l.16-.03L9 18.9l6 2.1 5.64-1.9c.21-.07.36-.25.36-.48V3.5c0-.28-.22-.5-.5-.5zM15 19l-6-2.11V5l6 2.11V19z',
  cards: 'M4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm16-4H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H8V4h12v12z',
  check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
  play: 'M8 5v14l11-7z',
  lock: 'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z',
  copy: 'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z',
  plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z',
  minus: 'M5 11h14v2H5z',
  fit: 'M5 5h5V3H3v7h2zm5 14H5v-5H3v7h7zm11-5h-2v5h-5v2h7zm-2-4h2V3h-7v2h5z',
  close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  arrow: 'M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z',
  next: 'M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z',
  down: 'M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6z',
};
export const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
export const STATE_ICON = { done: IC.check, available: IC.play, locked: IC.lock };
export const STATE_WORD = { done: 'Done', available: 'Ready', locked: 'Locked' };
export const fmt = (ymd, long = true) => new Date(ymd + 'T00:00:00Z').toLocaleDateString('en-AU', { day: 'numeric', month: 'short', ...(long ? { year: 'numeric' } : {}), timeZone: 'UTC' });
export const stop = (status) => `<span class="n-ic" data-status="${status}">${svg(STATE_ICON[status])}</span>`;
const LINES = 6; // --c-line-0 to 5 and --c-deep-0 to 5 in tokens.css, and GROUND in art.js. shortcut: a 7th course reuses the first colour, add one to each then.
// "S6 myTax walkthrough" is how the vault names a session. People see "myTax walkthrough", "Session 6"; Claude still gets the full title.
const split = (title) => { const m = title.match(/^(?:M(\d+) )?S(\d+) (.+)$/); return m ? { name: m[3], label: m[1] ? `Module ${m[1]}, session ${m[2]}` : `Session ${m[2]}`, code: m[1] ? `${m[1]}.${m[2]}` : m[2] } : { name: title, label: 'Session', code: title.slice(0, 4) }; };

// Opens Claude with the prompt filled in and the vault picked; you still press send.
// Documented at support.claude.com/en/articles/14898120. Without the app installed it opens in the browser.
const claude = (prompt) => 'https://claude.ai/code/new?repo=' + encodeURIComponent('Kryptex828/brain-vault') + '&q=' + encodeURIComponent(prompt);

// Everything both screens work out from map.json.
export function model(data, ctx) {
  const { esc } = ctx;
  const byId = new Map(data.nodes.map((n) => [n.id, n]));
  const next = byId.get(data.next);
  const due = dueList(data.nodes);
  const name = (n) => split(n.title).name;
  const label = (n) => split(n.title).label;
  const code = (n) => split(n.title).code;
  const colour = (trackId) => Math.max(0, data.tracks.findIndex((t) => t.id === trackId)) % LINES;
  const inTrack = (trackId) => data.nodes.filter((n) => n.track === trackId);
  const cover = (n) => { const all = inTrack(n.track); return art(n.track, colour(n.track), all.indexOf(n), all.length); };
  const unmet = (n) => n.prereqs.map((p) => byId.get(p)).filter((p) => p.status !== 'done');
  const opens = (n) => data.nodes.filter((m) => m.prereqs.includes(n.id));
  const detail = (n) => (n.status === 'done' ? `Done ${fmt(n.completed)}`
    : n.status === 'available' ? (n.planned ? 'Ready. Notes not written yet' : 'Ready to start')
      : 'Needs ' + unmet(n).map((p) => name(p)).join(' and '));
  const trackOf = (n) => data.tracks.find((t) => t.id === n.track)?.title || '';
  const line = (trackId) => `--line:var(--c-line-${colour(trackId)});--deep:var(--c-deep-${colour(trackId)})`;
  const related = (id) => (data.links || []).filter((l) => l.a === id || l.b === id).map((l) => ({ n: byId.get(l.a === id ? l.b : l.a), why: l.why })).filter((r) => r.n);
  const startPrompt = (n) => `Start learning session ${n.id}: ${n.title} (${trackOf(n)}). When I finish, use the learning-map skill to mark it done.`;
  const donePrompt = (n) => `I already finished learning session ${n.id}: ${n.title} (${trackOf(n)}), but it was not logged. Ask me what date I finished it, then use the learning-map skill to mark it done.`;
  const recallPrompt = (list) => `Run a cold recall review of ${list.length === 1 ? 'this finished session' : 'these finished sessions, mixed together'}: ${list.map((n) => `${n.id} ${n.title}`).join('; ')}. Ask one question at a time and let me answer before you show anything. Then use the learning-map skill to log each one I recalled well.`;
  const go = (prompt, text, cls = '') => `<a class="btn ${cls}" href="${esc(claude(prompt))}" target="_blank" rel="noopener">${esc(text)}</a>`;
  const pill = (prompt, text, n) => `<a class="pill" href="${esc(claude(prompt))}" target="_blank" rel="noopener" aria-label="${esc(`${text} ${name(n)} in Claude`)}"><span>${esc(text)}</span></a>`; // 48 px to tap, 34 px to look at

  const open = (id) => {
    const n = byId.get(id);
    const isDone = n.status === 'done';
    const prompt = isDone ? recallPrompt([n]) : startPrompt(n);
    const row = (m, sub = '') => `<li><span class="thumb"${m.status === 'locked' ? ' data-locked' : ''}>${cover(m)}</span><span class="grow">${esc(name(m))}<span class="sub">${esc(sub || label(m))}</span></span><span class="rel-s">${STATE_WORD[m.status]}</span></li>`;
    const list = (title, rows) => (rows.length ? `<h3>${title}</h3><ul class="rel">${rows.join('')}</ul>` : '');
    const body = document.createElement('div'); body.className = 'node-sheet';
    body.innerHTML = `
      <p class="sub">${esc(trackOf(n))}, ${esc(label(n).toLowerCase())}<br>${esc(detail(n))}${isDone ? `. Recall ${dueDate(n) <= sydneyDay() ? 'due now' : 'due ' + fmt(dueDate(n))}` : ''}</p>
      ${n.status !== 'locked' ? go(prompt, isDone ? 'Recall in Claude' : 'Start in Claude') : ''}
      ${n.status === 'available' ? go(donePrompt(n), 'Already did it? Mark done', 'text') : ''}
      ${list('Needs', n.prereqs.map((p) => row(byId.get(p))))}
      ${list('Opens up', opens(n).map((m) => row(m)))}
      ${list('Related in other courses', related(id).map((r) => row(r.n, `${trackOf(r.n)}. ${r.why}`)))}
      ${n.status !== 'locked' ? `<details class="sent"><summary><span class="grow">See what Claude gets</span>${svg(IC.down)}</summary>
        <code class="prompt">${esc(prompt)}</code>
        <button type="button" class="btn tonal" id="copy">${svg(IC.copy)}<span>Copy prompt</span></button><p class="sr-only" role="status" id="copy-status"></p></details>` : ''}
      <div class="actions"><button type="button" class="btn text" id="close">Close</button></div>`;
    const dlg = ctx.sheet(body, { title: name(n) });
    const top = document.createElement('div'); top.className = 'cover'; top.innerHTML = cover(n); dlg.prepend(top);
    body.querySelector('#close').addEventListener('click', () => dlg.close());
    body.querySelector('#copy')?.addEventListener('click', async (e) => {
      const label = e.currentTarget.querySelector('span'); const status = body.querySelector('#copy-status');
      try { await navigator.clipboard.writeText(prompt); label.textContent = 'Copied'; status.textContent = 'Prompt copied'; ctx.haptic(15); }
      catch { label.textContent = 'Select the text above'; status.textContent = 'Could not copy. Select the prompt text and copy it.'; }
    });
  };
  return { byId, next, due, opens, detail, trackOf, line, related, startPrompt, recallPrompt, go, pill, open, name, label, code, cover, inTrack };
}

// Draws the last copy at once when switching tabs, then again only if a newer map.json arrives.
let cached = '';
export async function load(ctx, route, draw) {
  const { root } = ctx;
  const live = () => (location.hash || '#/home') === route; // all screens share one root: never draw over the other
  const show = (text) => {
    const data = JSON.parse(text);
    if (data.nodes.length) draw(data);
    else root.innerHTML = `<div class="empty">${svg(IC.map)}<h2>No sessions yet</h2><p>Ask Claude to add the first session to the learning map.</p></div>`;
  };
  const shown = cached; // what this screen has drawn: the other tab's load may fill `cached` meanwhile
  if (shown) show(shown);
  else root.innerHTML = '<div class="loading" aria-busy="true" aria-label="Loading your sessions"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>';
  try {
    const res = await fetch('data/map.json');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = await res.text();
    if (text !== shown && live()) show(text);
    cached = text;
  } catch {
    if (shown || !live()) return; // the last copy is already on screen
    root.innerHTML = `<div class="error-box" role="alert">${ctx.icon(ctx.ICONS.error)}<h2>Your sessions could not load</h2><p>Check your connection and try again.</p><button class="btn tonal" id="retry" type="button">Try again</button></div>`;
    root.querySelector('#retry').onclick = () => load(ctx, route, draw);
  }
}
