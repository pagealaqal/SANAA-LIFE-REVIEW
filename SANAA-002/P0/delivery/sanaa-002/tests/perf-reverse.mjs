#!/usr/bin/env node
// SANAA-002 P0 automated comparison test. Node >= 22; no npm dependencies.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const testsDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(testsDir, '..');
const outDir = path.join(testsDir, 'results');
fs.mkdirSync(outDir, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const WIDTH = 800, HEIGHT = 600;
const EXPECTED = 'e660fe706a63dae22daafb607279f802387a1a5a540a5a8e32a5492716409f58';
const hash = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const checks = [];
const result = { startedAt: new Date().toISOString(), viewport: { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 }, checks };
function check(name, pass, details = undefined) {
  checks.push({ name, pass: !!pass, ...(details === undefined ? {} : { details }) });
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (details === undefined || pass ? '' : ' :: ' + JSON.stringify(details).slice(0, 1200)));
  return !!pass;
}
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function run(cmd, args) { try { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } }

const server = http.createServer((req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost');
    if (u.pathname === '/favicon.ico') { res.writeHead(204); res.end(); return; }
    let file = null;
    if (u.pathname === '/blank') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<!doctype html><title>compare</title>'); return; }
    if (u.pathname === '/original/index.html') file = path.join(root, 'backup/old-sanaa-original.html');
    else if (u.pathname === '/missing/index.html') file = path.join(root, 'dev/index.html');
    else if (u.pathname.startsWith('/dev/')) {
      const base = path.join(root, 'dev');
      const candidate = path.resolve(base, '.' + decodeURIComponent(u.pathname.slice(4)));
      if (candidate.startsWith(base + path.sep)) file = candidate;
    }
    if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end('not found'); return; }
    const type = file.endsWith('.html') ? 'text/html; charset=utf-8' : file.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});

// Test-only instrumentation. Both pages receive exactly the same clock and frame sequence.
function instrumentation() {
  const nativeRAF = window.requestAnimationFrame.bind(window);
  const realNow = performance.now.bind(performance);
  let clock = 1000, seq = 0, scheduled = false;
  let pending = new Map();
  let frames = 0, stopAt = 1, rendered = false, draws = 0, triangles = 0;
  let samples = [];
  let lastPixels = null;
  performance.now = () => clock;

  const P = WebGL2RenderingContext.prototype;
  const clear = P.clear, draw = P.drawElements;
  P.clear = function (mask) {
    if (mask === (this.COLOR_BUFFER_BIT | this.DEPTH_BUFFER_BIT)) rendered = true;
    return clear.call(this, mask);
  };
  P.drawElements = function (mode, count, type, offset) {
    draws++;
    if (mode === this.TRIANGLES) triangles += count / 3;
    return draw.call(this, mode, count, type, offset);
  };

  function batch() {
    if (!pending.size) return;
    const current = pending;
    pending = new Map();
    rendered = false; draws = 0; triangles = 0;
    const start = realNow();
    for (const cb of current.values()) {
      try { cb(clock); } catch (e) { setTimeout(() => { throw e; }, 0); }
    }
    const end = realNow();
    if (rendered) {
      frames++;
      samples.push({ start, end, duration: end - start, draws, triangles });
      if (samples.length > 200) samples.shift();
      clock += 1000 / 60;
    }
  }
  function schedule() {
    if (scheduled || frames >= stopAt || !pending.size) return;
    scheduled = true;
    nativeRAF(() => {
      scheduled = false;
      if (frames >= stopAt) return;
      batch();
      schedule();
    });
  }
  window.requestAnimationFrame = cb => {
    const id = ++seq;
    pending.set(id, cb);
    schedule();
    return id;
  };
  window.cancelAnimationFrame = id => pending.delete(id);
  function read() {
    const c = document.getElementById('gl-canvas');
    const gl = c.getContext('webgl2');
    const w = c.width, h = c.height;
    const a = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a);
    return { w, h, a };
  }
  function encode(a) {
    let s = '';
    for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768));
    return btoa(s);
  }
  window.__p0test = {
    realNow,
    get frames() { return frames; },
    get paused() { return frames >= stopAt; },
    resumeUntil(n) { samples = []; stopAt = n; schedule(); },
    step(n = 1) {
      for (let i = 0; i < n; i++) {
        let guard = 0;
        const target = frames + 1;
        while (frames < target && guard++ < 20) batch();
        if (frames < target) throw new Error('No rendered frame');
      }
      stopAt = frames;
      return frames;
    },
    pixels() { const p = read(); return { width: p.w, height: p.h, data: encode(p.a) }; },
    remember() { lastPixels = read().a; },
    changed() {
      const a = read().a;
      let n = 0;
      for (let i = 0; i < a.length; i += 4) if (a[i] !== lastPixels[i] || a[i + 1] !== lastPixels[i + 1] || a[i + 2] !== lastPixels[i + 2]) n++;
      return n;
    },
    info() { return { frames, samples: samples.slice(), paused: frames >= stopAt }; }
  };
}

