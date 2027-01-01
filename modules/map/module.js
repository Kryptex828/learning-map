// Map: a skill tree. Courses grow out from the middle, each session has its key points round it, finished paths are lit.
// Drag to move, pinch to zoom, tap a session or a key point.
import { layout, chain, orbitTurn, isCapstone } from './layout.js';
import { attach } from './panzoom.js';
import { IC, svg, stop, fmt, STATE_WORD, model, load } from './common.js';

let saved = null; // where you left the map, for when you come back from another tab
let was = null; // states when the map was last drawn, to light up a session finished since
const FAR = 0.6; // under this zoom names are too small to read
const NEAR = 0.85; // a tap zooms in at least this far
const BLANK = 4; // key points drawn for a session that has none written yet

const at = (r, deg) => `${r * Math.cos((deg * Math.PI) / 180)} ${r * Math.sin((deg * Math.PI) / 180)}`;
const octagon = (r) => 'M' + Array.from({ length: 8 }, (_, i) => at(r, 22.5 + i * 45)).join('L') + 'Z';

export default {
  id: 'map', title: 'Map', icon: IC.map, route: '#/map', schemaVersion: 1, migrations: {}, settings: null, storesData: false,

  async init(ctx) {
    const { root, esc } = ctx;
    let leave = () => {};
    const cards = await fetch('data/cards.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})); // the map still works without key points
    if (location.hash !== this.route) return { destroy() {} }; // moved on while loading: all screens share one root
    await load(ctx, this.route, (data) => {
      leave(); // redrawn with newer data: keep the place
      const M = model(data, ctx);
      const { byId, next, trackOf, related, open, name } = M;
      const points = (n) => (n.status === 'done' && cards[n.id]?.points) || [];
      const fresh = new Set(was ? data.nodes.filter((n) => n.status === 'done' && was.has(n.id) && was.get(n.id) !== 'done').map((n) => n.id) : []);
      was = new Map(data.nodes.map((n) => [n.id, n.status]));

      const k = Math.min(2, Math.max(1, parseFloat(getComputedStyle(document.documentElement).fontSize) / 16));
      const L = layout(data, k);
      const R = L.g.R;
      const nodesHtml = data.tracks.flatMap((t) => data.nodes.filter((n) => n.track === t.id)).map((n) => {
        const p = L.pos.get(n.id); const cap = isCapstone(n);
        const orbit = cap ? 84 : 72; const c = cap ? 50 : 38; const many = points(n).length || BLANK;
        const shape = (cls, extra = 0) => (cap ? `<path class="${cls}" d="${octagon(c + extra)}"/>` : `<circle class="${cls}" r="${c + extra}"/>`);
        const ends = [...(n.prereqs.length ? n.prereqs.map((i) => L.pos.get(i)) : [L.hub]), ...M.opens(n).map((m) => L.pos.get(m.id))];
        const first = orbitTurn(p, many, ends);
        const dots = Array.from({ length: many }, (_, i) => { const a = first + (i * 2 * Math.PI) / many; return `<g transform="translate(${orbit * Math.cos(a)} ${orbit * Math.sin(a)})"><circle class="pt" style="--i:${i}" data-point="${i}" r="10"/></g>`; }).join('');
        const art = M.cover(n).replace('<svg class="art"', `<svg class="art" x="${-c}" y="${-c}" width="${c * 2}" height="${c * 2}"`);
        return `<button type="button" class="node" data-id="${esc(n.id)}" data-status="${n.status}"${n === next ? ' data-next="true"' : ''}${cap ? ' data-capstone' : ''}${fresh.has(n.id) ? ' data-fresh' : ''} style="left:${p.x - R}px;top:${p.y - R}px;width:${R * 2}px;height:${R * 2}px;${M.line(n.track)}" aria-label="${esc(name(n))}. ${esc(M.detail(n))}.${n === next ? ' Next up.' : ''}">
          <svg viewBox="-92 -92 184 184" aria-hidden="true"><circle class="orbit" r="${orbit}"/>${shape('halo', 4)}${shape('back')}<g clip-path="url(#clip-${cap ? 'cap' : 'dot'})">${art}</g>${shape('rim')}${dots}<circle class="pick" r="${orbit + 16}"/></svg><span class="title">${esc(name(n))}</span></button>`;
      }).join('');
      const count = (id) => { const mine = data.nodes.filter((n) => n.track === id); return { done: mine.filter((n) => n.status === 'done').length, of: mine.length }; };
      const namesHtml = L.labels.map((l) => { const c = count(l.id); return `<span class="lane-name" style="left:${l.x}px;top:${l.y}px;width:${l.w}px;height:${l.h}px;text-align:${l.side};${M.line(l.id)}">${esc(l.title.replace(/ course$/, ''))}<b>${c.done} of ${c.of}</b></span>`; }).join('');
      const edgesHtml = L.edges.map((e) => { const attrs = `style="${M.line(byId.get(e.to).track)}" data-from="${esc(e.from || '')}" data-to="${esc(e.to)}" d="${e.d}"`; return `${e.state === 'done' ? `<path class="glow" ${attrs}/>` : ''}<path class="edge" data-state="${e.state}" ${attrs}/>`; }).join('')
        + L.links.map((l) => `<path class="link" data-a="${esc(l.a)}" data-b="${esc(l.b)}" d="${l.d}"/>`).join('');
      // the hub: a ring with one part per course, filled as far as the course is done
      const total = count(data.tracks[0].id); data.tracks.slice(1).forEach((t) => { const c = count(t.id); total.done += c.done; total.of += c.of; });
      const shown = L.labels.map((l) => ({ id: l.id, ...count(l.id) })); const part = 360 / shown.length;
      const middle = (id) => { const s = data.nodes.filter((n) => n.track === id && !n.prereqs.length).map((n) => L.pos.get(n.id)); return Math.atan2(s.reduce((a, p) => a + p.y - L.hub.y, 0), s.reduce((a, p) => a + p.x - L.hub.x, 0)); };
      const ring = (from, deg) => `M${at(97, from)}A97 97 0 ${deg > 180 ? 1 : 0} 1 ${at(97, from + deg)}`;
      const hubHtml = `<g class="hub" transform="translate(${L.hub.x} ${L.hub.y}) scale(${k})"><circle r="104"/>${shown.sort((a, b) => middle(a.id) - middle(b.id)).map((s, i) => { const from = -180 + i * part + 4; const deg = Math.min(part - 8, 350); return `<g style="${M.line(s.id)}"><path class="seg rest" d="${ring(from, deg)}"/>${s.done ? `<path class="seg" d="${ring(from, (deg * s.done) / s.of)}"/>` : ''}</g>`; }).join('')}<text y="18">${total.done}</text><text class="of" y="46">of ${total.of}</text></g>`;

      ctx.setActions(`<div class="row tools" role="group" aria-label="Map zoom">
        <button type="button" class="icon-btn" data-zoom="out" aria-label="Zoom out">${svg(IC.minus)}</button>
        <button type="button" class="icon-btn" data-zoom="in" aria-label="Zoom in">${svg(IC.plus)}</button>
        <button type="button" class="icon-btn" data-zoom="fit" aria-label="Show the whole map">${svg(IC.fit)}</button></div>`);
      root.innerHTML = `<div id="graph">
          <div class="viewport" role="region" tabindex="0" aria-label="Session map. Drag to move, pinch to zoom. With a keyboard: arrow keys, plus, minus, and 0 for the whole map.">
            <div class="graph" style="width:${L.width}px;height:${L.height}px">
              <svg class="lines" width="${L.width}" height="${L.height}" viewBox="0 0 ${L.width} ${L.height}" aria-hidden="true"><defs><clipPath id="clip-dot"><circle r="38"/></clipPath><clipPath id="clip-cap"><path d="${octagon(50)}"/></clipPath></defs>
                ${data.nodes.map((n) => { const p = L.pos.get(n.id); return `<circle class="disc" cx="${p.x}" cy="${p.y}" r="${isCapstone(n) ? L.g.CAP : L.g.ORBIT}"/>`; }).join('')}${edgesHtml}${hubHtml}</svg>
              ${namesHtml}${nodesHtml}
            </div>
          </div>
          <section class="info" aria-label="Connections" aria-live="polite"></section>
        </div>`;

      const graph = root.querySelector('.graph');
      const info = root.querySelector('.info');
      const pz = attach(root.querySelector('.viewport'), graph, { w: L.width, h: L.height }, {
        foot: () => root.querySelector('.viewport').clientHeight - info.offsetTop + 8, // the panel, and the tab bar under it
        onChange: (v) => { graph.style.setProperty('--inv', 1 / v.s); graph.toggleAttribute('data-far', v.s < FAR); },
      });
      const boxOf = (id) => { const p = L.pos.get(id); return { x: p.x - R, y: p.y - R, w: R * 2, h: R * 2 + 44 * k }; }; // with room for the name
      const hop = (n, why = '') => `<li style="${M.line(n.track)}"><button type="button" class="hop" data-hop="${esc(n.id)}">${stop(n.status)}<span class="grow">${esc(name(n))}<span class="sr-only">. ${STATE_WORD[n.status]}. Show on the map</span>${why ? `<span class="sub">${esc(trackOf(n))}. ${esc(why)}</span>` : ''}</span></button></li>`;
      let selected = null;
      const showPoint = (i) => {
        const said = info.querySelector('.say'); const list = points(byId.get(selected));
        if (list.length) said.textContent = list[i];
        info.querySelectorAll('[data-step]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.step === i)));
        root.querySelectorAll('.pt').forEach((c) => c.toggleAttribute('data-on', list.length > 0 && +c.dataset.point === i && c.closest('.node').dataset.id === selected));
      };
      const select = (id, point = 0) => {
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
        root.querySelectorAll('.edge, .glow').forEach((e) => {
          const { from, to } = e.dataset;
          const before = n && (to === id || c.before.has(to));
          e.toggleAttribute('data-on', !!n && (before || from === id || c.after.has(from)));
          e.toggleAttribute('data-route', !!before && n.status === 'locked' && byId.get(to).status !== 'done');
        });
        if (!n) {
          root.querySelectorAll('.pt[data-on]').forEach((p) => p.removeAttribute('data-on'));
          const ready = data.nodes.filter((m) => m.status === 'available').length;
          info.innerHTML = `<div class="info-top"><p class="grow">${ready} session${ready === 1 ? '' : 's'} ready. Tap one to see its path.</p>${next ? '<button type="button" class="btn tonal" id="find">Find next</button>' : ''}</div>`;
          info.querySelector('#find')?.addEventListener('click', () => { select(next.id); pz.centre(boxOf(next.id), 1); });
          return;
        }
        const needs = n.prereqs.map((p) => byId.get(p));
        const opens = M.opens(n);
        const list = points(n);
        const left = [...c.before].filter((i) => byId.get(i).status !== 'done').length;
        const state = n.status === 'done' ? `Done ${fmt(n.completed)}` : n.status === 'available' ? 'Ready to start' : `Locked, ${left} session${left === 1 ? '' : 's'} to finish first`;
        const col = (title, items, none) => `<div><h3>${title}</h3>${items.length ? `<ul>${items.map((m) => hop(m)).join('')}</ul>` : `<p class="none">${none}</p>`}</div>`;
        info.innerHTML = `<div class="info-top" style="${M.line(n.track)}"><span class="thumb"${n.status === 'locked' ? ' data-locked' : ''}>${M.cover(n)}</span><div class="grow"><p class="info-t">${esc(name(n))}</p><p class="sub">${esc(trackOf(n))}, ${esc(M.label(n).toLowerCase())}<br>${esc(state)}</p></div>
            <button type="button" class="icon-btn" id="clear" aria-label="Clear selection">${svg(IC.close)}</button></div>
          ${n.status === 'done' ? `<p class="say">No key points written for this one yet.</p>${list.length ? `<div class="steps" role="group" aria-label="Key points" style="${M.line(n.track)}">${list.map((_, i) => `<button type="button" data-step="${i}" aria-label="Key point ${i + 1} of ${list.length}"></button>`).join('')}</div>` : ''}` : ''}
          <div class="info-go">${n.status === 'available' ? M.go(M.startPrompt(n), 'Start in Claude') : ''}<button type="button" class="btn tonal" id="details">Details</button></div>
          <details class="joins"><summary><span class="grow">Connections</span>${svg(IC.down)}</summary>
            <div class="links">${col('Needs', needs, 'Nothing. It starts here.')}${col('Opens up', opens, 'Nothing yet.')}</div>
            ${rel.length ? `<div class="links"><div><h3>Related in other courses</h3><ul>${rel.map((r) => hop(r.n, r.why)).join('')}</ul></div></div>` : ''}</details>`;
        info.scrollTop = 0;
        showPoint(Math.min(point, Math.max(0, list.length - 1)));
        info.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => showPoint(+b.dataset.step)));
        info.querySelector('#details').addEventListener('click', () => open(id));
        info.querySelector('#clear').addEventListener('click', () => { select(null); root.querySelector('.viewport').focus({ preventScroll: true }); });
        info.querySelectorAll('[data-hop]').forEach((b) => b.addEventListener('click', () => {
          select(b.dataset.hop); info.querySelector('#details').focus({ preventScroll: true }); // the tapped button is gone
        }));
        pz.centre(boxOf(id), Math.max(pz.view.s, NEAR));
      };
      const back = saved?.k === k ? saved : null; // a new text size changes every position
      select(byId.has(back?.selected) ? back.selected : null, back?.point);
      if (back && !back.fit) pz.to(back.v); else pz.fit(false);
      leave = () => { saved = { k, v: pz.view, fit: pz.atFit, selected, point: +(info.querySelector('[data-step][aria-pressed="true"]')?.dataset.step || 0) }; };

      document.querySelectorAll('[data-zoom]').forEach((b) => b.addEventListener('click', () => (b.dataset.zoom === 'fit' ? pz.fit() : pz.zoom(b.dataset.zoom === 'in' ? 1.5 : 1 / 1.5))));
      root.querySelector('#graph').addEventListener('keydown', (e) => { if (e.key === 'Escape' && selected) select(null); });
      root.querySelectorAll('.node').forEach((b) => {
        b.addEventListener('click', (e) => {
          const point = e.target.dataset.point;
          if (b.dataset.id !== selected) select(b.dataset.id, +(point || 0));
          else if (point && points(byId.get(selected)).length) showPoint(+point);
          else open(selected); // second tap opens the details
        });
        b.addEventListener('focus', () => { if (b.matches(':focus-visible')) pz.reveal(boxOf(b.dataset.id)); });
      });
    });
    return { destroy: () => leave() };
  },
};
