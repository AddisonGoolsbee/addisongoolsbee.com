#!/usr/bin/env node
import { mkdirSync, renameSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";

const [out, port = "4732", widths = "1280,390", past = "2"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = `http://127.0.0.1:${port}`;
const server = spawn("vite", ["--config", "vite.test.config.ts", "--host", "127.0.0.1", "--port", port, "--strictPort"], { stdio: ["ignore", "ignore", "inherit"] });
console.log("server pid", server.pid);
server.on("exit", (code) => {
  console.log("server exited", code);
  process.exit(1);
});
process.on("uncaughtException", (e) => {
  console.log(e);
  server.kill("SIGTERM");
  process.exit(1);
});
for (let i = 0; ; i++) {
  try {
    if ((await fetch(base)).ok) break;
  } catch {}
  if (i > 240) throw new Error("server never came up");
  await new Promise((r) => setTimeout(r, 250));
}

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const level = (page) => page.evaluate(() => Number(new URL(location.href).searchParams.get("recursion") ?? 0));

for (const width of widths.split(",").map(Number)) {
  const phone = width < 640;
  const viewport = phone ? { width, height: 844 } : { width, height: 800 };
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, recordVideo: { dir: out, size: viewport } });
  await ctx.addInitScript(() => {
    const hide = document.createElement("style");
    hide.textContent = '[data-testid="blurb"] p { filter: blur(7px); }';
    addEventListener("DOMContentLoaded", () => document.head.append(hide));
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("pageerror", e.message));
  const t0 = Date.now();
  const log = (msg) => console.log(`${width} ${((Date.now() - t0) / 1000).toFixed(1)}s ${msg}`);
  await page.goto(base);
  await page.getByAltText("Addison", { exact: true }).first().waitFor();
  await page.waitForTimeout(2500);
  const press = async (locator) => {
    await locator.waitFor();
    let box = await locator.boundingBox();
    for (let still = 0; still < 3; ) {
      await page.waitForTimeout(60);
      const next = await locator.boundingBox();
      still = next && box && Math.abs(next.x - box.x) < 0.5 && Math.abs(next.y - box.y) < 0.5 ? still + 1 : 0;
      box = next;
    }
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const hit = () =>
      locator.evaluate((el, [x, y]) => {
        const top = document.elementFromPoint(x, y);
        return el.contains(top) ? "" : top ? `${top.tagName}.${top.className}` : "nothing";
      }, [x, y]);
    for (let tries = 0; await hit(); tries++) {
      if (tries > 50) throw new Error(`click at ${x},${y} lands on ${await hit()}`);
      await page.waitForTimeout(100);
    }
    await (phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  };
  const panned = async () => {
    const pan = await page.evaluate(() => document.querySelector(".sky")?.scrollLeft ?? 0);
    if (pan) log(`sky panned ${pan}px`);
  };
  const recurse = async () => {
    const from = await level(page);
    await press(page.getByRole("button", { name: "changelog", exact: true }));
    await press(page.locator("[data-testid^=changelog-card]").first());
    if (from < 100) {
      await page.waitForFunction((n) => Number(new URL(location.href).searchParams.get("recursion") ?? 0) > n, from);
      await panned();
    }
  };
  while ((await level(page)) < 100) {
    await recurse();
    const n = await level(page);
    if (n % 10 === 0 || n > 95) log(`level ${n}`);
    await page.waitForTimeout(n % 10 === 0 || n > 95 ? 1500 : 150);
  }
  for (let k = 0; k < Number(past); k++) {
    log("past 100, reloads");
    await Promise.all([page.waitForEvent("load"), recurse()]);
    await page.waitForTimeout(5000);
  }
  log("name swap at 100");
  await press(page.getByTestId("name"));
  await page.waitForTimeout(4000);
  await press(page.getByTestId("name"));
  await page.waitForTimeout(8000);
  await panned();
  const video = await page.video().path();
  await ctx.close();
  const named = join(out, `journey-${width}.webm`);
  renameSync(video, named);
  log(named);
}
await browser.close();
console.log("stopping server", server.pid);
server.removeAllListeners("exit");
server.kill("SIGTERM");
