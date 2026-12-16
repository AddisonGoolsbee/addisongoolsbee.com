import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const { SourceMapConsumer } = createRequire(import.meta.url)("./../node_modules/.pnpm/source-map-js@1.2.1/node_modules/source-map-js");
const maps = new Map();
function original(url, line, column) {
  const file = url.split("/").pop();
  if (!file.endsWith(".js")) return null;
  if (!maps.has(file)) {
    const path = `dist/assets/${file}.map`;
    maps.set(file, existsSync(path) ? new SourceMapConsumer(JSON.parse(readFileSync(path, "utf8"))) : null);
  }
  const m = maps.get(file);
  const p = m?.originalPositionFor({ line: line + 1, column });
  return p?.source ? `${p.name ?? "?"} ${p.source.replace(/^(\.\.\/)+/, "")}:${p.line}` : null;
}
import { chromium } from "@playwright/test";

const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 5290) + 2;
const OUT = process.env.OUT ?? "/tmp/clap-perf";
const RUNS = (process.env.RUNS ?? "idle,hand13,hand20,mash30,auto,hand13auto").split(",");
const SECONDS = Number(process.env.SECONDS ?? 6);
const COUNT = Number(process.env.COUNT ?? 7000);

const server = spawn("vite", ["preview", "--host", "127.0.0.1", "--port", String(PORT), "--strictPort"], { stdio: ["ignore", "pipe", "inherit"] });
await new Promise((ok) => server.stdout.on("data", (d) => String(d).includes(String(PORT)) && ok()));

