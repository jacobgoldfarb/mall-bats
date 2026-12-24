import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

const { values: opt } = parseArgs({
  options: {
    cut: { type: 'string', default: 'trailer' },
    w: { type: 'string', default: '1920' },
    h: { type: 'string', default: '1080' },
    fps: { type: 'string', default: '30' },
    from: { type: 'string', default: '0' },
    to: { type: 'string' },
    every: { type: 'string', default: '1' },
    clean: { type: 'boolean', default: false },
    out: { type: 'string' },
    port: { type: 'string', default: '9335' },
    url: { type: 'string', default: process.env.GAME_URL ?? 'http://127.0.0.1:5190/' },
    audio: { type: 'string' },
    at: { type: 'string' },
    poster: { type: 'string' },
  },
});

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const W = Number(opt.w);
const H = Number(opt.h);
const FPS = Number(opt.fps);
const OUT = opt.out ?? `marketing/frames/${opt.cut}${opt.clean ? '-clean' : ''}`;

const VIRTUAL_CLOCK = `(() => {
  let now = 0;
  const queue = new Map();
  let nextId = 1;
  const starts = new WeakMap();
  performance.now = () => now;
  window.requestAnimationFrame = (cb) => { const id = nextId++; queue.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => queue.delete(id);
  window.__vt = {
    get now() { return now; },
    after: null,
    async step(ms) {
      now += ms;
      const due = [...queue.values()];
      queue.clear();
      for (const cb of due) if (!(window.__vt.after && cb.name === 'frame')) cb(now);
      if (window.__vt.after) await window.__vt.after(now);
      for (const a of document.getAnimations()) {
        if (!starts.has(a)) { starts.set(a, now); a.pause(); }
        a.currentTime = now - starts.get(a);
      }
      await new Promise((r) => setTimeout(r, 0));
    },
  };
})();`;

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    `--remote-debugging-port=${opt.port}`,
    `--window-size=${W},${H}`,
    `--user-data-dir=/tmp/mb-capture-${opt.port}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--enable-gpu-rasterization',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

async function waitFor(path) {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${opt.port}${path}`);
      if (res.ok) return res;
    } catch {}
    await sleep(150);
  }
  throw new Error(`chrome never answered ${path}`);
}

await waitFor('/json/version');
const target = await (await fetch(`http://127.0.0.1:${opt.port}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve);
  ws.addEventListener('error', reject);
});

let id = 0;
const pending = new Map();
const send = (method, params = {}) => {
  const messageId = ++id;
  ws.send(JSON.stringify({ id: messageId, method, params }));
  return new Promise((resolve, reject) => pending.set(messageId, { resolve, reject }));
};
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.method === 'Runtime.consoleAPICalled') console.log('[page]', ...msg.params.args.map((a) => a.value ?? a.description));
  if (msg.method === 'Runtime.exceptionThrown')
    console.log('[page error]', msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
  if (!msg.id || !pending.has(msg.id)) return;
  const { resolve, reject } = pending.get(msg.id);
  pending.delete(msg.id);
  if (msg.error) reject(new Error(JSON.stringify(msg.error)));
  else resolve(msg.result);
});

async function evaluate(expression) {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text);
  return res.result.value;
}

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await send('Page.addScriptToEvaluateOnNewDocument', { source: VIRTUAL_CLOCK });
await send('Page.navigate', { url: opt.url });
for (let i = 0; i < 100; i++) {
  if (await evaluate('!!(window.__app && window.__app.renderer)').catch(() => false)) break;
  await sleep(150);
}

const film = opt.cut === 'one-more' || opt.cut === 'one-more-steam';
if (opt.audio) {
  const wav = await evaluate(
    `(async () => { const m = await import('/scripts/marketing/${film ? 'one-more-score' : 'score'}.ts'); return m.renderScore(${
      JSON.stringify(opt.cut)
    }); })()`,
  );
  writeFileSync(opt.audio, Buffer.from(wav, 'base64'));
  console.log(`wrote ${opt.audio}`);
  chrome.kill('SIGKILL');
  process.exit(0);
}

if (opt.poster) {
  if (opt.poster === 'logo') await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  await evaluate(
    `(async () => { const d = await import('/scripts/marketing/director.ts'); await d.poster(${
      JSON.stringify(opt.poster)
    }, ${opt.clean}); await new Promise((r) => setTimeout(r, 300)); })()`,
  );
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(opt.out, Buffer.from(shot.data, 'base64'));
  console.log(`wrote ${opt.out}`);
  chrome.kill('SIGKILL');
  process.exit(0);
}

const duration = await evaluate(`(async () => {
  const d = await import('/scripts/marketing/${film ? 'one-more' : 'director'}.ts');
  return d.install(${JSON.stringify({ cut: opt.cut, clean: opt.clean, fps: FPS })});
})()`);

if (opt.at) {
  mkdirSync(OUT, { recursive: true });
  for (const t of opt.at.split(',').map(Number)) {
    await evaluate(`window.__director.seek(${t - 8 / FPS})`);
    for (let k = 0; k < 8; k++) await evaluate(`window.__vt.step(${1000 / FPS})`);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(`${OUT}/at-${t.toFixed(2)}.png`, Buffer.from(shot.data, 'base64'));
  }
  console.log(`wrote ${opt.at.split(',').length} samples to ${OUT}`);
  chrome.kill('SIGKILL');
  process.exit(0);
}

const from = Number(opt.from);
const to = Math.min(duration, opt.to ? Number(opt.to) : duration);
const every = Number(opt.every);
const total = Math.round(to * FPS);
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
await evaluate(`window.__director.seek(${from})`);

const t0 = Date.now();
let written = 0;
for (let f = Math.round(from * FPS); f < total; f++) {
  await evaluate(`window.__vt.step(${1000 / FPS})`);
  if ((f - Math.round(from * FPS)) % every) continue;
  const shot = await send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
  writeFileSync(`${OUT}/${String(f).padStart(5, '0')}.png`, Buffer.from(shot.data, 'base64'));
  written++;
  if (written % 60 === 0)
    console.log(`${(f / FPS).toFixed(1)}s / ${to.toFixed(1)}s  (${((Date.now() - t0) / written).toFixed(0)} ms/frame)`);
}

console.log(`captured ${written} frames to ${OUT} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
chrome.kill('SIGKILL');
ws.close();
process.exit(0);
