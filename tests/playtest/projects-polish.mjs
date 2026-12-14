#!/usr/bin/env node
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [out, port = "4922"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = `http://127.0.0.1:${port}`;
const server = spawn("vite", ["--config", "vite.test.config.ts", "--host", "127.0.0.1", "--port", port, "--strictPort"], { stdio: ["ignore", "pipe", "inherit"] });
console.log(`server pid ${server.pid}`);
await new Promise((resolve, reject) => {
  server.stdout.on("data", (d) => String(d).includes("Local") && resolve());
  server.on("exit", reject);
});

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const log = [];
const note = (line) => {
  console.log(line);
  log.push(line);
};
const LAYERS = ["projects-outside", "projects-strange-loop", "projects-inside-a-project", "projects-keeps-going"];

async function run(width, height, phone) {
  const dir = join(out, `${width}x${height}`);
  mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, recordVideo: { dir, size: { width: Math.min(width, 1280), height: Math.round((Math.min(width, 1280) / width) * height) } } });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  page.on("console", (m) => m.type() === "error" && note(`console error: ${m.text()}`));
  page.on("pageerror", (e) => note(`page error: ${e.message}`));
  const canvas = page.getByTestId("projects-canvas");
  const attr = (name) => canvas.getAttribute(name);
  const pose = async () => (await attr("data-pose")).split(" ").map(Number);
  const still = () => page.waitForFunction(() => document.querySelector("[data-testid=projects-canvas]")?.getAttribute("data-still") === "true", null, { timeout: 90_000 });
  const finds = () => page.evaluate((ids) => ids.filter((id) => window.__pocket.found(id)), LAYERS);
  let n = 0;
  const shot = async (name) => {
    const path = join(dir, `${String(++n).padStart(2, "0")}-${name}.png`);
    await page.screenshot({ path });
    const [yaw, pitch] = await pose();
    const cursor = await canvas.evaluate((c) => c.style.cursor);
    note(`${width}x${height} ${name}: yaw ${yaw.toFixed(2)} pitch ${pitch.toFixed(2)} out ${await attr("data-out")} loops ${await attr("data-loops")} depth ${await attr("data-depth")} cursor ${cursor} finds [${(await finds()).join(", ")}]`);
  };
  const centre = { x: width / 2, y: height / 2 };
  const touch = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map((p, id) => ({ x: p.x, y: p.y, id })) });
  async function drag(dx, dy, from = centre) {
    const steps = 24;
    if (phone) {
      await touch("touchStart", [from]);
      for (let i = 1; i <= steps; i++) {
        await touch("touchMove", [{ x: from.x + (dx * i) / steps, y: from.y + (dy * i) / steps }]);
        await page.waitForTimeout(16);
      }
      await touch("touchEnd", []);
    } else {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      for (let i = 1; i <= steps; i++) {
        await page.mouse.move(from.x + (dx * i) / steps, from.y + (dy * i) / steps);
        await page.waitForTimeout(16);
      }
      await page.mouse.up();
    }
    await page.waitForTimeout(300);
    await still();
  }
  async function zoom(sign) {
    if (phone) {
      const a = sign > 0 ? 140 : 40;
      const b = sign > 0 ? 40 : 140;
      const pts = (s) => [
        { x: centre.x - s, y: centre.y },
        { x: centre.x + s, y: centre.y },
      ];
      await touch("touchStart", pts(a));
      for (let i = 1; i <= 12; i++) {
        await touch("touchMove", pts(a + ((b - a) * i) / 12));
        await page.waitForTimeout(16);
      }
      await touch("touchEnd", []);
    } else {
      await page.mouse.move(centre.x, centre.y);
      await page.mouse.wheel(0, 150 * sign);
    }
    await page.waitForTimeout(140);
  }
  async function tap(p) {
    if (phone) await page.touchscreen.tap(p.x, p.y);
    else await page.mouse.click(p.x, p.y);
  }
  async function lookTo(goal) {
    for (let i = 0; i < 12; i++) {
      const pitch = (await pose())[1];
      if (Math.abs(goal - pitch) < 0.06 || (Math.abs(goal) > 1.5 && Math.abs(pitch) >= 1.5 && Math.sign(pitch) === Math.sign(goal))) return;
      const step = Math.max(-height * 0.35, Math.min(height * 0.35, (goal - pitch) * height * 0.5));
      await drag(0, step);
      const moved = (await pose())[1] - pitch;
      if (Math.sign(moved) !== Math.sign(goal - pitch) && Math.abs(moved) > 0.01) await drag(0, -2 * step);
    }
  }
  const waitOut = (v) => page.waitForFunction((x) => document.querySelector("[data-testid=projects-canvas]")?.getAttribute("data-out") === x, v, { timeout: 60_000 });
  async function climb(tag) {
    await lookTo(1.52);
    await shot(`${tag}-looking-up-at-the-window`);
    await tap(centre);
    await waitOut("true");
    await page.waitForTimeout(1600);
    await still();
    await shot(`${tag}-outside`);
  }
  async function zoomOut(tag, frames) {
    for (let i = 0; i < 40 && (await attr("data-out")) === "true"; i++) {
      await zoom(1);
      if (frames.includes(i)) {
        await page.waitForTimeout(500);
        await shot(`${tag}-zooming-out-${i + 1}`);
      }
    }
    await waitOut("false");
    await still();
    await shot(`${tag}-arrived`);
  }

  const ready = async () => {
    await page.waitForFunction(() => document.querySelector("[data-testid=projects]")?.getAttribute("data-ready") === "true", null, { timeout: 90_000 });
    await still();
    await page.waitForTimeout(1200);
    await still();
  };
  async function faceGap(g) {
    await lookTo(g.lat);
    for (let i = 0; i < 10; i++) {
      const yaw = (await pose())[0];
      const d = Math.atan2(Math.sin(g.lon - yaw), Math.cos(g.lon - yaw));
      if (Math.abs(d) < 0.05) return;
      await drag(Math.max(-width * 0.4, Math.min(width * 0.4, -d * width * 0.45)), 0);
    }
  }

  await page.goto(`${base}/projects`);
  await ready();
  await climb("loop");
  await zoomOut("loop", []);
  const g = { lon: (await pose())[0], lat: (await pose())[1] };
  await page.reload();
  await ready();
  await shot("reloaded");
  await faceGap(g);
  await shot("reloaded-facing-the-gap-ball-still-there");

  await page.evaluate(() => localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["duster"], found: ["duster"], held: "duster" })));
  await page.reload();
  await ready();
  await shot("holding-the-duster");
  await tap({ x: width * 0.5, y: height * 0.45 });
  for (const ms of [600, 900, 700, 500, 400, 400]) {
    await page.waitForTimeout(ms);
    await shot("used-the-duster");
  }
  await page.reload();
  await page.waitForFunction(() => document.querySelector("[data-testid=projects]")?.getAttribute("data-ready") === "true", null, { timeout: 90_000 });
  for (const ms of [900, 300, 300, 300, 300]) {
    await page.waitForTimeout(ms);
    await shot("reloaded-polished-sweep");
  }
  await page.close();
  await context.close();
}

try {
  await run(1280, 800, false);
  await run(390, 844, true);
} finally {
  writeFileSync(join(out, "proof.log"), log.join("\n") + "\n");
  await browser.close();
  server.kill("SIGTERM");
}