let chrome, ws, profile;
const pending = new Map();
let cdpId = 0;
const listeners = new Set();

function send(method, params = {}, sessionId) {
  return new Promise((resolve, reject) => {
    const id = ++cdpId;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error('CDP timeout: ' + method)); }, 120000);
    pending.set(id, { resolve, reject, timer });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
}

async function newPage() {
  const { browserContextId } = await send('Target.createBrowserContext');
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const logs = [];
  const s = (m, p) => send(m, p, sessionId);
  const listener = m => {
    if (m.sessionId !== sessionId) return;
    const p = m.params;
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning', 'warn', 'assert'].includes(p.type)) {
      logs.push({ level: p.type === 'warning' || p.type === 'warn' ? 'warning' : 'error',
        text: p.args.map(a => a.value ?? a.description ?? a.type).join(' ') });
    } else if (m.method === 'Runtime.exceptionThrown') {
      logs.push({ level: 'error', text: p.exceptionDetails.exception?.description || p.exceptionDetails.text });
    } else if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(p.entry.level)) {
      logs.push({ level: p.entry.level, text: p.entry.text + (p.entry.url ? ' ' + p.entry.url : '') });
    }
  };
  listeners.add(listener);
  const ev = async (expression) => {
    const r = await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const fn = (f, ...args) => ev('(' + f.toString() + ')(...' + JSON.stringify(args) + ')');
  await s('Runtime.enable'); await s('Log.enable'); await s('Page.enable'); await s('Performance.enable');
  await s('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
  await s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await s('Page.addScriptToEvaluateOnNewDocument', { source: '(' + instrumentation.toString() + ')()' });
  return {
    s, ev, fn, logs,
    async wait(expression, timeout = 120000) {
      const t = Date.now();
      while (Date.now() - t < timeout) {
        try { if (await ev(expression)) return; } catch (e) {
          if (!/context|navigat|Cannot find/i.test(String(e))) throw e;
        }
        await sleep(50);
      }
      throw new Error('Timed out waiting for ' + expression + '\n' + JSON.stringify(logs));
    },
    async close() {
      listeners.delete(listener);
      await send('Target.disposeBrowserContext', { browserContextId });
    }
  };
}

function quantile(a, q) {
  if (!a.length) return null;
  const b = a.slice().sort((x, y) => x - y);
  return b[Math.min(b.length - 1, Math.max(0, Math.ceil(q * b.length) - 1))];
}
const round = n => n == null ? null : +n.toFixed(2);

async function load(page, url) {
  await page.s('Page.navigate', { url });
  await page.wait('!!(window.__SANAA_API && window.__p0test && __p0test.frames >= 1 && __p0test.paused)');
  return page.ev('__p0test.info().samples[0].end');
}

async function baseline(page, url, label) {
  const bootMs = await load(page, url);
  const initial = await page.ev('JSON.parse(JSON.stringify({stats:__SANAA_API.getStats(),audit:__SANAA_API.getAudit()}))');
  await page.ev('__p0test.resumeUntil(21)');
  await page.wait('__p0test.frames>=21 && __p0test.paused');
  const samples = (await page.ev('__p0test.info()')).samples;
  const intervals = [];
  for (let i = 1; i < samples.length; i++) intervals.push(samples[i].start - samples[i - 1].start);
  const durations = samples.map(x => x.duration);
  const elapsed = samples[samples.length - 1].start - samples[0].start;
  const performanceData = {
    measuredFrames: samples.length,
    fps: round(intervals.length * 1000 / elapsed),
    frameIntervalMs: {
      mean: round(intervals.reduce((a, b) => a + b, 0) / intervals.length),
      p50: round(quantile(intervals, .5)), p95: round(quantile(intervals, .95)), p99: round(quantile(intervals, .99))
    },
    renderCallbackMs: {
      mean: round(durations.reduce((a, b) => a + b, 0) / durations.length),
      p50: round(quantile(durations, .5)), p95: round(quantile(durations, .95))
    },
    intervalsOver50ms: intervals.filter(x => x > 50).length,
    intervalsOver200ms: intervals.filter(x => x > 200).length,
    lastFrameDrawElements: samples[samples.length - 1].draws,
    lastFrameTriangles: samples[samples.length - 1].triangles
  };
  const simulated = await page.ev('JSON.parse(JSON.stringify({stats:__SANAA_API.getStats(),audit:__SANAA_API.getAudit()}))');

  await page.s('HeapProfiler.collectGarbage');
  const metrics = Object.fromEntries((await page.s('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  const pm = await page.ev('performance.memory ? {usedJSHeapSize:performance.memory.usedJSHeapSize,totalJSHeapSize:performance.memory.totalJSHeapSize,jsHeapSizeLimit:performance.memory.jsHeapSizeLimit} : null');
  const mb = n => n == null ? null : round(n / 1048576);
  const memory = {
    performanceMemoryMiB: pm ? { usedJSHeapSize: mb(pm.usedJSHeapSize), totalJSHeapSize: mb(pm.totalJSHeapSize), jsHeapSizeLimit: mb(pm.jsHeapSizeLimit) } : null,
    cdpMiB: { JSHeapUsedSize: mb(metrics.JSHeapUsedSize), JSHeapTotalSize: mb(metrics.JSHeapTotalSize) },
    cdpDOM: { Documents: metrics.Documents, Nodes: metrics.Nodes, JSEventListeners: metrics.JSEventListeners }
  };
  const webgl = await page.fn(() => {
    const gl = document.getElementById('gl-canvas').getContext('webgl2');
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      version: gl.getParameter(gl.VERSION),
      canvas: [gl.drawingBufferWidth, gl.drawingBufferHeight]
    };
  });
  await page.wait("document.getElementById('loading-overlay').classList.contains('is-hidden')");
  await sleep(700);
  console.log(label + ': boot ' + round(bootMs) + ' ms, ' + performanceData.fps + ' FPS');
  return { bootMs: round(bootMs), initial, simulated, performance: performanceData, memory, webgl };
}

const views = [
  { name: 'hero-day', preset: 'hero', hour: 9.5 },
  { name: 'wall-night', preset: 'wall', hour: 22 },
  { name: 'gate-close', cam: [0.08, 0.24, 70, [0, 5, 42]], hour: 17.6 }
];

async function capture(page, view, label) {
  await page.fn(v => {
    if (v.preset) __SANAA_API.setPreset(v.preset);
    else __SANAA_API.setCam(...v.cam);
    __SANAA_API.setHour(v.hour);
    __p0test.step(1);
  }, view);
  await sleep(250);
  const raw = await page.ev('__p0test.pixels()');
  const shot = await page.s('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const file = path.join(outDir, label + '-' + view.name + '.png');
  fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
  return { width: raw.width, height: raw.height, pixels: Buffer.from(raw.data, 'base64'), png: shot.data, file };
}

async function decodePNG(page, data) {
  const r = await page.fn(async data => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + data;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const a = ctx.getImageData(0, 0, c.width, c.height).data;
    let s = '';
    for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768));
    return { width: c.width, height: c.height, data: btoa(s) };
  }, data);
  return { width: r.width, height: r.height, pixels: Buffer.from(r.data, 'base64') };
}

function compare(a, b) {
  if (a.width !== b.width || a.height !== b.height) return { differentSize: true, diffPercent: 100 };
  let different = 0, over = 0, max = 0, sum = 0;
  const colors = new Set();
  for (let i = 0; i < a.pixels.length; i += 4) {
    const dr = Math.abs(a.pixels[i] - b.pixels[i]);
    const dg = Math.abs(a.pixels[i + 1] - b.pixels[i + 1]);
    const db = Math.abs(a.pixels[i + 2] - b.pixels[i + 2]);
    const d = Math.max(dr, dg, db);
    if (d) different++;
    if (d > 2) over++;
    if (d > max) max = d;
    sum += dr + dg + db;
    if (i % 256 === 0 && colors.size < 1000) colors.add((a.pixels[i] << 16) | (a.pixels[i + 1] << 8) | a.pixels[i + 2]);
  }
  const total = a.width * a.height;
  return { width: a.width, height: a.height, totalPixels: total, differentPixels: different,
    diffPercent: +(different * 100 / total).toFixed(6), pixelsOver2: over, maxChannelDiff: max,
    meanAbsoluteChannelDiff: +(sum / (total * 3)).toFixed(6), sampledColors: colors.size };
}

async function main() {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const chromeBin = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
  if (!chromeBin) throw new Error('Chrome not found; set CHROME_PATH');
  profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sanaa-p0-chrome-'));
  const flags = ['--headless=new', '--use-gl=angle', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader', '--enable-precise-memory-info', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-background-networking', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'];
  if (process.platform === 'linux') flags.unshift('--no-sandbox');
  const cpus = os.cpus();
  result.machine = {
    platform: os.platform(), os: fs.existsSync('/etc/os-release') ? (fs.readFileSync('/etc/os-release', 'utf8').match(/^PRETTY_NAME="?([^"\n]+)/m) || [])[1] : os.type(),
    kernel: os.release(), arch: os.arch(), cpu: cpus[0]?.model, logicalCPUs: cpus.length,
    totalMemoryGiB: round(os.totalmem() / 1024 ** 3), node: process.version,
    browser: run(chromeBin, ['--version']), headless: true,
    rendering: 'ANGLE/SwiftShader software WebGL', realDeviceTest: false,
    chromeFlags: flags.filter(f => !f.startsWith('--user-data-dir'))
  };

  check('backup SHA-256 matches original', hash(path.join(root, 'backup/old-sanaa-original.html')) === EXPECTED);
  const source = path.resolve(root, '../base.html');
  if (fs.existsSync(source)) check('workspace original unchanged', hash(source) === EXPECTED);

  const originalBytes = fs.readFileSync(path.join(root, 'backup/old-sanaa-original.html'), 'utf8');
  const devBytes = fs.readFileSync(path.join(root, 'dev/index.html'), 'utf8');
  const stripped = devBytes.split(String.fromCharCode(10)).filter(l => !l.includes('[SANAA-PATCH ')).join(String.fromCharCode(10));
  check('dev HTML differs only by tagged additive patch lines', stripped === originalBytes);
  const legacy = s => {
    const a = s.indexOf('window.__SANAA_API = {');
    return s.slice(a, s.indexOf('let crossSignalPhase', a));
  };
  check('existing window.__SANAA_API source unchanged', legacy(originalBytes) === legacy(devBytes));

  chrome = spawn(chromeBin, flags, { stdio: 'ignore' });
  let port;
  for (let i = 0; i < 100; i++) {
    const f = path.join(profile, 'DevToolsActivePort');
    if (fs.existsSync(f)) { port = fs.readFileSync(f, 'utf8').split(String.fromCharCode(10))[0]; if (port) break; }
    await sleep(100);
  }
  if (!port) throw new Error('Chrome did not start');
  const version = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json();
  ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id); clearTimeout(p.timer);
      m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
    } else for (const l of listeners) l(m);
  };

  const captures = { original: {}, dev: {}, noopOriginal: {}, noopDev: {} };
  // Warm up the browser once so the first measured page does not bear the entire cold start.

  const warm=await newPage();
  await load(warm,base+'/original/index.html');
  await warm.close();
  const out={machine:result.machine,order:['dev','original']};
  for(const label of out.order){
    const p=await newPage();
    const b=await baseline(p,base+'/'+label+'/index.html',label);
    out[label]={bootMs:b.bootMs,performance:b.performance,memory:b.memory,logs:p.logs};
    if(p.logs.some(l=>l.level==='error')) process.exitCode=1;
    await p.close();
  }
  fs.writeFileSync(path.join(outDir,'perf-reverse.json'),JSON.stringify(out,null,2)+'\n');
  console.log(JSON.stringify(out,null,2));
}
const finish=async()=>{try{if(ws)ws.close();}catch{};if(chrome)chrome.kill('SIGTERM');server.close();};
main().then(async()=>{await finish();await sleep(500);if(profile)fs.rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:200});process.exit(process.exitCode||0);}).catch(async e=>{console.error(e);await finish();process.exit(1);});
