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
}).listen(8766);

const profile = fs.mkdtempSync(path.join(process.env.TEMP || '/tmp', 'selftest-'));
const proc = spawn(browser, ['--headless=new', '--disable-gpu', '--remote-debugging-port=9334', `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map();
async function connect() {
  for (let i = 0; i < 50; i++) { try { const tabs = await (await fetch('http://127.0.0.1:9334/json')).json(); const t = tabs.find((x) => x.type === 'page'); if (t) return t.webSocketDebuggerUrl; } catch { /* not up yet */ } await sleep(200); }
  throw new Error('browser did not start');
}
const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; pending.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })); });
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
    await send('Page.navigate', { url: 'http://localhost:8766/index.html' }); await sleep(1500);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(process.env.TEMP || '/tmp', `kit-${scheme}.png`), Buffer.from(shot.data, 'base64'));
  }
  console.log('screenshots: ' + path.join(process.env.TEMP || '/tmp', 'kit-light.png') + ', kit-dark.png');
  // offline: load once so the service worker installs, reload so it controls the page, go offline, reload, expect the map
  await send('Page.navigate', { url: 'http://localhost:8766/index.html' }); await sleep(2500);
  await send('Page.navigate', { url: 'http://localhost:8766/index.html' }); await sleep(1500);
  await send('Network.enable');
  await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  server.closeAllConnections(); server.close(); // really offline: nothing can answer, so map.json must come from the service worker cache
  await send('Page.navigate', { url: 'http://localhost:8766/index.html' }); await sleep(2500);
  const off =await send('Runtime.evaluate', { expression: "document.querySelectorAll('.node').length" });
  const offOk = off.result.value > 0;
  console.log((offOk ? 'PASS' : 'FAIL') + ' offline: map renders with the network off (' + off.result.value + ' cards)');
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
