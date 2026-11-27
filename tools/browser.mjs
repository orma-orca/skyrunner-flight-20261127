// Shared helper for the tools: serves game/ on a local port and drives headless Edge/Chrome over the
// DevTools protocol (Node standard library only).
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdtempSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('..', import.meta.url));
const root = resolve(here, 'game');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const BROWSERS = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
];

export async function waitFor(check, label, ms = 30000) {
  const start = Date.now();
  for (;;) {
    try {
      const value = await check();
      if (value) return value;
    } catch {
      // not ready yet
    }
    if (Date.now() - start > ms) throw new Error(`timed out waiting for ${label}`);
    await new Promise((done) => setTimeout(done, 200));
  }
}

/** Open the game in a headless browser; returns {origin, send, evaluate, key, screenshot, logs, close}. */
export async function openBrowser(width = 1280, height = 720) {
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    let file = resolve(join(root, normalize(decodeURIComponent(url.pathname))));
    if (url.pathname.endsWith('/')) file = join(file, 'index.html');
    if (!file.startsWith(root + sep) && file !== root) return response.writeHead(403).end();
    if (!existsSync(file) || !statSync(file).isFile()) return response.writeHead(404).end();
    response.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(response);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browserPath = process.env.BROWSER || BROWSERS.find((candidate) => existsSync(candidate));
  if (!browserPath) throw new Error('No Edge or Chrome found; set BROWSER=<path>');
  const debugPort = 9333 + Math.floor(Math.random() * 500);
  const browser = spawn(
    browserPath,
    [
      '--headless=new', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'skyrunner-'))}`, '--no-first-run',
      '--disable-extensions', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars',
      `--window-size=${width},${height}`, 'about:blank',
    ],
    { stdio: 'ignore' },
  );
  const tab = await waitFor(async () => (await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json()).find((entry) => entry.type === 'page'), 'the browser');
  const socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((done, fail) => {
    socket.onopen = done;
    socket.onerror = fail;
  });
  let counter = 0;
  const pending = new Map();
  const logs = [];
  socket.onmessage = (message) => {
    const data = JSON.parse(message.data);
    if (data.id && pending.has(data.id)) {
      pending.get(data.id)(data);
      pending.delete(data.id);
    } else if (data.method === 'Runtime.consoleAPICalled' || data.method === 'Runtime.exceptionThrown') {
      logs.push(JSON.stringify(data.params).slice(0, 500));
    }
  };
  const send = (method, params = {}) =>
    new Promise((done) => {
      counter += 1;
      pending.set(counter, done);
      socket.send(JSON.stringify({ id: counter, method, params }));
    });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  return {
    origin,
    send,
    logs,
    navigate: (path) => send('Page.navigate', { url: `${origin}/${path}` }),
    evaluate: async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value,
    key: (code, key, type) => send('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: 0 }),
    screenshot: async () => Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 })).result.data, 'base64'),
    close() {
      browser.kill();
      server.close();
    },
  };
}
