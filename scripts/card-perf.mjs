import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import { build, preview } from "vite";

const out = resolve(process.argv[2] ?? "/tmp/card-perf");
const minutes = Number(process.env.MINUTES ?? 3);
mkdirSync(out, { recursive: true });
const port = Number(process.env.PLAYWRIGHT_PORT ?? 5260) + 3;
const n = Number(process.env.TIER ?? 25600);
const ladder = [25, 100, 400, 1600, 6400, 25600, 102400, 409600].filter((r) => r <= n).map((r) => `high-five-${r}`);

await build({ configFile: "vite.config.ts", logLevel: "error", build: { minify: false } });
const server = await preview({ configFile: "vite.config.ts", logLevel: "error", preview: { host: "127.0.0.1", port, strictPort: true } });
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const samples = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/highfives\.app\.csroom\.org/, (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: 1234 }), headers: { "access-control-allow-origin": "*" } }));
  await ctx.addInitScript(({ n, ladder }) => {
    if (localStorage.getItem("seeded")) return;
    localStorage.setItem("seeded", "1");
    localStorage.setItem("high-fives", String(n));
    localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: n >= 6400 ? ["auto-clapper"] : [], found: ladder, held: null }));
    if (n >= 6400) localStorage.setItem("high-fives-auto", "on");
    const frames = [];
    let last = 0;
    const tick = (t) => {
      if (last) frames.push(t - last);
      last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    window.__frames = () => frames.splice(0);
  }, { n, ladder });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log(`pageerror ${e.message}`));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Performance.enable");
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForSelector("[data-high-five]");
  await page.waitForTimeout(3000);
  const button = page.locator("[data-high-five]");
  const box = await button.boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  let prev = await metrics();
  await page.evaluate(() => window.__frames());
  const start = Date.now();
  let claps = 0;
  while (Date.now() - start < minutes * 60_000) {
    const windowEnd = Date.now() + 10_000;
    while (Date.now() < windowEnd) {
      await page.mouse.move(x + (claps % 7) - 3, y);
      await page.mouse.down();
      await page.mouse.up();
      claps++;
      await page.waitForTimeout(110);
    }
    const f = await page.evaluate(() => window.__frames());
    const m = await metrics();
    const sorted = [...f].sort((a, b) => a - b);
    const sample = {
      t: Math.round((Date.now() - start) / 1000),
      claps,
      frames: f.length,
      meanMs: +(f.reduce((a, b) => a + b, 0) / f.length).toFixed(1),
      p95Ms: +sorted[Math.floor(sorted.length * 0.95)].toFixed(1),
      over50: f.filter((d) => d > 50).length,
      nodes: m.Nodes,
      listeners: m.JSEventListeners,
      heapMB: +(m.JSHeapUsedSize / 1e6).toFixed(1),
      layouts: m.LayoutCount - prev.LayoutCount,
      layoutMs: Math.round((m.LayoutDuration - prev.LayoutDuration) * 1000),
      styles: m.RecalcStyleCount - prev.RecalcStyleCount,
      styleMs: Math.round((m.RecalcStyleDuration - prev.RecalcStyleDuration) * 1000),
      scriptMs: Math.round((m.ScriptDuration - prev.ScriptDuration) * 1000),
      taskMs: Math.round((m.TaskDuration - prev.TaskDuration) * 1000),
    };
    prev = m;
    samples.push(sample);
    console.log(JSON.stringify(sample));
  }
  const dom = await page.evaluate(() => ({
    card: document.querySelector("[data-testid=blurb]").querySelectorAll("*").length,
    body: document.body.querySelectorAll("*").length,
    canvases: document.querySelectorAll("canvas").length,
    mine: document.querySelector("[data-testid=my-high-fives]")?.textContent,
  }));
  console.log(JSON.stringify(dom));
  await browser.startTracing(page, { categories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "blink", "cc"] });
  const traceEnd = Date.now() + 8000;
  while (Date.now() < traceEnd) {
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(110);
  }
  const trace = JSON.parse((await browser.stopTracing()).toString());
  const main = trace.traceEvents.find((e) => e.name === "thread_name" && e.args?.name === "CrRendererMain")?.tid;
  const total = new Map();
  for (const e of trace.traceEvents) {
    if (e.ph !== "X" || !e.dur) continue;
    const k = `${e.tid === main ? "main" : "other"} ${e.name}`;
    total.set(k, (total.get(k) ?? 0) + e.dur / 1000);
  }
  console.log("trace totals (ms) over 8 s of clapping:");
  for (const [k, v] of [...total].sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log(`${v.toFixed(0).padStart(6)}  ${k}`);
  await cdp.send("Profiler.enable");
  await cdp.send("Profiler.start");
  const end = Date.now() + 8000;
  while (Date.now() < end) {
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(110);
  }
  const { profile } = await cdp.send("Profiler.stop");
  writeFileSync(`${out}/end.cpuprofile`, JSON.stringify(profile));
  const self = new Map();
  const byId = new Map(profile.nodes.map((nd) => [nd.id, nd]));
  const dt = profile.timeDeltas;
  profile.samples.forEach((id, i) => {
    const nd = byId.get(id);
    const k = `${nd.callFrame.functionName || "(anon)"} ${nd.callFrame.url.split("/").pop()}:${nd.callFrame.lineNumber}`;
    self.set(k, (self.get(k) ?? 0) + (dt[i] ?? 0) / 1000);
  });
  console.log("top self time (ms) over 8 s of clapping:");
  for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`${v.toFixed(0).padStart(6)}  ${k}`);
} finally {
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
}
writeFileSync(`${out}/samples.json`, JSON.stringify(samples, null, 1));
