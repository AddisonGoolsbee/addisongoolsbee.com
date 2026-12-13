#!/usr/bin/env node
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";

const [port = "4774", width = "1280", height = "800"] = process.argv.slice(2);
const base = `http://127.0.0.1:${port}`;
const server = spawn("vite", ["--config", "vite.test.config.ts", "--host", "127.0.0.1", "--port", port, "--strictPort"], { stdio: ["ignore", "pipe", "inherit"] });
console.log(`server pid ${server.pid}`);
await new Promise((resolve, reject) => {
  server.stdout.on("data", (d) => String(d).includes("Local") && resolve());
  server.on("exit", reject);
});
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });

const pct = (xs, p) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))];

try {
  const runs = [];
  for (let run = 0; run < 3; run++) {
    const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) }, deviceScaleFactor: 1 });
    const media = [];
    page.on("response", async (r) => {
      if (!r.url().includes("/project-media/")) return;
      const body = await r.body().catch(() => null);
      media.push({ path: new URL(r.url()).pathname, bytes: body?.length ?? 0 });
    });
    await page.addInitScript(() => {
      const w = window;
      w.__frames = [];
      let last = 0;
      const tick = (t) => {
        if (last && w.__recording) w.__frames.push(t - last);
        last = t;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.goto(`${base}/projects`);
    await page.waitForFunction(() => document.querySelector("[data-testid=projects]")?.getAttribute("data-ready") === "true", null, { timeout: 60_000 });
    await page.waitForFunction(() => document.querySelector("[data-testid=projects-canvas]")?.getAttribute("data-still") === "true", null, { timeout: 60_000 });
    const atRest = media.length;
    await page.evaluate(() => (window.__recording = true));
    const w = Number(width);
    const h = Number(height);
    for (let i = 0; i < 10; i++) {
      const y = h * (0.5 + (i % 3 === 1 ? -0.25 : i % 3 === 2 ? 0.25 : 0));
      await page.mouse.move(w * 0.85, y);
      await page.mouse.down();
      await page.mouse.move(w * 0.15, y, { steps: 14 });
      await page.mouse.up();
    }
    await page.waitForTimeout(800);
    const frames = await page.evaluate(() => {
      window.__recording = false;
      return window.__frames;
    });
    runs.push({
      frames: frames.length,
      p50: pct(frames, 0.5),
      p95: pct(frames, 0.95),
      max: Math.max(...frames),
      long: frames.filter((f) => f > 50).length,
      requestsAtRest: atRest,
      requests: media.length,
      bytes: media.reduce((n, m) => n + m.bytes, 0),
      biggest: Math.max(...media.map((m) => m.bytes)),
      smallest: Math.min(...media.map((m) => m.bytes)),
    });
    await page.close();
  }
  console.log(JSON.stringify(runs, null, 1));
} finally {
  await browser.close();
  server.kill("SIGTERM");
}
