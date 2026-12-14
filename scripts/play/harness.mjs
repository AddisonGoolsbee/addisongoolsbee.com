import { mkdirSync, writeFileSync, renameSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

export const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
export const DESKTOP = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function observer() {
  let frames = 0;
  const tick = () => {
    frames++;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  const seen = { lock: [], move: [0, 0], keys: 0 };
  document.addEventListener("pointerlockchange", () => seen.lock.push([performance.now() | 0, !!document.pointerLockElement]));
  document.addEventListener("mousemove", (e) => {
    if (document.pointerLockElement) {
      seen.move[0] += e.movementX;
      seen.move[1] += e.movementY;
    }
  });
  Object.defineProperty(window, "__ptObserved", { value: () => ({ frames, ...seen, locked: !!document.pointerLockElement }) });
}

function audioTap() {
  window.__ptAudio = { chunks: [], rate: 0, contexts: 0 };
  const Native = window.AudioContext;
  const connect = AudioNode.prototype.connect;
  const taps = new WeakMap();
  AudioNode.prototype.connect = function (dest, ...rest) {
    const r = connect.call(this, dest, ...rest);
    if (dest instanceof AudioDestinationNode && !taps.has(this)) {
      const proc = this.context.createScriptProcessor(4096, 1, 1);
      proc.onaudioprocess = (e) => {
        const l = e.inputBuffer.getChannelData(0);
        let peak = 0;
        let sq = 0;
        let zc = 0;
        for (let i = 0; i < l.length; i++) {
          peak = Math.max(peak, Math.abs(l[i]));
          sq += l[i] * l[i];
          if (i && (l[i] >= 0) !== (l[i - 1] >= 0)) zc++;
        }
        window.__ptAudio.chunks.push([performance.timeOrigin + performance.now() - (l.length / e.inputBuffer.sampleRate) * 1000, peak, Math.sqrt(sq / l.length), zc / l.length]);
      };
      connect.call(this, proc);
      connect.call(proc, dest);
      taps.set(this, proc);
      window.__ptAudio.rate = this.context.sampleRate;
    }
    return r;
  };
  window.AudioContext = class extends Native {
    constructor(o) {
      super(o);
      window.__ptAudio.contexts++;
    }
  };
}

const FULL = `${process.env.HOME}/packages/playtest-browsers`;

export async function launch() {
  const full = process.env.PT_CHROME !== "shell";
  return chromium.launch({
    executablePath: full ? `${FULL}/chrome-linux64/chrome` : process.env.PLAYWRIGHT_CHROME_PATH,
    env: full ? { ...process.env, LD_PRELOAD: `${FULL}/libstub.so` } : process.env,
    args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", `--autoplay-policy=${process.env.PT_AUTOPLAY === "gesture" ? "user-gesture-required" : "no-user-gesture-required"}`],
  });
}

export async function warm(browser, base, paths) {
  const ctx = await browser.newContext(DESKTOP);
  const page = await ctx.newPage();
  for (const p of paths) {
    await page.goto(base + p, { waitUntil: "load", timeout: 180_000 }).catch(() => {});
    await sleep(4000);
  }
  await ctx.close();
}

export async function session(browser, { name, out, base, device = DESKTOP, frameEvery = 1000, audio = false }, fn) {
  const dir = join(out, name);
  mkdirSync(join(dir, "frames"), { recursive: true });
  const ctx = await browser.newContext({ ...device, recordVideo: { dir, size: device.viewport } });
  await ctx.addInitScript(observer);
  if (audio) await ctx.addInitScript(audioTap);
  const page = await ctx.newPage();
  const t0 = Date.now();
  const t = () => +((Date.now() - t0) / 1000).toFixed(1);
  const log = { name, device: device.viewport, marks: [], console: [], errors: [], failed: [], http: [], urls: [], fps: [], storage: {} };
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") log.console.push({ t: t(), type: m.type(), text: m.text().slice(0, 600), at: m.location()?.url?.split("/src/")[1] });
  });
  page.on("pageerror", (e) => log.errors.push({ t: t(), text: String(e.stack ?? e).slice(0, 1200) }));
  page.on("requestfailed", (r) => {
    const f = r.failure()?.errorText ?? "";
    if (!f.includes("ERR_ABORTED")) log.failed.push({ t: t(), url: r.url(), err: f });
  });
  page.on("response", (r) => {
    if (r.status() >= 400) log.http.push({ t: t(), url: r.url(), status: r.status() });
  });
  page.on("framenavigated", (f) => {
    if (f === page.mainFrame()) log.urls.push({ t: t(), url: f.url().replace(base, "") });
  });
  let mouse = { x: device.viewport.width / 2, y: device.viewport.height / 2 };
  let running = true;
  let lastFrames = 0;
  let lastT = Date.now();
  const sampler = (async () => {
    let i = 0;
    while (running) {
      const started = Date.now();
      try {
        await page.screenshot({ path: join(dir, "frames", `f${String(Math.round((started - t0) / 1000)).padStart(4, "0")}.jpg`), type: "jpeg", quality: 50, timeout: 8000 });
        const o = await page.evaluate(() => window.__ptObserved?.()).catch(() => null);
        if (o) {
          const now = Date.now();
          const fps = o.frames >= lastFrames ? ((o.frames - lastFrames) * 1000) / (now - lastT) : null;
          if (fps !== null && i > 0) log.fps.push([t(), +fps.toFixed(1)]);
          lastFrames = o.frames;
          lastT = now;
        }
      } catch {}
      i++;
      await sleep(Math.max(0, frameEvery - (Date.now() - started)));
    }
  })();

  const h = {
    page,
    t,
    dir,
    W: device.viewport.width,
    H: device.viewport.height,
    sleep,
    mark(label, extra) {
      const e = { t: t(), label, ...(extra === undefined ? {} : { extra }) };
      log.marks.push(e);
      console.log(`[${name} ${e.t}s] ${label}${extra === undefined ? "" : " " + JSON.stringify(extra).slice(0, 300)}`);
    },
    async shot(label) {
      const p = join(dir, `s${String(Math.round(t())).padStart(4, "0")}-${label}.png`);
      await page.screenshot({ path: p, timeout: 15000 }).catch((e) => h.mark("shot failed " + label, String(e).slice(0, 100)));
      return p;
    },
    async goto(path) {
      h.mark("goto " + path);
      await page.goto(base + path, { waitUntil: "load", timeout: 120_000 });
    },
    async move(x, y, steps) {
      const d = Math.hypot(x - mouse.x, y - mouse.y);
      await page.mouse.move(x, y, { steps: steps ?? Math.max(4, Math.round(d / 12)) });
      mouse = { x, y };
    },
    async click(x, y, { hold = 90, steps } = {}) {
      await h.move(x, y, steps);
      await sleep(120);
      await page.mouse.down();
      await sleep(hold);
      await page.mouse.up();
    },
    async drag(x0, y0, x1, y1, { steps = 25, ms = 600 } = {}) {
      await h.move(x0, y0);
      await page.mouse.down();
      for (let i = 1; i <= steps; i++) {
        await page.mouse.move(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps);
        await sleep(ms / steps);
      }
      mouse = { x: x1, y: y1 };
      await page.mouse.up();
    },
    async look(dx, dy, { ms = 400, steps = 12 } = {}) {
      for (let i = 0; i < steps; i++) {
        mouse = { x: mouse.x + dx / steps, y: mouse.y + dy / steps };
        await page.mouse.move(mouse.x, mouse.y);
        await sleep(ms / steps);
      }
    },
    async recentre() {
      await page.mouse.move(device.viewport.width / 2, device.viewport.height / 2, { steps: 1 });
      mouse = { x: device.viewport.width / 2, y: device.viewport.height / 2 };
    },
    async hold(keys, ms) {
      keys = [].concat(keys);
      for (const k of keys) await page.keyboard.down(k);
      await sleep(ms);
      for (const k of keys.reverse()) await page.keyboard.up(k);
    },
    async press(key, n = 1, gap = 120) {
      for (let i = 0; i < n; i++) {
        await page.keyboard.down(key);
        await sleep(70);
        await page.keyboard.up(key);
        await sleep(gap);
      }
    },
    async type(text, delay = 110) {
      await page.keyboard.type(text, { delay });
    },
    async esc() {
      await page.keyboard.press("Escape");
      await page.evaluate(() => document.exitPointerLock());
      await sleep(400);
    },
    async tap(x, y) {
      await page.touchscreen.tap(x, y);
    },
    async swipe(x0, y0, x1, y1, ms = 400, steps = 12) {
      const cdp = await ctx.newCDPSession(page);
      const pt = (x, y) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(x0, y0) });
      for (let i = 1; i <= steps; i++) {
        await sleep(ms / steps);
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps) });
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await cdp.detach();
    },
    async touchHold(x, y, ms) {
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 2 }] });
      await sleep(ms);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await cdp.detach();
    },
    async wheel(dy, n = 1, gap = 60, dx = 0) {
      for (let i = 0; i < n; i++) {
        await page.mouse.wheel(dx, dy);
        await sleep(gap);
      }
    },
    async census(label = "census") {
      const items = await page.evaluate(() => {
        const out = [];
        for (const el of document.querySelectorAll("body *")) {
          const cs = getComputedStyle(el);
          const pointer = cs.cursor === "pointer" && (!el.parentElement || getComputedStyle(el.parentElement).cursor !== "pointer");
          const tag = el.tagName.toLowerCase();
          const role = el.getAttribute("role");
          if (!(pointer || tag === "a" || tag === "button" || tag === "input" || tag === "textarea" || role === "button" || role === "status" || el.dataset.testid)) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 2 || r.height < 2 || cs.visibility === "hidden" || cs.display === "none" || +cs.opacity === 0) continue;
          out.push({
            tag,
            id: el.dataset.testid ?? el.id ?? "",
            role,
            label: el.getAttribute("aria-label") ?? el.getAttribute("title") ?? "",
            text: (el.innerText ?? el.value ?? "").trim().replace(/\s+/g, " ").slice(0, 60),
            href: el.getAttribute("href") ?? "",
            cursor: cs.cursor,
            box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
          });
        }
        return out;
      });
      writeFileSync(join(dir, `${label}-${Math.round(t())}.json`), JSON.stringify(items, null, 1));
      return items;
    },
    async text() {
      return page.evaluate(() => document.body.innerText.replace(/\n{2,}/g, "\n").slice(0, 3000));
    },
    async storage() {
      return page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k).slice(0, 300)]))).catch(() => null);
    },
    async observed() {
      return page.evaluate(() => window.__ptObserved?.()).catch(() => null);
    },
    async sound(label) {
      const at = await page.evaluate(() => performance.timeOrigin + performance.now()).catch(() => null);
      log.sound = log.sound ?? [];
      log.sound.push({ label, at, t: t() });
    },
    async audioFlush() {
      const a = await page.evaluate(() => window.__ptAudio && { chunks: window.__ptAudio.chunks.splice(0), contexts: window.__ptAudio.contexts }).catch(() => null);
      if (!a) return;
      log.audioChunks = (log.audioChunks ?? []).concat(a.chunks);
      log.audioContexts = (log.audioContexts ?? []).concat(a.contexts);
    },
    async audioPeaks() {
      await h.audioFlush();
      const chunks = log.audioChunks ?? [];
      if (!log.sound) return null;
      const rows = log.sound.map((m, i) => {
        const end = log.sound[i + 1]?.at ?? Infinity;
        const peak = chunks.filter(([ts]) => ts >= m.at && ts < end).reduce((p, [, v]) => Math.max(p, v), 0);
        return { label: m.label, t: m.t, peak: +peak.toFixed(4), sound: peak > 0.002 };
      });
      log.soundRows = rows;
      return rows;
    },
    async fpsNow(ms = 2000) {
      const a = await h.observed();
      await sleep(ms);
      const b = await h.observed();
      return a && b ? +(((b.frames - a.frames) * 1000) / ms).toFixed(1) : null;
    },
  };

  let failure = null;
  try {
    log.storage.before = await h.storage();
    await fn(h);
  } catch (e) {
    failure = String(e.stack ?? e).slice(0, 1500);
    h.mark("SESSION THREW", failure);
    await h.shot("threw");
  }
  if (audio) await h.audioPeaks().catch((e) => h.mark("audio peaks failed", String(e).slice(0, 200)));
  log.storage.after = await h.storage();
  log.sessionStorageAfter = await page.evaluate(() => Object.keys(sessionStorage)).catch(() => null);
  running = false;
  await sampler;
  log.seconds = t();
  log.failure = failure;
  const fpsVals = log.fps.map((f) => f[1]).filter((v) => v > 0);
  fpsVals.sort((a, b) => a - b);
  log.fpsSummary = fpsVals.length ? { median: fpsVals[fpsVals.length >> 1], min: fpsVals[0], max: fpsVals.at(-1) } : null;
  const video = page.video();
  await ctx.close();
  if (video) {
    const p = await video.path();
    renameSync(p, join(dir, "video.webm"));
  }
  writeFileSync(join(dir, "log.json"), JSON.stringify(log, null, 1));
  console.log(`[${name}] done ${log.seconds}s, console ${log.console.length}, errors ${log.errors.length}, failed ${log.failed.length}, http ${log.http.length}, fps ${JSON.stringify(log.fpsSummary)}`);
  return log;
}