const found = ["high-five-25", "high-five-100", "high-five-400", "high-five-1600", "high-five-6400"];
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const results = {};
try {
  for (const run of RUNS) {
    const rate = Number(run.match(/\d+/)?.[0] ?? 0);
    const auto = run.includes("auto");
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.route("https://highfives.app.csroom.org/**", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: '{"value":1234}' }));
    await ctx.addInitScript(
      ([n, found, auto]) => {
        localStorage.setItem("high-fives", String(n));
        localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
        localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["auto-clapper"], found, held: null }));
        if (auto) localStorage.setItem("high-fives-auto", "on");
        else localStorage.removeItem("high-fives-auto");
      },
      [COUNT, found, auto],
    );
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${PORT}/`);
    const button = page.getByRole("button", { name: "Clap", exact: true });
    await button.waitFor();
    await page.waitForTimeout(3000);
    await button.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1000);
    const box = await button.boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    if (process.env.DEBUG) await page.screenshot({ path: `${OUT}-${run}.png` });
    if (process.env.DEBUG) console.log(await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return `${e?.tagName} ${e?.className} ${e?.closest("[data-high-five]") ? "in-button" : "outside"}`; }, [x, y]), box);
    await page.evaluate(() => {
      const w = window;
      w.__perf = { frames: [], loaf: [], events: [], work: [] };
      let last = performance.now();
      let began = 0;
      w.__perf.after = new MessageChannel();
      w.__perf.after.port1.onmessage = () => w.__perf.work.push(performance.now() - began);
      w.__perf.after.port1.start();
      const tick = (t) => {
        w.__perf.frames.push(t - last);
        last = t;
        began = performance.now();
        w.__perf.after.port2.postMessage(null);
        w.__perf.raf = requestAnimationFrame(tick);
      };
      w.__perf.raf = requestAnimationFrame(tick);
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) w.__perf.loaf.push({ d: e.duration, block: e.blockingDuration, scripts: e.scripts.map((s) => ({ d: s.duration, src: `${s.sourceFunctionName || "?"} ${s.invoker}` })) });
      }).observe({ type: "long-animation-frame" });
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) if (e.name === "pointerdown") w.__perf.events.push({ d: e.duration, wait: e.processingStart - e.startTime, work: e.processingEnd - e.processingStart });
      }).observe({ type: "event", durationThreshold: 16 });
    });
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
    await cdp.send("Profiler.start");
    const start = Date.now();
    let presses = 0;
    if (rate) {
      const gap = 1000 / rate;
      while (Date.now() - start < SECONDS * 1000) {
        const due = start + presses * gap;
        const wait = due - Date.now();
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
        await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
        presses++;
      }
    } else await page.waitForTimeout(SECONDS * 1000);
    const { profile } = await cdp.send("Profiler.stop");
    const perf = await page.evaluate(() => (cancelAnimationFrame(window.__perf.raf), { ...window.__perf, after: null }));
    const mine = await page.evaluate(() => Number(localStorage.getItem("high-fives")));
    const self = new Map();
    const byId = new Map(profile.nodes.map((n) => [n.id, n]));
    const dt = profile.timeDeltas;
    profile.samples.forEach((id, i) => {
      const n = byId.get(id);
      const f = n.callFrame;
      const key = original(f.url, f.lineNumber, f.columnNumber) ?? `${f.functionName || "(anon)"} ${f.url.split("/").pop()}:${f.lineNumber}`;
      self.set(key, (self.get(key) ?? 0) + (dt[i] ?? 0) / 1000);
    });
    const parent = new Map();
    for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
    const keyOf = (n) => original(n.callFrame.url, n.callFrame.lineNumber, n.callFrame.columnNumber) ?? `${n.callFrame.functionName || "(anon)"} ${n.callFrame.url.split("/").pop()}:${n.callFrame.lineNumber}`;
    const total = new Map();
    profile.samples.forEach((id, i) => {
      const seen = new Set();
      for (let at = id; at !== undefined; at = parent.get(at)) seen.add(keyOf(byId.get(at)));
      for (const k of seen) total.set(k, (total.get(k) ?? 0) + (dt[i] ?? 0) / 1000);
    });
    const top = [...self.entries()].filter(([k]) => !k.startsWith("(idle)") && !k.startsWith("(program)")).sort((a, b) => b[1] - a[1]).slice(0, 25);
    const frames = perf.frames.slice(1).sort((a, b) => a - b);
    const q = (p) => frames[Math.min(frames.length - 1, Math.floor(p * frames.length))];
    const busy = [...self.entries()].filter(([k]) => !k.startsWith("(idle)")).reduce((s, [, v]) => s + v, 0);
    const idle = [...self.entries()].filter(([k]) => k.startsWith("(idle)")).reduce((s, [, v]) => s + v, 0);
    results[run] = {
      presses,
      workSamples: perf.work.length,
      counted: mine - COUNT,
      frames: frames.length,
      fps: (frames.length / SECONDS).toFixed(1),
      p50: q(0.5).toFixed(1),
      p95: q(0.95).toFixed(1),
      p99: q(0.99).toFixed(1),
      max: frames.at(-1).toFixed(1),
      over33: frames.filter((f) => f > 33.4).length,
      over50: frames.filter((f) => f > 50).length,
      workP50: [...perf.work].sort((a, b) => a - b)[Math.floor(perf.work.length / 2)].toFixed(1),
      workP95: [...perf.work].sort((a, b) => a - b)[Math.floor(perf.work.length * 0.95)].toFixed(1),
      workMax: Math.max(...perf.work).toFixed(1),
      mainBusyPct: ((100 * busy) / (busy + idle)).toFixed(1),
      longFrames: perf.loaf.length,
      slowPresses: perf.events.length,
      slowPressP95: perf.events.length ? perf.events.map((e) => e.d).sort((a, b) => a - b)[Math.floor(0.95 * perf.events.length)] : 0,
      topTotalMs: [...total.entries()].filter(([k]) => !/^\((root|idle|program)\)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${v.toFixed(0).padStart(6)} ${k}`),
      topSelfMs: top.map(([k, v]) => `${v.toFixed(0).padStart(6)} ${k}`),
      loafScripts: Object.entries(
        perf.loaf.flatMap((l) => l.scripts).reduce((m, s) => ((m[s.src] = (m[s.src] ?? 0) + s.d), m), {}),
      )
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([k, v]) => `${v.toFixed(0).padStart(6)} ${k}`),
    };
    console.log(run, JSON.stringify(results[run], null, 1));
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
}
writeFileSync(`${OUT}.json`, JSON.stringify(results, null, 1));
