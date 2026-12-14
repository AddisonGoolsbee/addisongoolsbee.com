#!/usr/bin/env node
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [out, port = "4923", ...names] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = `http://127.0.0.1:${port}`;
const server = spawn("vite", ["--config", "vite.test.config.ts", "--host", "127.0.0.1", "--port", port, "--strictPort"], { stdio: ["ignore", "pipe", "inherit"] });
console.log(`server pid ${server.pid}`);
await new Promise((resolve, reject) => {
  server.stdout.on("data", (d) => String(d).includes("Local") && resolve());
  server.on("exit", reject);
});
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const still = (page) => page.waitForFunction(() => document.querySelector("[data-testid=projects-canvas]")?.getAttribute("data-still") === "true", null, { timeout: 90_000 });
try {
  for (const [width, height] of [
    [1280, 800],
    [2560, 1080],
    [390, 844],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: width < 500, hasTouch: width < 500 });
    page.on("console", (m) => m.type() === "error" && console.log(`console error: ${m.text()}`));
    for (const name of names) {
      await page.goto(`${base}/projects?project=${encodeURIComponent(name)}`);
      await page.waitForFunction(() => document.querySelector("[data-testid=projects]")?.getAttribute("data-ready") === "true", null, { timeout: 90_000 });
      await still(page);
      await page.waitForTimeout(1200);
      await still(page);
      const path = join(out, `${name}-${width}x${height}.png`);
      await page.screenshot({ path });
      console.log(path);
    }
    await page.close();
  }
} finally {
  await browser.close();
  server.kill("SIGTERM");
}
