import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [out, portArg, ...jobs] = process.argv.slice(2);
const port = Number(portArg);
const PARALLEL = Number(process.env.RECORD_PARALLEL ?? 2);
mkdirSync(out, { recursive: true });

const vite = spawn("vite", ["--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
  env: { ...process.env, VITE_ARCADE_OPEN: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});
console.log("vite pid", vite.pid);
await new Promise((ok) => vite.stdout.on("data", (d) => String(d).includes("Local") && ok()));
const base = `http://127.0.0.1:${port}`;
const full = process.env.JOURNEY_CHROME;
const browser = full
  ? await chromium.launch({ executablePath: full, env: { ...process.env, LD_PRELOAD: process.env.JOURNEY_PRELOAD }, args: ["--no-sandbox"] })
  : await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });

const fps = (page) =>
  page.evaluate(
    () =>
      new Promise((ok) => {
        let n = 0;
        const t0 = performance.now();
        const tick = () => (performance.now() - t0 < 2000 ? (n++, requestAnimationFrame(tick)) : ok(Math.round(n / 2)));
        requestAnimationFrame(tick);
      }),
  );

async function record(job) {
  const [id, seconds] = job.split(":");
  const dir = join(out, id);
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, recordVideo: { dir, size: { width: 1280, height: 800 } } });
  const page = await ctx.newPage();
  const errors = [];
  const events = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`${base}/arcade?game=${id}`);
  await page.locator(`[data-testid=${id}]`).waitFor({ timeout: 90_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(dir, "00-legend.png") });
  const fpsStart = await fps(page);
  const { default: play } = await import(`./players/${id}.mjs`);
  const started = Date.now();
  const until = started + Number(seconds) * 1000;
  let shot = 1;
  const shots = setInterval(() => {
    page.screenshot({ path: join(dir, `${String(shot++).padStart(2, "0")}.png`) }).catch(() => {});
  }, 30_000);
  let stats;
  try {
    stats = await play(page, { until, log: (e) => events.push({ t: Math.round((Date.now() - started) / 100) / 10, ...e }) });
  } finally {
    clearInterval(shots);
  }
  const fpsEnd = await fps(page);
  await page.screenshot({ path: join(dir, "99-end.png") });
  const video = page.video();
  await ctx.close();
  const path = video ? await video.path() : null;
  const summary = { id, seconds: Math.round((Date.now() - started) / 1000), fps: [fpsStart, fpsEnd], stats, errors, video: path, events: events.slice(-400) };
  writeFileSync(join(dir, "summary.json"), JSON.stringify(summary, null, 2));
  console.log(id, JSON.stringify({ ...summary, events: events.length }));
}

const SIZES = [
  { name: "2560x1080", viewport: { width: 2560, height: 1080 } },
  { name: "390x844", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
];

async function frames(id) {
  for (const { name, ...opts } of SIZES) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    await page.goto(`${base}/arcade?game=${id}`);
    await page.locator(`[data-testid=${id}]`).waitFor({ timeout: 90_000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(out, id, `size-${name}.png`) });
    await ctx.close();
  }
}

try {
  const queue = [...jobs];
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      while (queue.length) await record(queue.shift()).catch((e) => console.log("record failed", e.message));
    }),
  );
  for (const job of jobs) await frames(job.split(":")[0]).catch((e) => console.log("frames failed", e.message));
} finally {
  await browser.close();
  vite.kill();
}
