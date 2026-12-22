// Map: every course as a coloured line, sessions as stops. Drag to move, pinch to zoom, tap a stop to see how it connects.
import { layout, chain } from './layout.js';
import { attach } from './panzoom.js';
import { IC, svg, stop, fmt, STATE_WORD, model, load } from './common.js';

let saved = null; // where you left the map, for when you come back from another tab

export default {
  id: 'map', title: 'Map', icon: IC.map, route: '#/map', schemaVersion: 1, migrations: {}, settings: null, storesData: false,

  async init(ctx) {
    const { root, esc } = ctx;
    let leave = () => {};
    await load(ctx, this.route, (data) => {
      leave(); // redrawn with newer data: keep the place
      const M = model(data, ctx);
      const { byId, next, trackOf, related, open, name } = M;
      const short = (n) => (n.status === 'done' ? `Done ${fmt(n.completed, false)}` : n.status === 'locked' ? 'Locked' : n === next ? 'Ready, next up' : n.planned ? 'Ready, no notes' : 'Ready');

      const k = Math.min(2, Math.max(1, parseFloat(getComputedStyle(document.documentElement).fontSize) / 16));
      const L = layout(data, k);
      const nodesHtml = data.tracks.flatMap((t) => data.nodes.filter((n) => n.track === t.id)).map((n) => {
        const p = L.pos.get(n.id);
        return `<button type="button" class="node" data-id="${esc(n.id)}" data-status="${n.status}"${n === next ? ' data-next="true"' : ''} style="left:${p.x}px;top:${p.y}px;width:${L.g.NW}px;height:${L.g.NH}px;${M.line(n.track)}" aria-label="${esc(name(n))}. ${esc(M.detail(n))}.${n === next ? ' Next up.' : ''}">
          ${stop(n.status)}${n.status === 'locked' ? '' : `<span class="thumb">${M.cover(n)}</span>`}<span class="code" aria-hidden="true">${esc(M.code(n))}</span>
          <span class="n-txt"><span class="title">${esc(name(n))}</span><span class="sub">${esc(short(n))}</span></span></button>`;
      }).join('');
      const lanesHtml = L.lanes.map((l) => {
        const mine = data.nodes.filter((n) => n.track === l.id);
        return `<div class="lane-band" style="left:${l.x}px;width:${l.w}px;${M.line(l.id)}"><span class="lane-name">${esc(l.title)}<b>${mine.filter((n) => n.status === 'done').length} of ${mine.length} done</b></span></div>`;
      }).join('');
      const edgesHtml = L.edges.map((e) => `<path class="edge" style="${M.line(byId.get(e.to).track)}" data-from="${esc(e.from)}" data-to="${esc(e.to)}" data-state="${e.state}" d="${e.d}"/>`).join('')
        + L.links.map((l) => `<path class="link" data-a="${esc(l.a)}" data-b="${esc(l.b)}" d="${l.d}"/>`).join('');

      ctx.setActions(`<div class="row tools" role="group" aria-label="Map zoom">
        <button type="button" class="icon-btn" data-zoom="out" aria-label="Zoom out">${svg(IC.minus)}</button>
        <button type="button" class="icon-btn" data-zoom="in" aria-label="Zoom in">${svg(IC.plus)}</button>
        <button type="button" class="icon-btn" data-zoom="fit" aria-label="Show the whole map">${svg(IC.fit)}</button></div>`);
      root.innerHTML = `<div id="graph">
          <div class="viewport" role="region" tabindex="0" aria-label="Session map. Drag to move, pinch to zoom. With a keyboard: arrow keys, plus, minus, and 0 for the whole map.">
            <div class="graph" style="width:${L.width}px;height:${L.height}px">
              ${lanesHtml}
              <svg class="edges" width="${L.width}" height="${L.height}" viewBox="0 0 ${L.width} ${L.height}" aria-hidden="true">${edgesHtml}</svg>
              ${nodesHtml}
            </div>
          </div>
          <section class="info" aria-label="Connections" aria-live="polite"></section>
        </div>`;

      const graph = root.querySelector('.graph');
      const info = root.querySelector('.info');
      const laneNames = root.querySelectorAll('.lane-name');
      let far = null; let lastS = 0;
      const pz = attach(root.querySelector('.viewport'), graph, { w: L.width, h: L.height }, {
        foot: () => root.querySelector('.viewport').clientHeight - info.offsetTop + 8, // the panel, and the tab bar under it
        head: () => Math.max(...[...laneNames].map((el) => el.offsetHeight)),
        onChange: (v) => {
          if (v.s !== lastS) { lastS = v.s; graph.style.setProperty('--inv', 1 / v.s); }
          const isFar = v.s * k < 0.7; // session names would be under 9 px: show the session number instead
          if (isFar !== far) { far = isFar; graph.toggleAttribute('data-far', far); }
          const down = Math.min(Math.max(0, -v.y / v.s), L.height - L.g.LANE_TOP); // course names stay in view as you move down
          laneNames.forEach((el) => { el.style.transform = `translateY(${down}px)`; });
        },
      });
      const boxOf = (id) => { const p = L.pos.get(id); return { x: p.x, y: p.y, w: L.g.NW, h: L.g.NH }; };
      const hop = (n, why = '') => `<li style="${M.line(n.track)}"><button type="button" class="hop" data-hop="${esc(n.id)}">${stop(n.status)}<span class="grow">${esc(name(n))}<span class="sr-only">. ${STATE_WORD[n.status]}. Show on the map</span>${why ? `<span class="sub">${esc(trackOf(n))}. ${esc(why)}</span>` : ''}</span></button></li>`;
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
        });
        if (!n) {
          info.innerHTML = `<div class="info-top"><p class="grow">Tap a stop to see how it connects.</p>${next ? '<button type="button" class="btn tonal" id="find">Find next</button>' : ''}</div>`;
          info.querySelector('#find')?.addEventListener('click', () => { select(next.id); pz.centre(boxOf(next.id), 1); });
          return;
        }
        const needs = n.prereqs.map((p) => byId.get(p));
        const opens = M.opens(n);
        const col = (title, list, none) => `<div><h3>${title}</h3>${list.length ? `<ul>${list.map((m) => hop(m)).join('')}</ul>` : `<p class="none">${none}</p>`}</div>`;
        info.innerHTML = `<div class="info-top"><div class="grow"><p class="info-t">${esc(name(n))}</p><p class="sub">${esc(trackOf(n))}. ${STATE_WORD[n.status]}. ${c.before.size} before it, ${c.after.size} after.</p></div>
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
      const back = saved?.k === k ? saved : null; // a new text size changes every position
      select(byId.has(back?.selected) ? back.selected : null);
      if (back && !back.fit) pz.to(back.v); else pz.fit(false);
      leave = () => { saved = { k, v: pz.view, fit: pz.atFit, selected }; };

      document.querySelectorAll('[data-zoom]').forEach((b) => b.addEventListener('click', () => (b.dataset.zoom === 'fit' ? pz.fit() : pz.zoom(b.dataset.zoom === 'in' ? 1.5 : 1 / 1.5))));
      root.querySelector('#graph').addEventListener('keydown', (e) => { if (e.key === 'Escape' && selected) select(null); });
      root.querySelectorAll('.node').forEach((b) => {
        b.addEventListener('click', () => (b.dataset.id === selected ? open(selected) : select(b.dataset.id))); // second tap opens the details
        b.addEventListener('focus', () => { if (b.matches(':focus-visible')) pz.reveal(boxOf(b.dataset.id)); });
      });
    });
    return { destroy: () => leave() };
  },
};
