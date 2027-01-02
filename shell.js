// App shell: loads modules from registry.json, builds navigation, routes by hash, hosts overlays, settings, backup, updates.
import { open, forModule, meta, persist, usage } from './core/store.js';
import * as backup from './core/backup.js';

export const APP = { name: 'app', version: '1.10.1', user: 'me' };
const $ = (s) => document.querySelector(s);
export const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
export const ICONS = {
  add: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z',
  back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20z',
  tune: 'M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z',
  doc: 'M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z',
  error: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z',
  trash: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export { esc };

let mods = [];
let handle = null;
let prefs = { theme: 'auto', haptics: true };

/* ---------- small helpers ---------- */
export function haptic(ms = 10) { if (prefs.haptics) try { navigator.vibrate?.(ms); } catch { /* unsupported */ } }

export function toast(message, { action, onAction, duration = 5000 } = {}) {
  const host = $('#snackbar-host'); host.replaceChildren(); // one at a time, newer replaces older
  const el = document.createElement('div'); el.className = 'snackbar';
  el.innerHTML = `<span class="grow">${esc(message)}</span>${action ? `<button class="btn text" type="button">${esc(action)}</button>` : ''}`;
  el.querySelector('button')?.addEventListener('click', () => { onAction?.(); el.remove(); });
  host.append(el);
  if (duration) setTimeout(() => el.remove(), action ? Math.max(duration, 6000) : duration);
  return el;
}

export function banner(text, { action, onAction } = {}) {
  const host = $('#banner-host'); host.replaceChildren();
  if (!text) return;
  const el = document.createElement('div'); el.className = 'banner'; el.setAttribute('role', 'status');
  el.innerHTML = `<span class="grow">${esc(text)}</span>${action ? `<button class="btn text" type="button">${esc(action)}</button>` : ''}`;
  el.querySelector('button')?.addEventListener('click', () => onAction?.());
  host.append(el);
}

// Overlays are <dialog>s: focus trap, Esc and focus return are native. Each pushes a history entry so Back closes it.
function openOverlay(dlg) {
  document.body.append(dlg); dlg.showModal();
  history.pushState({ ov: true }, '');
  const onPop = () => { dlg._fromPop = true; if (dlg.open) dlg.close(); };
  addEventListener('popstate', onPop, { once: true });
  dlg.addEventListener('close', () => {
    removeEventListener('popstate', onPop);
    if (!dlg._fromPop && history.state?.ov) history.back();
    dlg.remove();
  });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // tap scrim
}

export function sheet(node, { title = '' } = {}) {
  const dlg = document.createElement('dialog'); dlg.className = 'sheet';
  dlg.setAttribute('aria-labelledby', 'sheet-title');
  dlg.innerHTML = `<div class="handle" aria-hidden="true"></div><div class="body"><h2 id="sheet-title">${esc(title)}</h2><div class="content"></div></div>`;
  dlg.querySelector('.content').append(node);
  openOverlay(dlg);
  return dlg;
}

export function confirmDialog({ title, body = '', confirm = 'Confirm', cancel = 'Cancel', danger = false }) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog'); dlg.setAttribute('aria-labelledby', 'dlg-title');
    dlg.innerHTML = `<div class="body"><h2 id="dlg-title">${esc(title)}</h2><p class="muted">${esc(body)}</p>
      <div class="actions"><button class="btn text" value="no">${esc(cancel)}</button><button class="btn ${danger ? 'danger' : ''}" value="yes">${esc(confirm)}</button></div></div>`;
    let answer = false;
    dlg.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { answer = b.value === 'yes'; dlg.close(); }));
    dlg.addEventListener('close', () => resolve(answer));
    openOverlay(dlg);
  });
}

/* ---------- settings (built from module schemas) ---------- */
const getSettings = async (m) => ({ ...Object.fromEntries(Object.entries(m.settings || {}).map(([k, s]) => [k, s.default])), ...(await meta.get('settings:' + m.id, {})) });

function applyTheme() {
  const r = document.documentElement;
  if (prefs.theme === 'auto') r.removeAttribute('data-theme'); else r.dataset.theme = prefs.theme;
}

