#!/usr/bin/env node
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const PORT = Number(process.env.ATTRACT_PORT ?? 4802);
const FRAMES = 10;
const EVERY = 400;
const FW = 192;
const FH = 144;
const KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", "KeyA", "KeyD", "KeyW"];

const meta = (id) => `src/worlds/arcade/games/${id}/meta.ts`;
const inRoom = (id) => existsSync(meta(id)) && (!/optional: true/.test(readFileSync(meta(id), "utf8")) || existsSync(`public/arcade-games/${id}/index.html`));
const all = readdirSync("src/worlds/arcade/games").filter(inRoom);
const ids = process.argv.length > 2 ? process.argv.slice(2) : all;
mkdirSync("public/arcade-attract", { recursive: true });

const server = spawn("vite", ["--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { env: { ...process.env, VITE_ARCADE_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
console.log(`vite pid ${server.pid}`);
await new Promise((ok, fail) => {
  server.stdout.on("data", (d) => String(d).includes("Local") && ok());
  server.on("exit", (code) => fail(new Error(`vite exited ${code}`)));
});

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
try {
  const failed = [];
  for (const id of ids) {
    try {
      await capture(id);
    } catch (e) {
      failed.push(id);
      console.log(`${id} failed: ${String(e).split("\n")[0]}`);
    }
  }
  if (failed.length) process.exitCode = 1;
} finally {
  await browser.close();
  server.kill();
}

async function capture(id) {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 });
  try {
    await page.goto(`http://127.0.0.1:${PORT}/arcade?solo=${id}`);
    const stage = page.getByTestId("arcade-stage");
    await stage.waitFor({ timeout: 60_000 });
    await page.waitForTimeout(2500);
    const box = await stage.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.keyboard.press("Space");
    await page.waitForTimeout(1200);
    const shots = [];
    let k = 0;
    for (let f = 0; f < FRAMES; f++) {
      const until = Date.now() + EVERY;
      while (Date.now() < until) {
        const key = KEYS[(k * 7 + f) % KEYS.length];
        k++;
        await page.keyboard.down(key);
        await page.waitForTimeout(90);
        await page.keyboard.up(key);
      }
      shots.push((await page.screenshot({ clip: box, type: "png", timeout: 90_000 })).toString("base64"));
    }
    const webp = await page.evaluate(
      async ([shots, fw, fh]) => {
        const canvas = document.createElement("canvas");
        canvas.width = fw * shots.length;
        canvas.height = fh;
        const c = canvas.getContext("2d");
        for (const [i, s] of shots.entries()) {
          const img = new Image();
          img.src = `data:image/png;base64,${s}`;
          await img.decode();
          c.drawImage(img, i * fw, 0, fw, fh);
        }
        return canvas.toDataURL("image/webp", 0.8).split(",")[1];
      },
      [shots, FW, FH],
    );
    writeFileSync(`public/arcade-attract/${id}.webp`, Buffer.from(webp, "base64"));
    console.log(`${id} ${Math.round((webp.length * 3) / 4 / 1024)} KB`);
  } finally {
    await page.close();
  }
}
