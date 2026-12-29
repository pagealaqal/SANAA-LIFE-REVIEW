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

async function bridgeTests(page) {
  const basic = await page.fn(() => {
    const S = window.SANAA, w = S.world;
    const ups = { update: 0, draw: 0, shadow: 0 };
    const contexts = [];
    const offU = S.on('update', (dt, now) => { ups.update++; contexts.push({ dt, now }); });
    const offD = S.on('draw', () => { ups.draw++; });
    const offS = S.on('shadow', () => { ups.shadow++; });
    const before = __p0test.frames;
    __p0test.step(5);
    const advanced = __p0test.frames - before;
    const active = { ...ups };
    offU(); offD(); offS();
    __p0test.step(2);
    const afterRemoval = { ...ups };

    const suspicious = [], seen = new Set();
    function walk(o, p) {
      if (!o || (typeof o !== 'object' && typeof o !== 'function') || seen.has(o)) return;
      seen.add(o);
      if (o instanceof WebGL2RenderingContext || o instanceof WebGLProgram || o instanceof WebGLTexture || o instanceof HTMLCanvasElement) suspicious.push(p);
      for (const k of Object.keys(o)) {
        const value = o[k];
        if (['gl', 'state', 'vehicles', 'mU', 'vao', 'meshes'].includes(k) && value !== null && (typeof value === 'object' || typeof value === 'function')) suspicious.push(p + '.' + k);
        walk(o[k], p + '.' + k);
      }
    }
    walk(S, 'SANAA');
    walk(w.getLandmarks(), 'landmarks');
    walk(w.getTrafficRoutes(), 'routes');
    walk(S.camera.get(), 'camera');
    walk(S.traffic.listNear(0, 0, 5000), 'traffic');
    walk(S.peds.listNear(0, 0, 5000), 'peds');
    let mutationBlocked = false;
    const lm = w.getLandmarks()[0], titleBefore = lm.title;
    try { lm.title = 'changed'; } catch { }
    mutationBlocked = lm.title === titleBefore && w.getLandmarks()[0].title === titleBefore && Object.isFrozen(lm);
    return {
      version: S.version, apiLevel: S.apiLevel, frozen: Object.isFrozen(S),
      capabilities: S.getCapabilities(), active, advanced, afterRemoval, contexts, suspicious, mutationBlocked,
      counts: { landmarks: w.getLandmarks().length, roads: w.getRoadPoints().length, routes: w.getTrafficRoutes().length,
        wall: w.getWallLoop().length, bastions: w.getBastions().length, roundabouts: w.getRoundabouts().length, bridges: w.getBridges().length },
      queries: {
        inside: w.isInsideOldCity(0, 0), outside: w.isInsideOldCity(0, 100),
        road: w.distToRoad(0, 68.5), wall: w.distToWall(0, 42),
        poly: w.pointInPoly(1, 1, [[0, 0], [2, 0], [2, 2], [0, 2]]),
        ground: w.groundHeightAt(0, 60), channel: w.groundHeightAt(-176, 70),
        sailaBridge: w.groundHeightAt(-176, -10),
        overpassUpper: w.groundHeightAt(0, -380, 8.4), overpassLower: w.groundHeightAt(0, -380, 0)
      },
      factoryRemoved: typeof window.SanaaBridgeFactory === 'undefined',
      stats: w.getStats()
    };
  });
  result.bridge = basic;
  check('window.SANAA version 1.0.0 and apiLevel 1', basic.version === '1.0.0' && basic.apiLevel === 1 && basic.frozen);
  check('update/draw/shadow hooks fire once per frame', basic.advanced === 5 && basic.active.update === 5 && basic.active.draw === 5 && basic.active.shadow === 5, basic);
  check('unsubscribed hooks stop firing', equal(basic.active, basic.afterRemoval), basic.afterRemoval);
  check('public API and query results do not expose engine internals', basic.suspicious.length === 0 && basic.factoryRemoved, basic.suspicious);
  check('query snapshots are immutable', basic.mutationBlocked);
  const c = basic.counts;
  check('world query counts', c.landmarks === 22 && c.wall === 33 && c.bastions === 17 && c.roundabouts === 13 && c.bridges === 11 && c.roads > 0 && c.routes > 0, c);
  const q = basic.queries;
  check('geometry and ground queries', q.inside && !q.outside && q.road < .001 && q.wall < .001 && q.poly && q.channel < -3 && q.sailaBridge > 0 && q.overpassUpper > 8 && q.overpassLower < 1, q);
  check('bridge stats match legacy API', equal(basic.stats, result.dev.initial.stats));

  const cam = await page.fn(() => {
    __SANAA_API.setPins(true);
    const before = SANAA.camera.get();
    let denied = false;
    try { SANAA.camera.set({ yaw: 1 }); } catch { denied = true; }
    const events = [];
    const off = SANAA.on('mode:changed', e => events.push(e));
    SANAA.camera.setMode('play');
    const pinsHidden = document.getElementById('pins-layer').classList.contains('is-hidden');
    SANAA.camera.set({ yaw: .3, pitch: .3, dist: 20, target: [0, 2, 40] });
    const controlled = SANAA.camera.get();
    const inputs = [];
    const offInput = SANAA.on('input', e => inputs.push(e));
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', bubbles: true, cancelable: true }));
    const afterPlayKey = SANAA.camera.get().yaw;
    SANAA.camera.flyToLandmark('souq');
    let invalid = false;
    try { SANAA.camera.set({ yaw: NaN }); } catch { invalid = true; }
    SANAA.camera.setMode('explore');
    __p0test.step(1);
    const restored = SANAA.camera.get();
    const pinsRestored = !document.getElementById('pins-layer').classList.contains('is-hidden');
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', bubbles: true, cancelable: true }));
    const explored = SANAA.camera.get().yaw;
    off(); offInput();
    return { before, denied, pinsHidden, controlled, afterPlayKey, inputs, invalid, restored, pinsRestored, explored, events };
  });
  result.camera = cam;
  check('camera writes denied in explore mode and invalid input rejected', cam.denied && cam.invalid);
  check('play mode controls camera and hides pins', cam.pinsHidden && cam.controlled.mode === 'play' && cam.controlled.dist === 20 && cam.controlled.target[2] === 40);
  check('play mode captures game keyboard input', cam.afterPlayKey === cam.controlled.yaw && cam.inputs.length === 1);
  check('leaving play mode restores camera and pins', cam.restored.mode === 'explore' && cam.restored.yaw === cam.before.yaw && cam.restored.dist === cam.before.dist && equal(cam.restored.target, cam.before.target) && cam.pinsRestored && cam.events.length === 2, cam);
  check('explore mode retains original keyboard controls', Math.abs(cam.explored - (cam.before.yaw + .08)) < 1e-9);

  const entities = await page.fn(() => {
    SANAA.camera.setMode('play');
    const v = SANAA.traffic.listNear(0, 0, 5000).find(v => v.type === 'taxi');
    const p = SANAA.peds.listNear(0, 0, 5000)[0];
    const vc = SANAA.traffic.count(), pc = SANAA.peds.count();
    const vh = SANAA.traffic.detach(v.id), ph = SANAA.peds.detach(p.id);
    const removed = [SANAA.traffic.count(), SANAA.peds.count()];
    const va = SANAA.traffic.attach(vh), pa = SANAA.peds.attach(ph);
    const twice = SANAA.traffic.attach(vh);
    SANAA.camera.setMode('explore');
    let denied = false;
    try { SANAA.render.drawMesh(null, []); } catch { denied = true; }

    const order = [];
    const a = SANAA.on('update', () => order.push(2), { priority: 2 });
    const b = SANAA.onUpdate(() => order.push(1), { priority: 1 });
    __p0test.step(1); a(); b();

    __SANAA_API.setCam(0.08, .24, 45, [0, 4, 55]);
    __SANAA_API.setHour(9.5);
    __p0test.step(1);
    __p0test.remember();
    const mesh = SANAA.render.buildMesh(mb => mb.addBox(0, 0, 55, 4, 8, 4, 0, [0, 0, 1, 1], [1, 0, 0], 0, null, true));
    const person = SANAA.assets.getPersonParts('hero_youth_thobe_shawl');
    const vehicle = SANAA.assets.getVehicleSpec('taxi');
    let drawError = null, shadowCalls = 0;
    const offD = SANAA.on('draw', ctx => {
      try {
        ctx.render.drawMesh(mesh, SANAA.math.Mat4.identity());
        ctx.render.drawVehicle(vehicle, SANAA.math.Mat4.trs(6, 0, 55, 0, 1, 1, 1));
        const joints = {};
        for (const j of ['torso', 'head', 'armLUpper', 'armLFore', 'armRUpper', 'armRFore', 'legLUpper', 'legLLower', 'legRUpper', 'legRLower'])
          joints[j] = SANAA.math.Mat4.trs(-4, 1, 55, 0, 1, 1, 1);
        ctx.render.drawPerson(person, joints);
      } catch (e) { drawError = String(e); }
    });
    const offS = SANAA.on('shadow', ctx => {
      try { ctx.castShadow(mesh, SANAA.math.Mat4.identity()); shadowCalls++; }
      catch (e) { drawError = String(e); }
    });
    __p0test.step(1);
    offD(); offS();
    const changed = __p0test.changed();
    SANAA.render.disposeMesh(mesh);
    const gl = document.getElementById('gl-canvas').getContext('webgl2');
    return { vc, pc, removed, va, pa, twice, after: [SANAA.traffic.count(), SANAA.peds.count()], denied, order, drawError, shadowCalls, changed, glError: gl.getError() };
  });
  result.entitiesAndRendering = entities;
  check('vehicle and pedestrian detach/attach', entities.removed[0] === entities.vc - 1 && entities.removed[1] === entities.pc - 1 && entities.va && entities.pa && !entities.twice && entities.after[0] === entities.vc && entities.after[1] === entities.pc, entities);
  check('render calls outside draw hook are rejected', entities.denied);
  check('hook priority ordering', equal(entities.order, [1, 2]), entities.order);
  check('custom mesh, person, vehicle and shadow rendering', !entities.drawError && entities.shadowCalls === 1 && entities.changed > 0 && entities.glError === 0, entities);

  const collision = await page.fn(() => {
    const C = SANAA.collision;
    const started = __p0test.realNow();
    const info = C.prepare();
    const realBuildMs = +(__p0test.realNow() - started).toFixed(1);
    const b = SANAA.world.getBastions()[0];
    const ray = C.raycast2D(60, 55, 60, 25, 0.06);
    const gate = [];
    for (let z = 30; z <= 55; z += 1) gate.push({ z, blocked: C.isBlocked(0, z, 0.06) });
    return { info, realBuildMs, bastion: C.isBlocked(b.x, b.z, 0.06),
      circle: C.queryCircle(b.x, b.z, 1, 0.06), ray, gateBlocked: gate.filter(p => p.blocked) };
  });
  await page.s('HeapProfiler.collectGarbage');
  collision.memoryAfterBuildMiB = Object.fromEntries((await page.s('Performance.getMetrics')).metrics
    .filter(m => ['JSHeapUsedSize', 'JSHeapTotalSize'].includes(m.name))
    .map(m => [m.name, round(m.value / 1048576)]));
  result.collision = collision;
  check('lazy collision grid builds and detects walls', collision.info.occupied > 0 && collision.ray.hit && collision.circle.hit, collision);
  check('Bab Al-Yemen central gate passage is free in collision grid', collision.gateBlocked.length === 0, collision.gateBlocked);

  const logStart = page.logs.length;
  const failure = await page.fn(() => {
    let calls = 0;
    SANAA.on('update', () => { calls++; throw new Error('P0 intentional test error'); });
    const before = __p0test.frames;
    __p0test.step(5);
    return { calls, frames: __p0test.frames - before };
  });
  await sleep(100);
  const expectedLogs = page.logs.splice(logStart);
  result.expectedErrorIsolationLogs = expectedLogs;
  check('failing hook is isolated and disabled after 3 errors', failure.calls === 3 && failure.frames === 5 && expectedLogs.length >= 3 &&
    expectedLogs.every(l => l.text.includes('P0 intentional test error') || l.text.includes('disabled after 3 errors')), { failure, expectedLogs });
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
  const warm = await newPage();
  result.warmup = { page: 'original', bootMs: round(await load(warm, base + '/original/index.html')) };
  await warm.close();
  console.log('warmup complete: ' + result.warmup.bootMs + ' ms');

  const original = await newPage();
  result.original = await baseline(original, base + '/original/index.html', 'original');
  check('original has no SANAA bridge', await original.ev("typeof window.SANAA==='undefined'"));
  for (const v of views) captures.original[v.name] = await capture(original, v, 'original');
  captures.original.extra = await capture(original, views[0], 'original-next');
  result.original.logs = original.logs.slice();
  await original.close();

  const dev = await newPage();
  result.dev = await baseline(dev, base + '/dev/index.html', 'dev');
  for (const v of views) captures.dev[v.name] = await capture(dev, v, 'dev');
  const registered = await dev.fn(() => {
    window.__p0counts = { update: 0, draw: 0, shadow: 0 };
    window.__p0offs = ['update', 'draw', 'shadow'].map(k => SANAA.on(k, () => { if (k === 'update' || k === 'draw' || k === 'shadow') __p0counts[k]++; }));
    return true;
  });
  captures.dev.extra = await capture(dev, views[0], 'dev-noop-hooks');
  const noopCounts = await dev.ev('(() => { __p0offs.forEach(f => f()); delete window.__p0offs; const c = window.__p0counts; delete window.__p0counts; return c; })()');
  check('no-op hooks registered during visual comparison fired', registered && noopCounts.update === 1 && noopCounts.draw === 1 && noopCounts.shadow === 1, noopCounts);

  check('initial getStats identical', equal(result.original.initial.stats, result.dev.initial.stats));
  check('initial getAudit identical', equal(result.original.initial.audit, result.dev.initial.audit));
  check('getStats identical after 21 frames', equal(result.original.simulated.stats, result.dev.simulated.stats));
  check('getAudit identical after 21 frames', equal(result.original.simulated.audit, result.dev.simulated.audit), { original: result.original.simulated.audit, dev: result.dev.simulated.audit });
  const st = result.dev.initial.stats;
  check('city reference counts', st.buildings === 957 && st.towers === 17 && st.innerHouses === 233 && st.roundabouts === 13 && st.bridges === 11, st);

  const decoder = await newPage();
  await decoder.s('Page.navigate', { url: base + '/blank' });
  await decoder.wait("document.title==='compare'");

  result.images = [];
  const allViews = [...views, { name: 'extra', settings: views[0], noop: true }];
  for (const v of allViews) {
    const a = captures.original[v.name], b = captures.dev[v.name];
    const canvas = compare(a, b);
    const screenshot = compare(await decodePNG(decoder, a.png), await decodePNG(decoder, b.png));
    const name = v.noop ? 'hero-day-noop-hooks' : v.name;
    result.images.push({ view: name, settings: v.noop ? v.settings : v, canvas, screenshot,
      originalFile: path.relative(root, a.file), devFile: path.relative(root, b.file) });
    check('canvas pixels identical/near-identical: ' + name, canvas.diffPercent <= .1 && canvas.sampledColors > 10, canvas);
    check('page screenshot identical/near-identical: ' + name, screenshot.diffPercent <= .1, screenshot);
    console.log('  ' + name + ': canvas diff ' + canvas.diffPercent + '%, screenshot diff ' + screenshot.diffPercent + '%');
  }
  await decoder.close();

  result.dev.logsBeforeBridgeTests = dev.logs.slice();
  await bridgeTests(dev);
  result.dev.logs = dev.logs.slice();
  check('original: no console errors', !result.original.logs.some(l => l.level === 'error'), result.original.logs);
  check('dev: no console errors', !result.dev.logs.some(l => l.level === 'error'), result.dev.logs);
  await dev.close();

  const filePage = await newPage();
  const fileBoot = await load(filePage, pathToFileURL(path.join(root, 'dev/index.html')).href);
  check('dev works when opened directly via file://', await filePage.ev("!!window.SANAA && SANAA.version==='1.0.0'") && !filePage.logs.some(l => l.level === 'error'), filePage.logs);
  result.fileBootMs = round(fileBoot);
  await filePage.close();

  const missing = await newPage();
  await load(missing, base + '/missing/index.html');
  const fallback = await missing.fn(() => {
    __p0test.step(2);
    return { bridge: typeof window.SANAA !== 'undefined', buildings: __SANAA_API.getStats().buildings, frames: __p0test.frames };
  });
  await sleep(100);
  check('missing bridge script falls back to original behavior', !fallback.bridge && fallback.buildings === 957 && missing.logs.every(l => l.text.includes('/missing/js/sanaa-bridge.js')), { fallback, logs: missing.logs });
  result.fallback = { ...fallback, expectedLogs: missing.logs };
  await missing.close();

  result.phoneBuilds = {};
  for (const kind of ['original', 'dev']) {
    const p = await newPage();
    await p.s('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    const boot = await load(p, pathToFileURL(path.join(root, 'phone/sanaa-p0-' + kind + '-phone.html')).href);
    await p.wait("!!window.__SANAA_PHONE_PERF");
    await p.fn(() => {
      document.getElementById('sp-ref').click();
      document.getElementById('sp-record').click();
      __p0test.step(3);
    });
    const initial = await p.ev('__SANAA_PHONE_PERF.snapshot()');
    const engineCounts = await p.ev('__p0test.info().samples.at(-1)');
    let bridgeDisabled = null;
    if (kind === 'dev') {
      bridgeDisabled = await p.fn(() => {
        const before = SANAA.perf.get().enabled;
        SANAA.perf.disable();
        __p0test.step(1);
        const disabled = !SANAA.perf.get().enabled;
        SANAA.perf.enable();
        __p0test.step(2);
        return { before, disabled, after: SANAA.perf.get() };
      });
    }
    await p.ev("document.getElementById('sp-record').click()");
    await sleep(900);
    const ui = await p.ev("(() => {const e=document.getElementById('sanaa-perf'); const r=e.getBoundingClientRect(); return {text:e.innerText,left:r.left,right:r.right,top:r.top,bottom:r.bottom};})()");
    const shot = await p.s('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(outDir, 'phone-' + kind + '-emulated.png'), Buffer.from(shot.data, 'base64'));
    result.phoneBuilds[kind] = { emulatedMobileViewport: true, bootMs: round(boot), snapshot: initial, bridgeDisabled, ui, logs: p.logs.slice() };
    const drawOK = initial.draws && initial.draws.drawElements === engineCounts.draws && initial.draws.shadowDrawCalls > 0 && initial.draws.mainDrawCalls > 0;
    const bridgeOK = kind === 'original' ? initial.bridge === null :
      initial.bridge?.enabled && initial.bridge.drawCalls === initial.draws.drawCalls && initial.bridge.shadowDrawCalls === initial.draws.shadowDrawCalls &&
      bridgeDisabled.before && bridgeDisabled.disabled && bridgeDisabled.after.enabled;
    check('standalone phone performance build: ' + kind, drawOK && bridgeOK && initial.recording.samples === 3 &&
      ui.left >= 0 && ui.right <= 390 && !p.logs.some(l => l.level === 'error'), { initial, engineCounts, bridgeDisabled, ui, logs: p.logs });
    await p.close();
  }

  check('backup SHA-256 unchanged after tests', hash(path.join(root, 'backup/old-sanaa-original.html')) === EXPECTED);
  if (fs.existsSync(source)) check('workspace original unchanged after tests', hash(source) === EXPECTED);
}

async function cleanup() {
  try { if (ws) ws.close(); } catch {}
  if (chrome && chrome.exitCode === null) {
    const exited = new Promise(r => chrome.once('exit', r));
    chrome.kill('SIGTERM');
    await Promise.race([exited, sleep(2000)]);
    if (chrome.exitCode === null) chrome.kill('SIGKILL');
  }
  if (profile) try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }); } catch {}
  server.close();
}

try {
  await main();
} catch (e) {
  console.error(e);
  check('test runner completed', false, String(e.stack || e));
} finally {
  await cleanup();
  result.finishedAt = new Date().toISOString();
  result.summary = { total: checks.length, passed: checks.filter(c => c.pass).length, failed: checks.filter(c => !c.pass).length };
  fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(result, null, 2) + String.fromCharCode(10));
  console.log('Result: ' + JSON.stringify(result.summary));
  process.exit(result.summary.failed ? 1 : 0);
}
