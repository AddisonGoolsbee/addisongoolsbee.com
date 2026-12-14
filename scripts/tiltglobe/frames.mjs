#!/usr/bin/env node
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const PORT = Number(process.env.FRAMES_PORT ?? 4942);
const OUT = process.argv[2] ?? "/tmp/tiltglobe-frames";
const ONLY = process.argv[3];
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn("vite", ["--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { env: { ...process.env, VITE_ARCADE_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
console.log(`vite pid ${server.pid}`);
await new Promise((ok, fail) => {
  server.stdout.on("data", (d) => String(d).includes("Local") && ok());
  server.on("exit", (code) => fail(new Error(`vite exited ${code}`)));
});

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const sizes = [
  ["1280x800", { width: 1280, height: 800 }, false],
  ["2560x1080", { width: 2560, height: 1080 }, false],
  ["390x844", { width: 390, height: 844 }, true],
];
const log = [];
try {
  for (const [label, viewport, phone] of sizes) {
    if (ONLY && ONLY !== label) continue;
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
    const page = await ctx.newPage();
    const errors = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 300)));
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 300)));
    await page.goto(`http://127.0.0.1:${PORT}/arcade?game=tiltglobe`, { timeout: 120_000 });
    const game = page.getByTestId("tiltglobe");
    await game.waitFor({ timeout: 120_000 });
    await sleep(3000);
    await page.screenshot({ path: join(OUT, `${label}-1-legend.png`) });
    const box = await game.boundingBox();
    if (phone) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 0.85);
    else {
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowLeft");
      await sleep(2500);
      await page.screenshot({ path: join(OUT, `${label}-2-ready.png`) });
      await page.keyboard.press("Space");
    }
    await sleep(1200);
    await page.screenshot({ path: join(OUT, `${label}-3-start.png`) });
    if (phone) {
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height * 0.6;
      const cdp = await ctx.newCDPSession(page);
      const touch = async (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
      await touch("touchStart", cx, cy);
      for (let i = 1; i <= 20; i++) {
        await touch("touchMove", cx, cy - i * 3);
        await sleep(60);
      }
      await sleep(1500);
      await touch("touchEnd", cx, cy - 60);
      await sleep(800);
      await page.screenshot({ path: join(OUT, `${label}-4-rolling.png`) });
    } else {
      await page.keyboard.down("ArrowUp");
      await sleep(1600);
      await page.keyboard.up("ArrowUp");
      await sleep(600);
      await page.screenshot({ path: join(OUT, `${label}-4-rolling.png`) });
      await page.keyboard.down("ArrowUp");
      await sleep(1200);
      await page.keyboard.up("ArrowUp");
      await sleep(2500);
      await page.screenshot({ path: join(OUT, `${label}-5-later.png`) });
      await page.keyboard.press("Escape");
      await sleep(600);
      await page.screenshot({ path: join(OUT, `${label}-6-paused.png`) });
    }
    const data = await game.evaluate((e) => ({ ...e.dataset }));
    log.push({ label, data, errors });
    console.log(label, JSON.stringify(data), errors.length ? `errors: ${errors.join(" | ")}` : "no errors");
    await ctx.close();
  }
} finally {
  writeFileSync(join(OUT, "frames.json"), JSON.stringify(log, null, 1));
  await browser.close();
  console.log(`stopping vite pid ${server.pid}`);
  server.kill("SIGTERM");
}
