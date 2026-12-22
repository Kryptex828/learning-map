// Runs selftest.html in headless Edge or Chrome over the DevTools protocol, prints results, saves phone-size screenshots.
// Usage: node run-selftest.mjs [browserPath]   (needs Node 22+; serves this folder itself on port 8766)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawn, spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url));
const browser = process.argv[2] || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/opt/pw-browsers/chromium'].find((p) => fs.existsSync(p));
if (!browser) { console.error('No browser found; pass its path'); process.exit(2); }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const server = http.createServer((q, r) => {
  const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+$/, 'index.html'));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }).end(fs.readFileSync(f));
}).listen(8766, '127.0.0.1'); // this PC only: the folder (with .git) must not be served to the LAN

const profile = fs.mkdtempSync(path.join(process.env.TEMP || '/tmp', 'selftest-'));
const proc = spawn(browser, ['--headless=new', '--disable-gpu', '--remote-debugging-port=9334', `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map();
async function connect() {
  for (let i = 0; i < 50; i++) { try { const tabs = await (await fetch('http://127.0.0.1:9334/json')).json(); const t = tabs.find((x) => x.type === 'page'); if (t) return t.webSocketDebuggerUrl; } catch { /* not up yet */ } await sleep(200); }
  throw new Error('browser did not start');
}
const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; pending.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })); });
const val = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.value;
const until = async (expression) => { for (let i = 0; i < 100; i++) { if (await val(expression)) return; await sleep(100); } throw new Error('timed out waiting for ' + expression); };
const visit = async (hash = '', ready = '.home') => { // a new address each time, so the old page can never count as ready
  const n = Date.now(); await send('Page.navigate', { url: `http://localhost:8766/index.html?${n}${hash}` });
  await until(`location.search === '?${n}' && !!document.querySelector('${ready}')`);
};
let code = 1;
try {
  ws = new WebSocket(await connect());
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (m) => { const d = JSON.parse(m.data);
    if (d.method === 'Runtime.exceptionThrown') console.log('PAGE ERROR', d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type !== 'log') console.log('CONSOLE', d.params.type, d.params.args.map((a) => a.value || a.description).join(' ')); if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); } };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: 'http://localhost:8766/selftest.html' });
  let text = '';
  for (let i = 0; i < 120; i++) {
    await sleep(250);
    const r = await send('Runtime.evaluate', { expression: "document.getElementById('result')?.textContent || ''" });
    text = r.result.value || '';
    if (/SELFTEST DONE|CRASH/.test(text)) break;
  }
  console.log(text);
  code = /SELFTEST DONE pass=\d+ fail=0/.test(text) ? 0 : 1;
  // screenshots of the real app at a phone size, light and dark
  for (const scheme of ['light', 'dark']) {
    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 740, deviceScaleFactor: 2, mobile: true });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
    await visit(); await sleep(200);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(process.env.TEMP || '/tmp', `kit-${scheme}.png`), Buffer.from(shot.data, 'base64'));
  }
  console.log('screenshots: ' + path.join(process.env.TEMP || '/tmp', 'kit-light.png') + ', kit-dark.png');
  // real touch input: simulated pointer events cannot catch browser capture and scroll behaviour
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await visit('#/map', '.node'); await sleep(400);
  const touch = (type, pts) => send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
  const at = () => val("(() => { const q = new DOMMatrix(getComputedStyle(document.querySelector('.graph')).transform); return { x: q.e, y: q.f, s: q.a }; })()");
  const check = (name, ok, extra) => { console.log((ok ? 'PASS' : 'FAIL') + ' touch: ' + name + (ok ? '' : ' ' + JSON.stringify(extra))); if (!ok) code = 1; };
  const box = await val("(() => { const r = document.querySelectorAll('.node')[1].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()");
  const a = await at();
  await touch('touchStart', [[120, 300], [220, 300]]); for (let i = 5; i <= 50; i += 5) await touch('touchMove', [[120 - i, 300], [220 + i, 300]]); await touch('touchEnd', []); await sleep(100);
  const b = await at(); check('pinch doubles the zoom', Math.abs(b.s / a.s - 2) < 0.1, [a, b]);
  await touch('touchStart', [box]); for (let i = 10; i <= 100; i += 10) await touch('touchMove', [[box[0] + i, box[1] + i / 2]]); await touch('touchEnd', []); await sleep(100);
  const c = await at(); check('drag follows the finger and does not select', Math.abs(c.x - b.x - 100) < 12 && Math.abs(c.y - b.y - 50) < 12 && !(await val("!!document.querySelector('.node[aria-current]')")), [b, c]);
  await val("document.querySelector('[data-zoom=fit]').click()"); await sleep(500);
  await touch('touchStart', [box]); await touch('touchEnd', []); await sleep(400);
  check('tap selects a card', await val("document.querySelector('.node[aria-current]') === document.querySelectorAll('.node')[1]"));
  // offline: once the service worker controls the page, go offline, reload, expect the map
  await visit(); await until('!!navigator.serviceWorker.controller'); await visit();
  await send('Network.enable');
  await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  server.closeAllConnections(); server.close(); // really offline: nothing can answer, so map.json must come from the service worker cache
  await visit('#/map', '.node').catch(() => {});
  const off = await send('Runtime.evaluate', { expression: "document.querySelectorAll('.node').length" });
  const offOk = off.result.value > 0;
  console.log((offOk ? 'PASS' : 'FAIL') + ' offline: map renders with the network off (' + off.result.value + ' stops)');
  if (!offOk) code = 1;
} catch (e) { console.error('RUNNER ERROR', e.message); code = 1; } finally { try { ws?.close(); } catch { /* closed */ }
  // proc.kill() alone leaves Edge's child processes alive on the debug port, and the next run would attach to that old browser (stale cache and service worker)
  try { // ask the browser itself to quit: on Windows the launcher pid is not the browser's
    const v = await (await fetch('http://127.0.0.1:9334/json/version')).json();
    const b = new WebSocket(v.webSocketDebuggerUrl);
    await new Promise((r) => { b.onopen = () => { b.send(JSON.stringify({ id: 1, method: 'Browser.close' })); setTimeout(r, 800); }; b.onerror = r; });
  } catch { /* browser already gone */ }
  proc.kill();
  try { server.closeAllConnections(); server.close(); } catch { /* already closed */ } setTimeout(() => process.exit(code), 300); }