async function renderSettings(root, ctx) {
  ctx.setTitle('Settings');
  const last = await meta.get('lastBackup', 0);
  const u = await usage();
  const days = last ? Math.floor((Date.now() - last) / 864e5) : null;
  const hasData = mods.some((m) => m.storesData !== false);
  root.innerHTML = `
    <h2 class="section-title">Appearance</h2>
    <div class="list"><div class="list-item"><div class="grow"><div class="title" id="theme-l">Theme</div></div>
      <div class="seg" role="group" aria-labelledby="theme-l" style="min-width:200px">
        ${['auto', 'light', 'dark'].map((t) => `<button type="button" data-theme-set="${t}" aria-pressed="${prefs.theme === t}">${t === 'auto' ? 'System' : t[0].toUpperCase() + t.slice(1)}</button>`).join('')}
      </div></div>
      <label class="list-item switch"><span class="grow"><span class="title">Haptic feedback</span></span><input type="checkbox" id="haptics" ${prefs.haptics ? 'checked' : ''}></label></div>
    <div id="mod-settings"></div>
    ${hasData ? `<h2 class="section-title">Data and backup</h2>
    <div class="list">
      <div class="list-item"><div class="grow"><div class="title">Last backup</div><div class="sub" id="last-backup">${last ? new Date(last).toLocaleDateString('en-AU') + (days > 14 ? ' (over 2 weeks ago)' : '') : 'Never. Export a backup now.'}</div></div></div>
      <button class="list-item tap" id="export" style="border:0;background:none;text-align:left;width:100%"><div class="grow"><div class="title">Export backup</div><div class="sub">Saves all data as one file</div></div></button>
      <button class="list-item tap" id="import" style="border:0;background:none;text-align:left;width:100%"><div class="grow"><div class="title">Import backup</div><div class="sub">Merges a backup file into this app</div></div></button>
      <div class="list-item"><div class="grow"><div class="title">Storage</div><div class="sub" id="persist-state">${u ? Math.round(u.used / 1024) + ' KB used' : 'Unknown'}</div></div></div>
    </div>` : ''}
    <h2 class="section-title">About</h2>
    <div class="list"><div class="list-item"><div class="grow"><div class="title">${esc(APP.name)}</div><div class="sub">Version ${esc(APP.version)}</div></div></div></div>
    <input type="file" id="file" accept="application/json" hidden>`;

  root.querySelectorAll('[data-theme-set]').forEach((b) => b.addEventListener('click', async () => {
    prefs.theme = b.dataset.themeSet; await meta.set('prefs', prefs); applyTheme();
    root.querySelectorAll('[data-theme-set]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  }));
  $('#haptics').addEventListener('change', async (e) => { prefs.haptics = e.target.checked; await meta.set('prefs', prefs); haptic(15); });

  const holder = $('#mod-settings');
  for (const m of mods.filter((x) => x.settings)) {
    const cur = await getSettings(m);
    const box = document.createElement('div');
    box.innerHTML = `<h2 class="section-title">${esc(m.title)}</h2><div class="list"></div>`;
    for (const [key, s] of Object.entries(m.settings)) {
      const row = document.createElement('label'); row.className = 'list-item' + (s.type === 'bool' ? ' switch' : '');
      if (s.type === 'bool') row.innerHTML = `<span class="grow"><span class="title">${esc(s.label)}</span></span><input type="checkbox" ${cur[key] ? 'checked' : ''}>`;
      else row.innerHTML = `<span class="grow"><span class="title">${esc(s.label)}</span></span><select style="min-height:48px">${s.options.map((o) => `<option ${o === cur[key] ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
      row.querySelector('input,select').addEventListener('change', async (e) => { cur[key] = s.type === 'bool' ? e.target.checked : e.target.value; await meta.set('settings:' + m.id, cur); });
      box.querySelector('.list').append(row);
    }
    holder.append(box);
  }

  if (!hasData) return;
  $('#export').addEventListener('click', async () => {
    const r = await backup.exportFile(mods, APP.name, APP.user);
    if (r !== 'cancelled') { toast(r === 'shared' ? 'Backup shared' : 'Backup downloaded'); $('#last-backup').textContent = new Date().toLocaleDateString('en-AU'); }
  });
  $('#import').addEventListener('click', () => $('#file').click());
  $('#file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      const rep = await backup.plan(data, mods);
      const n = Object.values(rep).reduce((a, r) => ({ added: a.added + r.added, updated: a.updated + r.updated }), { added: 0, updated: 0 });
      const ok = await confirmDialog({ title: 'Import this backup?', body: `${n.added} new and ${n.updated} newer records will be merged. Nothing is deleted.`, confirm: 'Import' });
      if (ok) { await backup.apply(data, mods); toast('Backup imported'); }
    } catch (err) { toast('Could not import: ' + err.message, { duration: 0, action: 'Dismiss' }); }
    e.target.value = '';
  });
  if (u) { // ask for persistent storage from a user gesture context (opening settings counts as engagement; retried on export)
    const p = await persist(); $('#persist-state').textContent += p ? ', protected from clean-up' : ', may be cleaned up by the browser (export a backup)';
  }
}

/* ---------- router ---------- */
function renderNav(current) {
  const items = [...mods.map((m) => ({ route: m.route, title: m.title, icon: m.icon })), { route: '#/settings', title: 'Settings', icon: ICONS.tune }];
  $('#nav').innerHTML = items.map((i) => `<a href="${i.route}" ${current === i.route ? 'aria-current="page"' : ''}><span class="pill">${icon(i.icon)}</span>${esc(i.title)}</a>`).join('');
}

const places = new Map(); let here = ''; // where each screen was scrolled to
async function route() {
  places.set(here, scrollY);
  const hash = here = location.hash || mods[0]?.route || '#/settings';
  const [, top, ...sub] = hash.split('/');
  const topRoute = '#/' + (top || '');
  const mod = mods.find((m) => m.route === topRoute);
  handle?.destroy?.(); handle = null;
  const root = $('#view'); root.replaceChildren();
  $('#actions').replaceChildren();
  $('#back').hidden = sub.length === 0;
  renderNav(topRoute);
  const ctx = {
    root, sub, user: APP.user, toast, sheet, confirm: confirmDialog, haptic, banner, icon, ICONS, esc,
    setTitle: (t) => { $('#title').textContent = t; document.title = t + ' · ' + APP.name; },
    setActions: (html) => { $('#actions').innerHTML = html; },
    navigate: (h) => { location.hash = h; },
  };
  if (topRoute === '#/settings') { await renderSettings(root, ctx); }
  else if (mod) {
    ctx.store = forModule(mod.id); ctx.settings = await getSettings(mod); ctx.setTitle(mod.title);
    try { handle = await mod.init(ctx); }
    catch (e) { root.innerHTML = `<div class="error-box" role="alert">${icon(ICONS.error)}<h2>This screen could not load</h2><p>${esc(e.message)}</p><button class="btn tonal" id="retry">Try again</button></div>`; $('#retry').onclick = route; }
  } else { location.replace(mods[0].route); return; }
  root.focus({ preventScroll: true });
  if (here === hash) scrollTo(0, places.get(hash) || 0);
}

/* ---------- updates and install ---------- */
function watchUpdates(reg) {
  const ready = (w) => banner('A new version is ready.', { action: 'Restart', onAction: () => w.postMessage('skip-waiting') });
  if (reg.waiting && navigator.serviceWorker.controller) ready(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ready(w); });
  });
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
  reg.update().catch(() => {});
}

/* ---------- boot ---------- */
export async function boot({ name, version, user } = {}) {
  Object.assign(APP, { name: name || APP.name, version: version || APP.version, user: user || APP.user });
  const registry = await (await fetch('registry.json')).json();
  mods = [];
  for (const r of registry) mods.push({ ...(await import(r.path)).default });
  if (mods.length + 1 > 5) console.warn('More than 5 destinations: group some (ui-nav-patterns)');
  await open(mods.filter((m) => m.storesData !== false).map((m) => m.id), { name: APP.name });
  prefs = { ...prefs, ...(await meta.get('prefs', {})) };
  applyTheme();
  $('#back').addEventListener('click', () => history.back());
  history.scrollRestoration = 'manual';
  addEventListener('hashchange', route);
  // An installed app stays in memory: redraw on reopen, so the day and map.json are current.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) route(); });
  await route();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').then(watchUpdates).catch(() => {});
  }
}
boot({ name: document.documentElement.dataset.app || 'app' }).catch((e) => {
  $('#view').innerHTML = `<div class="error-box" role="alert"><h2>The app could not start</h2><p>${esc(e.message)}</p></div>`;
});
