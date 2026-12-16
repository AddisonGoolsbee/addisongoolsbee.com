import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";

const n = Number(process.argv[2] ?? 100000);
const idleMin = Number(process.argv[3] ?? 3);
const port = Number(process.env.PLAYWRIGHT_PORT ?? 5230) + 3;
const base = `http://127.0.0.1:${port}`;

const server = spawn("vite", ["--config", "vite.test.config.ts", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { stdio: ["ignore", "pipe", "inherit"] });
console.log("vite pid", server.pid);
process.on("SIGTERM", () => {
  server.kill();
  process.exit(143);
});
await new Promise((resolve) => server.stdout.on("data", (d) => String(d).includes("Local") && resolve()));
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROME_PATH,
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});

const stats = (a) => {
  const s = [...a].sort((x, y) => x - y);
  const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0;
  return { frames: s.length, mean: +(s.reduce((x, y) => x + y, 0) / (s.length || 1)).toFixed(2), p50: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), max: +q(1).toFixed(1) };
};

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on("pageerror", (e) => console.log(`pageerror ${e.message}`));
  await page.addInitScript((n) => {
    localStorage.setItem("high-fives", String(n));
    localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
    window.__frames = [];
    let last = 0;
    const loop = (t) => {
      if (last) window.__frames.push(t - last);
      last = t;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }, n);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  await page.goto(base, { timeout: 120_000 });
  await page.waitForSelector("[data-testid=plant][data-entering='0']", { state: "attached", timeout: 60_000 });
  await page.waitForTimeout(2000);

  const keys = await page.evaluate(() => {
    const out = [];
    for (let k = 1; k < 400; k++) if (window.__plant.point("leaf", k)) out.push(k);
    return out;
  });
  console.log("clickable leaves", keys.length);

  const phase = async (label, body, profile = false) => {
    await page.evaluate(() => (window.__frames = []));
    if (profile) {
      await cdp.send("Profiler.enable");
      await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
      await cdp.send("Profiler.start");
    }
    const m0 = await metrics();
    const t0 = Date.now();
    await body();
    const m1 = await metrics();
    if (profile) {
      const { profile: prof } = await cdp.send("Profiler.stop");
      const self = new Map();
      const dt = new Map();
      for (let i = 0; i < prof.samples.length; i++) dt.set(prof.samples[i], (dt.get(prof.samples[i]) ?? 0) + (prof.timeDeltas[i] ?? 0));
      for (const node of prof.nodes) {
        const f = node.callFrame;
        const key = `${f.functionName || "(anon)"} ${f.url.split("/").pop()}:${f.lineNumber + 1}`;
        self.set(key, (self.get(key) ?? 0) + (dt.get(node.id) ?? 0) / 1000);
      }
      console.log(label, "top self ms", JSON.stringify([...self].sort((a, b) => b[1] - a[1]).slice(0, 18).map(([k, v]) => [k, +v.toFixed(0)])));
    }
    const frames = await page.evaluate(() => window.__frames);
    const s = stats(frames);
    const secs = (Date.now() - t0) / 1000;
    const out = {
      label,
      ...s,
      scriptMsPerFrame: +(((m1.ScriptDuration - m0.ScriptDuration) * 1000) / (s.frames || 1)).toFixed(2),
      taskMsPerSec: +(((m1.TaskDuration - m0.TaskDuration) * 1000) / secs).toFixed(1),
      layouts: m1.LayoutCount - m0.LayoutCount,
      listeners: m1.JSEventListeners,
      nodes: m1.Nodes,
      heapMB: +(m1.JSHeapUsedSize / 1e6).toFixed(1),
    };
    console.log(JSON.stringify(out));
    return out;
  };
  const clicks = (count) => async () => {
    for (let i = 0; i < count; i++) {
      const p = await page.evaluate((k) => window.__plant.point("leaf", k), keys[i % keys.length]);
      if (p) await page.mouse.click(p[0], p[1]);
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(500);
  };
  const scroll = async () => {
    await page.mouse.move(1300, 500);
    for (let i = 0; i < 90; i++) {
      await page.mouse.wheel(0, -40);
      await page.waitForTimeout(16);
    }
    for (let i = 0; i < 90; i++) {
      await page.mouse.wheel(0, 40);
      await page.waitForTimeout(16);
    }
    await page.waitForTimeout(400);
  };

  await phase("idle-fresh", () => page.waitForTimeout(3000));
  await phase("clicks-fresh-30", clicks(30), true);
  await phase("scroll-fresh", scroll, !!process.env.PROFILE_SCROLL);
  await phase("clicks-more-120", clicks(120));
  await phase("clicks-after-150", clicks(30));
  await phase(`idle-${idleMin}min`, () => page.waitForTimeout(idleMin * 60_000));
  await phase("clicks-after-idle-30", clicks(30));
  await phase("scroll-after", scroll);
} finally {
  await browser.close();
  server.kill();
}
