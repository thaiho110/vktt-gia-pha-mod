// Dev tool: install the working tree into a running game and reload it, optionally on every save.
//   npm run dev                 # once
//   npm run dev -- --watch      # again after each change in mod.yaml, main.js, src/
//   npm run dev -- --launch     # also start a Chrome (own profile under the OS temp dir) on the game
// The game must run in a Chrome with remote debugging on DEV_PORT (default 9222), e.g.
//   chrome --remote-debugging-port=9222 --user-data-dir=<a dev profile>
// --launch does that for you. The mod is stored in the game's IndexedDB like the in-game updater does,
// then the page reloads. Install the mod once by hand first if the tab has never had it (the
// stored record keeps its other fields).
import { spawn } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GAME = 'https://van-kiep-tu-tien.vuhaiquan2k1.workers.dev/';
const PORT = Number(process.env.DEV_PORT) || 9222;
const args = new Set(process.argv.slice(2));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ENTRIES = ['mod.yaml', 'main.js', 'src'];

if (args.has('--launch')) {
  const prof = path.join(os.tmpdir(), 'tien-trainer-dev-profile');
  const exe = process.env.CHROME_PATH || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
  spawn(exe, ['--remote-debugging-port=' + PORT, '--user-data-dir=' + prof, '--no-first-run', GAME], { stdio: 'ignore', detached: true }).unref();
}

async function gameTab() {
  for (let i = 0; i < 80; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      const tab = list.find((t) => t.type === 'page' && t.url.startsWith(GAME));
      if (tab) return tab;
    } catch {}
    await sleep(250);
  }
  throw new Error(`no game tab on port ${PORT}: start Chrome with --remote-debugging-port=${PORT} and open ${GAME} (or pass --launch)`);
}

async function connect() {
  const ws = new WebSocket((await gameTab()).webSocketDebuggerUrl);
  await new Promise((ok, bad) => { ws.addEventListener('open', ok); ws.addEventListener('error', bad); });
  let id = 0; const pend = new Map();
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.error) throw new Error(r.error.message);
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result.result.value;
  };
  return { ws, evalJs };
}

function walk(rel) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) return [];
  return fs.statSync(abs).isFile() ? [rel] : fs.readdirSync(abs).sort().flatMap((f) => walk(rel + '/' + f));
}

function packFiles() {
  const files = Object.fromEntries(ENTRIES.flatMap(walk).map((f) => [f, fs.readFileSync(path.join(ROOT, f)).toString('base64')]));
  const version = fs.readFileSync(path.join(ROOT, 'src/core/version.js'), 'utf8').match(/VERSION = '([^']+)'/)[1];
  return { files, version };
}

const INSTALL = (pack) => `new Promise((ok, bad) => {
  const { files, version } = ${JSON.stringify(pack)};
  const rq = indexedDB.open('tu-tien-mods');
  rq.onerror = () => bad(rq.error);
  rq.onsuccess = () => {
    const t = rq.result.transaction('mods', 'readwrite'); const st = t.objectStore('mods');
    st.get('gia_pha').onsuccess = (e) => {
      const old = e.target.result || {}; const f = {};
      for (const [k, b] of Object.entries(files)) f[k] = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)).buffer;
      st.put({ ...old, id: 'gia_pha', name: old.name || 'Gia Phả', version, files: f, updatedAt: Date.now() });
    };
    t.oncomplete = () => { try { navigator.serviceWorker && navigator.serviceWorker.controller && navigator.serviceWorker.controller.postMessage({ type: 'mod-changed', id: 'gia_pha' }); } catch {} ok(Object.keys(files).length); };
    t.onerror = () => bad(t.error);
  };
})`;

async function deploy() {
  const pack = packFiles();
  const { ws, evalJs } = await connect();
  try {
    await evalJs(INSTALL(pack));
    await sleep(500);
    await evalJs('location.reload(), 1');
  } finally { ws.close(); }
  console.log(`${new Date().toLocaleTimeString()} installed ${pack.version} (${Object.keys(pack.files).length} files), reloaded`);
}

await deploy().catch((e) => { console.error('FAIL:', e.message); if (!args.has('--watch')) process.exit(1); });

if (args.has('--watch')) {
  let timer = null; let busy = false; let again = false;
  const kick = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (busy) { again = true; return; }
      busy = true;
      do { again = false; await deploy().catch((e) => console.error('FAIL:', e.message)); } while (again);
      busy = false;
    }, 300);
  };
  for (const e of ENTRIES) {
    const abs = path.join(ROOT, e);
    if (!fs.existsSync(abs)) continue;
    fs.watch(abs, { recursive: fs.statSync(abs).isDirectory() }, kick);
  }
  console.log('watching mod.yaml, main.js, src/ (Ctrl+C to stop)');
}
