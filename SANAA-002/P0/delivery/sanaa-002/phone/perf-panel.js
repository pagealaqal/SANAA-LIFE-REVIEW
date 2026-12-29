/* SANAA phone performance panel — test builds only. Same script for original and dev. */
(() => {
  'use strict';
  const MAX = 120;
  let intervals = [], last = null, latest = null;
  let recording = null;
  let calls = 0, elements = 0, arrays = 0, triangles = 0, shadowCalls = 0;
  let inFrame = false, renderedMain = false;
  const P = WebGL2RenderingContext.prototype;

  function count(mode, n, instances, isElements) {
    calls++;
    if (isElements) elements++; else arrays++;
    if (mode === 4) triangles += n / 3 * instances;
  }
  const de = P.drawElements, da = P.drawArrays, dei = P.drawElementsInstanced, dai = P.drawArraysInstanced;
  P.drawElements = function (m, c, t, o) { count(m, c, 1, true); return de.apply(this, arguments); };
  P.drawArrays = function (m, f, c) { count(m, c, 1, false); return da.apply(this, arguments); };
  P.drawElementsInstanced = function (m, c, t, o, n) { count(m, c, n, true); return dei.apply(this, arguments); };
  P.drawArraysInstanced = function (m, f, c, n) { count(m, c, n, false); return dai.apply(this, arguments); };

  const clear = P.clear;
  let firstFrameMs = null;
  // The engine clears shadow depth at the beginning of the shadow pass, then
  // clears color and depth for the main pass. Preserve shadow counts across that clear.
  P.clear = (function (wrapped) {
    return function (mask) {
      if (mask === this.DEPTH_BUFFER_BIT) {
        calls = 0; elements = 0; arrays = 0; triangles = 0; shadowCalls = 0;
        inFrame = true;
        return clear.call(this, mask);
      }
      if (mask === (this.COLOR_BUFFER_BIT | this.DEPTH_BUFFER_BIT)) {
        if (!inFrame) { calls = 0; elements = 0; arrays = 0; triangles = 0; }
        shadowCalls = calls;
        inFrame = false;
        renderedMain = true;
      }
      return clear.call(this, mask);
    };
  })(P.clear);

  // Observe end of animation callbacks to close each measured frame.
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = function (cb) {
    return raf(function (ts) {
      renderedMain = false;
      try { return cb(ts); }
      finally {
        if (renderedMain) {
          const t = performance.now();
          if (firstFrameMs === null) firstFrameMs = t;
          if (last !== null) {
            const dt = t - last;
            intervals.push(dt);
            if (intervals.length > MAX) intervals.shift();
            if (recording && recording.active) recording.intervals.push(dt);
          }
          last = t;
          latest = { drawCalls: calls, drawElements: elements, drawArrays: arrays, triangles: Math.round(triangles),
            shadowDrawCalls: shadowCalls, mainDrawCalls: calls - shadowCalls };
          if (recording && recording.active) {
            recording.drawCalls.push(calls);
            recording.last = latest;
          }
        }
      }
    });
  };
  // Engine cancellation is not used by the original render loop; retain native cancellation.
  document.addEventListener('visibilitychange', () => { last = null; });

  function summarize(a) {
    if (!a.length) return { samples: 0, fps: null, mean: null, p50: null, p95: null, p99: null, over50: 0, over200: 0 };
    const b = a.slice().sort((x, y) => x - y);
    const sum = a.reduce((x, y) => x + y, 0);
    const q = f => b[Math.min(b.length - 1, Math.max(0, Math.ceil(f * b.length) - 1))];
    return { samples: a.length, fps: sum > 0 ? 1000 * a.length / sum : null, mean: sum / a.length,
      p50: q(.5), p95: q(.95), p99: q(.99), over50: a.filter(x => x > 50).length, over200: a.filter(x => x > 200).length };
  }
  const fmt = (v, d = 1) => v == null || !Number.isFinite(v) ? '—' : Number(v).toFixed(d);
  let renderer = null;
  function snapshot(final) {
    const c = document.getElementById('gl-canvas');
    if (c && !renderer) {
      const gl = c.getContext('webgl2');
      if (gl) {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        renderer = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      }
    }
    const m = performance.memory;
    const rec = final || recording;
    return {
      method: 'SANAA-PERF-1',
      build: window.__SANAA_PHONE_BUILD || 'unknown',
      recordedAt: new Date().toISOString(),
      bridgeVersion: window.SANAA ? window.SANAA.version : null,
      firstFrameMs,
      viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
      canvas: c ? { width: c.width, height: c.height } : null,
      userAgent: navigator.userAgent,
      hardwareConcurrency: navigator.hardwareConcurrency || null,
      deviceMemoryGiB: navigator.deviceMemory || null,
      renderer,
      live: summarize(intervals),
      recording: rec ? { active: rec.active, elapsedMs: (rec.end || performance.now()) - rec.start, ...summarize(rec.intervals) } : null,
      draws: latest,
      bridge: window.SANAA ? window.SANAA.perf.get() : null,
      memory: m ? { usedJSHeapSize: m.usedJSHeapSize, totalJSHeapSize: m.totalJSHeapSize } : null,
      stats: window.__SANAA_API ? Object.assign({}, window.__SANAA_API.getStats()) : null,
      sunHour: window.SANAA ? window.SANAA.world.getSunHour() : null,
      camera: window.SANAA ? window.SANAA.camera.get() : null
    };
  }

  function init() {
    const style = document.createElement('style');
    style.textContent = 
      '#sanaa-perf{position:fixed;z-index:1000;top:76px;left:6px;width:min(310px,calc(100vw - 12px));max-height:65vh;overflow:auto;box-sizing:border-box;padding:8px 10px;border-radius:10px;background:rgba(12,15,20,.88);color:#fff;font:12px/1.45 system-ui,sans-serif;direction:rtl;box-shadow:0 2px 10px #0006}' +
      '#sanaa-perf button{font:inherit;margin:3px 2px;padding:4px 7px;border:1px solid #777;border-radius:6px;background:#29303a;color:white;cursor:pointer}' +
      '#sanaa-perf .row{display:flex;justify-content:space-between;gap:8px}#sanaa-perf .val{direction:ltr;unicode-bidi:isolate;text-align:left}' +
      '#sanaa-perf textarea{width:100%;height:110px;box-sizing:border-box;direction:ltr;font:10px monospace}' +
      '#sanaa-perf.collapsed .body{display:none}';
    document.head.appendChild(style);
    const panel = document.createElement('section');
    panel.id = 'sanaa-perf';
    panel.setAttribute('aria-label', 'قياس الأداء');
    panel.innerHTML = '<div class="row"><strong>قياس أداء صنعاء — <span id="sp-build"></span></strong><button id="sp-toggle" type="button">إخفاء</button></div>' +
      '<div class="body"><div id="sp-values"></div>' +
      '<div><button type="button" id="sp-ref">تثبيت المشهد المرجعي</button><button type="button" id="sp-record">تسجيل 30 ثانية</button><button type="button" id="sp-export">عرض / حفظ النتيجة</button></div>' +
      '<div id="sp-status" role="status"></div><textarea id="sp-output" readonly hidden aria-label="نتيجة القياس"></textarea></div>';
    document.body.appendChild(panel);
    const $ = id => document.getElementById(id);
    $('sp-build').textContent = window.__SANAA_PHONE_BUILD === 'original' ? 'الأصل' : 'P0 تطوير';
    $('sp-toggle').onclick = () => {
      const c = panel.classList.toggle('collapsed');
      $('sp-toggle').textContent = c ? 'إظهار' : 'إخفاء';
    };
    $('sp-ref').onclick = () => {
      if (!window.__SANAA_API) return;
      __SANAA_API.setPreset('hero');
      __SANAA_API.setHour(9.5);
      $('sp-status').textContent = 'تم تثبيت الزاوية الرئيسية والساعة 9:30 صباحاً.';
    };
    let timer = null;
    function stop() {
      if (!recording || !recording.active) return;
      recording.active = false;
      recording.end = performance.now();
      clearTimeout(timer);
      $('sp-record').textContent = 'تسجيل 30 ثانية';
      const r = summarize(recording.intervals);
      $('sp-status').textContent = 'اكتمل التسجيل: ' + fmt(r.fps) + ' FPS، ‏p95 = ' + fmt(r.p95) + ' ms';
    }
    $('sp-record').onclick = () => {
      if (recording && recording.active) { stop(); return; }
      recording = { active: true, start: performance.now(), end: null, intervals: [], drawCalls: [], last: null };
      $('sp-record').textContent = 'إيقاف التسجيل';
      $('sp-status').textContent = 'جارٍ التسجيل…';
      timer = setTimeout(stop, 30000);
    };
    function exportData() {
      const data = snapshot();
      if (recording && recording.drawCalls.length) {
        data.recording.meanDrawCalls = recording.drawCalls.reduce((a, b) => a + b, 0) / recording.drawCalls.length;
      }
      return data;
    }
    $('sp-export').onclick = () => {
      const text = JSON.stringify(exportData(), null, 2);
      const out = $('sp-output');
      out.hidden = false; out.value = text;
      try {
        const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = 'sanaa-perf-' + (window.__SANAA_PHONE_BUILD || 'test') + '-' + Date.now() + '.json';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      } catch (e) { $('sp-status').textContent = 'انسخ النتيجة من الحقل أدناه.'; }
    };

    function row(k, v) {
      const d = document.createElement('div'); d.className = 'row';
      const a = document.createElement('span'), b = document.createElement('span');
      a.textContent = k; b.className = 'val'; b.textContent = v;
      d.append(a, b); return d;
    }
    let bridgeStarted = false;
    function refresh() {
      if (window.SANAA && !bridgeStarted) { window.SANAA.perf.enable(); bridgeStarted = true; }
      const s = snapshot();
      const l = s.live;
      const rows = [
        ['FPS', fmt(l.fps)],
        ['زمن الإطار', fmt(l.mean) + ' ms'],
        ['p50 / p95', fmt(l.p50) + ' / ' + fmt(l.p95) + ' ms'],
        ['نداءات الرسم / إطار', s.draws ? String(s.draws.drawCalls) : '—'],
        ['ظلال / رئيسي', s.draws ? s.draws.shadowDrawCalls + ' / ' + s.draws.mainDrawCalls : '—'],
        ['المثلثات / إطار', s.draws ? s.draws.triangles.toLocaleString('en-US') : '—'],
        ['ذاكرة JavaScript', s.memory ? fmt(s.memory.usedJSHeapSize / 1048576) + ' MiB' : 'غير متاحة في هذا المتصفح'],
        ['أول إطار', firstFrameMs == null ? '—' : fmt(firstFrameMs / 1000, 2) + ' s'],
        ['دقة العرض', s.canvas ? s.canvas.width + '×' + s.canvas.height + ' @' + fmt(devicePixelRatio, 2) : '—']
      ];
      $('sp-values').replaceChildren(...rows.map(r => row(r[0], r[1])));
    }
    window.addEventListener('sanaa:ready', () => {
      if (window.SANAA && !bridgeStarted) { window.SANAA.perf.enable(); bridgeStarted = true; }
    });
    refresh();
    setInterval(refresh, 500);
    Object.defineProperty(window, '__SANAA_PHONE_PERF', { value: Object.freeze({ snapshot: exportData }) });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
