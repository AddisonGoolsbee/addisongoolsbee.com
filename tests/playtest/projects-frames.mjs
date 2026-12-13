#!/usr/bin/env node
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [out, port = "4772", ...only] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = `http://127.0.0.1:${port}`;
const server = spawn("vite", ["--config", "vite.test.config.ts", "--host", "127.0.0.1", "--port", port, "--strictPort"], { stdio: ["ignore", "pipe", "inherit"] });
console.log(`server pid ${server.pid}`);
await new Promise((resolve, reject) => {
  server.stdout.on("data", (d) => String(d).includes("Local") && resolve());
  server.on("exit", reject);
});

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const sizes = [
  [1280, 800],
  [2560, 1080],
  [390, 844],
];

const still = (page) => page.waitForFunction(() => document.querySelector("[data-testid=projects-canvas]")?.getAttribute("data-still") === "true", null, { timeout: 60_000 });

const want = (name) => !only.length || only.some((o) => name.includes(o));

try {
  for (const [width, height] of sizes) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: width < 500, hasTouch: width < 500 });
    const shot = async (name) => {
      const path = join(out, `${name}-${width}.png`);
      await page.screenshot({ path });
      console.log(path);
    };
    await page.goto(`${base}/projects`);
    await page.waitForFunction(() => document.querySelector("[data-testid=projects]")?.getAttribute("data-ready") === "true", null, { timeout: 60_000 });
    await still(page);
    await page.waitForTimeout(1500);
    await still(page);
    if (want("start")) await shot("start");
    for (const [name, yaw, pitch] of [
      ["up", Math.PI, 1.0],
      ["zenith", Math.PI, 1.5],
      ["down", Math.PI, -1.0],
      ["nadir", Math.PI, -1.45],
      ["back", 0, 0],
      ["gap", "gap", 0],
    ]) {
      if (!want(name)) continue;
      await page.evaluate(
        ([y, p]) => {
          const t = window.__projects;
          if (y === "gap") t.flyTo(t.gap().lon, t.gap().lat);
          else t.flyTo(y, p);
        },
        [yaw, pitch],
      );
      await page.waitForTimeout(400);
      await still(page);
      await shot(name);
    }
    if (want("journey")) {
      await page.evaluate(() => window.__projects.flyTo(Math.PI, 1.5));
      await page.waitForTimeout(400);
      await still(page);
      const p = await page.evaluate(() => window.__projects.port());
      await page.mouse.click(p.x, p.y);
      await page.waitForTimeout(600);
      await shot("journey-rise");
      await still(page);
      await shot("journey-out");
      for (let i = 0; i < 4; i++) await page.mouse.wheel(0, 120);
      await page.waitForTimeout(1200);
      await shot("journey-mid");
      for (let i = 0; i < 14; i++) await page.mouse.wheel(0, 120);
      await still(page);
      await shot("journey-arrive");
    }
    await page.close();
  }
} finally {
  await browser.close();
  server.kill("SIGTERM");
}
