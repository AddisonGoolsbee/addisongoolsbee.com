#!/usr/bin/env node
// node tests/playtest/arcade/record.mjs <id> <player.mjs> <out dir> [seconds=300] [route=game|solo] [WxH=1280x800]
// Starts its own dev server with every cabinet open, plays with real keyboard and mouse events through the player, records a webm.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const [id, playerPath, out, seconds = "300", route = "game", size = "1280x800"] = process.argv.slice(2);
const port = Number(process.env.RECORD_PORT ?? 4822);
const [width, height] = size.split("x").map(Number);
mkdirSync(out, { recursive: true });

const server = spawn("vite", ["--config", "vite.test.config.ts", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { env: { ...process.env, VITE_ARCADE_OPEN: "1" }, stdio: ["ignore", "pipe", "pipe"] });
console.log(`server pid ${server.pid}`);
const stop = () => {
  if (server.exitCode === null) process.kill(server.pid, "SIGTERM");
};
process.on("exit", stop);
await new Promise((ok, no) => {
  const t = setTimeout(() => no(new Error("vite did not start")), 60_000);
  server.stdout.on("data", (d) => {
    if (String(d).includes("Local:")) {
      clearTimeout(t);
      ok();
    }
  });
});

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const touch = width < 600;
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch, recordVideo: { dir: out, size: { width, height } } });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.goto(`http://127.0.0.1:${port}/arcade?${route}=${id}`);
const game = page.getByTestId(id);
await game.waitFor({ timeout: 60_000 });
await page.waitForTimeout(1500);

const player = await import(pathToFileURL(resolve(playerPath)).href);
const started = Date.now();
const deadline = started + Number(seconds) * 1000;
const log = [];
const note = (s) => {
  const line = `${((Date.now() - started) / 1000).toFixed(1)}s ${s}`;
  log.push(line);
  console.log(line);
};
const shots = [];
const shot = async (name) => {
  const p = join(out, `${String(shots.length).padStart(2, "0")}-${name}.png`);
  try {
    await page.screenshot({ path: p, timeout: 15_000 });
    shots.push(p);
  } catch (e) {
    note(`screenshot ${name} skipped: ${e.message.split("\n")[0]}`);
  }
};
let result;
try {
  result = await player.play(page, { id, deadline, note, shot, touch, game });
} catch (e) {
  note(`player threw: ${e.message}`);
}
const video = page.video();
await context.close();
await browser.close();
stop();
const name = join(out, `${id}-${route}-${width}x${height}.webm`);
renameSync(await video.path(), name);
const cache = join(homedir(), ".cache", "ms-playwright");
const ffmpeg = join(cache, readdirSync(cache).find((d) => d.startsWith("ffmpeg-")), "ffmpeg-linux");
const played = (Date.now() - started) / 1000;
mkdirSync(join(out, "frames"), { recursive: true });
for (let i = 1; i <= 12; i++) {
  const at = 1.5 + (played * i) / 13;
  spawnSync(ffmpeg, ["-hide_banner", "-loglevel", "error", "-ss", at.toFixed(1), "-i", name, "-frames:v", "1", "-y", join(out, "frames", `${id}-${String(Math.round(at)).padStart(3, "0")}s.png`)], { stdio: "inherit" });
}
writeFileSync(join(out, `${id}-${route}-${width}x${height}.json`), JSON.stringify({ id, route, size, seconds: Math.round((Date.now() - started) / 1000), result, errors, log }, null, 2));
console.log(JSON.stringify({ video: name, result, errors: errors.slice(0, 10) }));
process.exit(0);
