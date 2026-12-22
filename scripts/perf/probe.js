(() => {
  const w = window;
  if (w.__perf) return;
  const now = () => performance.now();
  const raf = w.requestAnimationFrame.bind(w);
  const caf = w.cancelAnimationFrame.bind(w);
  const rafBySource = new Map();
  const rafCost = new Map();
  let rafCalls = 0;
  const label = (fn) => {
    const s = String(fn);
    return (fn.name || "anon") + ":" + s.slice(0, 80).replace(/\s+/g, " ");
  };
  w.requestAnimationFrame = function (fn) {
    rafCalls++;
    const k = fn.__perfLabel ?? (fn.__perfLabel = label(fn));
    rafBySource.set(k, (rafBySource.get(k) ?? 0) + 1);
    return raf((t) => {
      const s = now();
      try {
        fn(t);
      } finally {
        rafCost.set(k, (rafCost.get(k) ?? 0) + now() - s);
      }
    });
  };
  w.cancelAnimationFrame = (id) => caf(id);

  const intervals = new Set();
  const si = w.setInterval.bind(w);
  const ci = w.clearInterval.bind(w);
  w.setInterval = function (fn, ms, ...rest) {
    const id = si(fn, ms, ...rest);
    intervals.add(id);
    return id;
  };
  w.clearInterval = (id) => {
    intervals.delete(id);
    ci(id);
  };
  let timeouts = 0;
  const st = w.setTimeout.bind(w);
  w.setTimeout = function (fn, ms, ...rest) {
    timeouts++;
    return st(fn, ms, ...rest);
  };

  const contexts = { webgl: 0, "2d": 0, bitmaprenderer: 0, other: 0 };
  const glCanvases = [];
  const glStacks = [];
  const gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    const had = this.__perfCtx;
    const ctx = gc.call(this, kind, ...rest);
    if (ctx && !had) {
      this.__perfCtx = true;
      const k = kind.startsWith("webgl") ? "webgl" : kind in contexts ? kind : "other";
      contexts[k]++;
      if (k === "webgl") {
        glCanvases.push(new WeakRef(this));
        glStacks.push(
          (new Error().stack ?? "")
            .split("\n")
            .slice(2, 7)
            .map((l) => l.trim().replace(/\(?https?:\/\/[^/]+\/assets\//, "").replace(/\)$/, ""))
            .join(" < "),
        );
      }
    }
    return ctx;
  };
  const ogc = w.OffscreenCanvas?.prototype.getContext;
  if (ogc)
    OffscreenCanvas.prototype.getContext = function (kind, ...rest) {
      const ctx = ogc.call(this, kind, ...rest);
      if (ctx && !this.__perfCtx) {
        this.__perfCtx = true;
        contexts[kind.startsWith("webgl") ? "webgl" : "other"]++;
      }
      return ctx;
    };

  let links = 0;
  for (const C of [w.WebGLRenderingContext, w.WebGL2RenderingContext]) {
    const lp = C?.prototype.linkProgram;
    if (lp)
      C.prototype.linkProgram = function (...a) {
        links++;
        return lp.apply(this, a);
      };
  }
  let audioContexts = 0;
  const AC = w.AudioContext;
  if (AC)
    w.AudioContext = class extends AC {
      constructor(...a) {
        super(...a);
        audioContexts++;
      }
    };

  const listeners = new Map();
  const ael = EventTarget.prototype.addEventListener;
  const rel = EventTarget.prototype.removeEventListener;
  const globalTarget = (t) => t === w || t === document || t === document.body || t === document.documentElement;
  const seen = new WeakMap();
  EventTarget.prototype.addEventListener = function (type, fn, opts) {
    if (fn && globalTarget(this)) {
      const capture = typeof opts === "boolean" ? opts : !!opts?.capture;
      let m = seen.get(this);
      if (!m) seen.set(this, (m = new Map()));
      const key = type + (capture ? "!" : "");
      let s = m.get(key);
      if (!s) m.set(key, (s = new Set()));
      if (!s.has(fn)) {
        s.add(fn);
        const name = (this === w ? "window." : "document.") + type;
        listeners.set(name, (listeners.get(name) ?? 0) + 1);
        if (opts && typeof opts === "object" && opts.signal) {
          const target = this;
          opts.signal.addEventListener("abort", () => {
            if (s.delete(fn)) listeners.set(name, listeners.get(name) - 1);
          });
        }
      }
    }
    return ael.call(this, type, fn, opts);
  };
  EventTarget.prototype.removeEventListener = function (type, fn, opts) {
    if (fn && globalTarget(this)) {
      const capture = typeof opts === "boolean" ? opts : !!opts?.capture;
      const s = seen.get(this)?.get(type + (capture ? "!" : ""));
      if (s?.delete(fn)) {
        const name = (this === w ? "window." : "document.") + type;
        listeners.set(name, listeners.get(name) - 1);
      }
    }
    return rel.call(this, type, fn, opts);
  };

  let longTotal = 0;
  let longCount = 0;
  let longMax = 0;
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        longTotal += e.duration;
        longCount++;
        longMax = Math.max(longMax, e.duration);
      }
    }).observe({ type: "longtask", buffered: true });
  } catch {}

  let frames = [];
  let last = 0;
  const sample = (t) => {
    if (last) frames.push(t - last);
    last = t;
    raf.call(w, sample);
  };
  raf.call(w, sample);

  let windowStart = now();
  let rafAt = 0;
  let timeoutsAt = 0;
  w.__perf = {
    reset() {
      frames = [];
      last = 0;
      longTotal = 0;
      longCount = 0;
      longMax = 0;
      rafBySource.clear();
      rafCost.clear();
      rafAt = rafCalls;
      timeoutsAt = timeouts;
      windowStart = now();
    },
    read() {
      const secs = (now() - windowStart) / 1000;
      const f = [...frames].sort((a, b) => a - b);
      const q = (p) => (f.length ? f[Math.min(f.length - 1, Math.floor(p * f.length))] : 0);
      const aliveGl = glCanvases.filter((r) => {
        const c = r.deref();
        return c && c.isConnected;
      }).length;
      const topRaf = [...rafBySource.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([k, n]) => [k, +(n / secs).toFixed(1), Math.round((rafCost.get(k) ?? 0) / secs)]);
      return {
        secs: +secs.toFixed(1),
        frames: f.length,
        fps: +(f.length / secs).toFixed(1),
        p50: +q(0.5).toFixed(1),
        p95: +q(0.95).toFixed(1),
        p99: +q(0.99).toFixed(1),
        max: +(f.at(-1) ?? 0).toFixed(1),
        janky: f.filter((d) => d > 34).length,
        longMs: Math.round(longTotal),
        longCount,
        longMax: Math.round(longMax),
        rafPerSec: +((rafCalls - rafAt) / secs).toFixed(1),
        timeoutsPerSec: +((timeouts - timeoutsAt) / secs).toFixed(1),
        intervals: intervals.size,
        contexts: { ...contexts },
        glAlive: aliveGl,
        audioContexts,
        programsLinked: links,
        canvases: document.querySelectorAll("canvas").length,
        nodes: document.getElementsByTagName("*").length,
        globalListeners: Object.fromEntries([...listeners.entries()].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])),
        globalListenerTotal: [...listeners.values()].reduce((a, b) => a + b, 0),
        topRaf,
        glStacks: [...glStacks],
      };
    },
  };
})();
