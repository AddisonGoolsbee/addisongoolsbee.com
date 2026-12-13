#!/usr/bin/env node
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [out, port = "4773", ...only] = process.argv.slice(2);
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
const LAYERS = ["projects-outside", "projects-inside-a-project", "projects-keeps-going", "projects-strange-loop"];

async function run(width, height, phone) {
  const dir = join(out, String(width));
  mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, recordVideo: { dir, size: { width, height } } });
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
    note(`${width} ${path} yaw ${yaw.toFixed(2)} pitch ${pitch.toFixed(2)} depth ${await attr("data-depth")} out ${await attr("data-out")} finds [${(await finds()).join(", ")}]`);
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
  async function zoom(sign, times) {
    for (let t = 0; t < times; t++) {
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
      await page.waitForTimeout(120);
    }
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
  async function openPanel(name, rows) {
    for (const f of rows) {
      const p = { x: centre.x, y: height * f };
      if (!phone) {
        await page.mouse.move(p.x, p.y, { steps: 8 });
        await page.waitForTimeout(700);
        if (!(await page.getByTestId("popup-tile").isVisible())) continue;
        await shot(`hovering-a-${name}-panel`);
      }
      await tap(p);
      await page.waitForTimeout(1500);
      if (!(await page.getByTestId("project-card").isVisible())) continue;
      await shot(`${name}-panel-opened`);
      await page.getByTestId("project-card-close").click();
      await page.waitForTimeout(800);
      await still();
      return;
    }
    note(`${width} no ${name} panel opened`);
  }
  const want = (name) => !only.length || only.includes(name);

  await page.goto(`${base}/projects`);
  await page.waitForFunction(() => document.querySelector("[data-testid=projects]")?.getAttribute("data-ready") === "true", null, { timeout: 90_000 });
  await still();
  await page.waitForTimeout(1500);
  await still();
  await shot("start-titles-and-dates");

  if (want("sphere")) {
    await drag(-width * 0.3, 0);
    await shot("dragged-left-later-projects");
    await drag(width * 0.6, 0);
    await shot("dragged-right-earlier-projects");
    await drag(-width * 0.3, 0);
    await lookTo(1.2);
    await shot("looking-up-near-the-north-pole");
    await openPanel("north", [0.78, 0.7, 0.86, 0.62, 0.3, 0.22]);
    await lookTo(-1.52);
    await shot("looking-straight-down-the-south-pole");
    await lookTo(-1.2);
    await openPanel("south", [0.22, 0.3, 0.14, 0.38, 0.7, 0.78]);
    await lookTo(0);
    await zoom(-1, 4);
    await still();
    await shot("zoomed-in");
    await zoom(1, 4);
    await still();
  }

  if (want("list")) {
    await page.getByTestId("project-list-toggle").click();
    await page.waitForTimeout(800);
    await page.getByTestId("project-search").click();
    await page.keyboard.type("pixelpit", { delay: 60 });
    await page.waitForTimeout(400);
    await shot("search-for-a-removed-repo");
    await page.getByTestId("project-search").fill("");
    await page.keyboard.type("herdr", { delay: 60 });
    await page.waitForTimeout(400);
    await shot("search-herdr");
    await page.getByTestId("project-item-herdr-mods").click();
    await page.waitForTimeout(1500);
    await shot("herdr-mods-card-with-the-fork");
    await page.getByTestId("project-card-close").click();
    await page.waitForTimeout(800);
    if (await page.getByTestId("project-list").isVisible()) await page.getByTestId("project-list-toggle").click();
    await page.waitForTimeout(600);
    await still();
  }

  if (want("chain")) {
    for (let leg = 1; leg <= 4; leg++) {
      await lookTo(1.52);
      await shot(`leg-${leg}-the-window-overhead`);
      await tap(centre);
      await page.waitForFunction(() => document.querySelector("[data-testid=projects-canvas]")?.getAttribute("data-out") === "true", null, { timeout: 30_000 });
      await page.waitForTimeout(1500);
      await shot(`leg-${leg}-outside`);
      if (leg === 1) {
        await drag(width * 0.2, height * 0.1);
        await shot(`leg-${leg}-orbiting-outside`);
      }
      for (let i = 0; i < 40 && (await attr("data-out")) === "true"; i++) await zoom(1, 1);
      await page.waitForFunction(() => document.querySelector("[data-testid=projects-canvas]")?.getAttribute("data-out") === "false", null, { timeout: 60_000 });
      await still();
      await shot(`leg-${leg}-arrived`);
    }
  }

  await page.close();
  await context.close();
}

try {
  if (!process.env.PROOF_PHONE_ONLY) await run(1280, 800, false);
  await run(390, 844, true);
} finally {
  writeFileSync(join(out, "proof.log"), log.join("\n") + "\n");
  await browser.close();
  server.kill("SIGTERM");
}
