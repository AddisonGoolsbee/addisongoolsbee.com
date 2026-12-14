#!/usr/bin/env node
// Real-input proof for the projects zoom: node tests/playtest/projects-zoom.mjs <out> <port> [sizes]
// Uses JOURNEY_CHROME (full Chrome) when set, else PLAYWRIGHT_CHROME_PATH. Frames come from a CDP screencast and are sampled every 50 ms.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [out, port = "4922", only = ""] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = `http://127.0.0.1:${port}`;
const server = spawn("vite", ["--config", "vite.test.config.ts", "--host", "127.0.0.1", "--port", port, "--strictPort"], { stdio: ["ignore", "pipe", "inherit"] });
console.log(`server pid ${server.pid}`);
await new Promise((resolve, reject) => {
  server.stdout.on("data", (d) => String(d).includes("Local") && resolve());
  server.on("exit", reject);
});

const full = !!process.env.JOURNEY_CHROME;
const browser = await chromium.launch({
  executablePath: process.env.JOURNEY_CHROME || process.env.PLAYWRIGHT_CHROME_PATH,
  env: { ...process.env, LD_PRELOAD: process.env.JOURNEY_PRELOAD ?? "" },
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
console.log(`browser ${full ? "full Chrome" : "headless shell"} ${browser.version()}`);
const report = [];
const note = (line) => {
  console.log(line);
  report.push(line);
};

const analyser = await browser.newPage();
async function stats(frames) {
  return analyser.evaluate(async (list) => {
    const c = document.createElement("canvas");
    const g = c.getContext("2d", { willReadFrequently: true });
    let prev = null;
    const res = [];
    for (const f of list) {
      const img = new Image();
      img.src = `data:image/jpeg;base64,${f}`;
      await img.decode();
      c.width = 160;
      c.height = Math.round((160 * img.height) / img.width);
      g.drawImage(img, 0, 0, c.width, c.height);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let sum = 0;
      let sq = 0;
      let diff = 0;
      for (let i = 0; i < d.length; i += 4) {
        const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
        sum += l;
        sq += l * l;
        if (prev) diff += Math.abs(l - (prev[i] + prev[i + 1] + prev[i + 2]) / 3);
      }
      const n = d.length / 4;
      const mean = sum / n;
      res.push({ mean: +mean.toFixed(1), spread: +Math.sqrt(Math.max(0, sq / n - mean * mean)).toFixed(1), diff: prev ? +(diff / n).toFixed(1) : 0 });
      prev = d;
    }
    return res;
  }, frames);
}

async function run(width, height, phone) {
  const tag = `${width}x${height}`;
  const dir = join(out, tag);
  mkdirSync(dir, { recursive: true });
  const vw = Math.min(width, 1280);
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    isMobile: phone,
    hasTouch: phone,
    recordVideo: { dir, size: { width: vw, height: Math.round((vw / width) * height) } },
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  const touch = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map((p, id) => ({ x: p.x, y: p.y, id })) });
  const tap = async (x, y) => {
    if (phone) {
      await touch("touchStart", [{ x, y }]);
      await page.waitForTimeout(60);
      await touch("touchEnd", []);
    } else {
      await page.mouse.move(x - 30, y - 10);
      await page.mouse.move(x, y, { steps: 8 });
      await page.mouse.down();
      await page.waitForTimeout(70);
      await page.mouse.up();
    }
  };
  const press = async (locator) => {
    const b = await locator.boundingBox();
    await tap(b.x + b.width / 2, b.y + b.height / 2);
  };
  async function drag(dx, dy) {
    const from = { x: width / 2, y: height / 2 };
    const steps = 30;
    if (phone) await touch("touchStart", [from]);
    else {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
    }
    for (let i = 1; i <= steps; i++) {
      const p = { x: from.x + (dx * i) / steps, y: from.y + (dy * i) / steps };
      if (phone) await touch("touchMove", [p]);
      else await page.mouse.move(p.x, p.y);
      await page.waitForTimeout(16);
    }
    if (phone) await touch("touchEnd", []);
    else await page.mouse.up();
    await page.waitForTimeout(600);
  }

  let frames = [];
  cdp.on("Page.screencastFrame", (f) => {
    frames.push({ t: f.metadata.timestamp * 1000, data: f.data });
    void cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  async function record(name, act, ms = 1700) {
    frames = [];
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 80, maxWidth: vw, everyNthFrame: 1 });
    await page.waitForTimeout(150);
    await page.evaluate(() => {
      const trace = { poses: [], long: [], t0: performance.now(), shot: null, fade: null, pictured: null };
      window.__trace = trace;
      const at = () => Math.round(performance.now() - trace.t0);
      const watch = () => {
        const flat = document.querySelector("[data-flat-page]");
        if (trace.shot === null && document.querySelector("[data-testid=projects-canvas]")?.getAttribute("data-shot") === "true") trace.shot = at();
        if (trace.pictured === null && window.__projects?.unpictured() === 0) trace.pictured = at();
        if (trace.fade === null && flat && Number(getComputedStyle(flat).opacity) < 1) trace.fade = [at(), window.__projects?.unpictured() ?? null];
        if (window.__trace === trace) requestAnimationFrame(watch);
      };
      requestAnimationFrame(watch);
      new PerformanceObserver((l) => l.getEntries().forEach((e) => trace.long.push([Math.round(e.startTime - trace.t0), Math.round(e.duration)]))).observe({ type: "longtask" });
      new MutationObserver((ms) => ms.forEach((m) => m.attributeName === "data-pose" && trace.poses.push([Math.round(performance.now() - trace.t0), m.target.getAttribute("data-pose")]))).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-pose"] });
    });
    await act();
    await page.waitForTimeout(ms);
    const stopAt = Date.now();
    await cdp.send("Page.stopScreencast");
    const trace = await page.evaluate(() => window.__trace);
    const times = trace.poses.map(([t]) => t);
    const span = times.length > 1 ? times.at(-1) - times[0] : 0;
    const gaps = times.slice(1).map((t, i) => t - times[i]);
    const fps = span ? (1000 * (times.length - 1)) / span : 0;
    const worst = gaps.length ? Math.max(...gaps) : 0;
    const start = frames[0]?.t ?? 0;
    const end = frames.length && Math.abs(stopAt - frames.at(-1).t) < 10000 ? Math.max(frames.at(-1).t, stopAt) : frames.at(-1)?.t ?? 0;
    const picked = [];
    for (let at = start; at <= end; at += 50) {
      let f = frames[0];
      for (const x of frames) if (x.t <= at) f = x;
      picked.push({ at: Math.round(at - start), data: f.data });
    }
    const sub = join(dir, name);
    mkdirSync(sub, { recursive: true });
    picked.forEach((p, i) => writeFileSync(join(sub, `${String(i).padStart(3, "0")}-${String(p.at).padStart(5, "0")}ms.jpg`), Buffer.from(p.data, "base64")));
    const s = await stats(picked.map((p) => p.data));
    const blanks = s.filter((x) => x.spread < 4).length;
    const jumps = s.map((x, i) => ({ i, at: picked[i].at, ...x })).filter((x) => x.diff > 25);
    note(`${tag} ${name}: snapshot done ${trace.shot ?? "-"} ms, pictures in view ready ${trace.pictured ?? "-"} ms, crossfade starts ${trace.fade ? `${trace.fade[0]} ms with ${trace.fade[1]} tiles in view unpictured` : "-"}, ${frames.length} screencast frames, ${picked.length} at 50 ms, sphere drew ${times.length} frames over ${span} ms = ${fps.toFixed(1)} fps (worst gap ${worst} ms), long tasks ${trace.long.map(([t, d]) => `${t}+${d}`).join(" ") || "none"}, blank frames ${blanks}, frames changing over 25/255 mean: ${jumps.map((j) => `${j.at}ms ${j.diff}`).join(", ") || "none"}`);
    writeFileSync(join(sub, "stats.json"), JSON.stringify(s.map((x, i) => ({ at: picked[i].at, ...x })), null, 1));
    writeFileSync(join(sub, "trace.json"), JSON.stringify(trace, null, 1));
  }
  const url = () => new URL(page.url()).pathname;
  const sphere = page.getByTestId("projects");
  const shotReady = () => page.waitForFunction(() => document.querySelector("[data-testid=projects-canvas]")?.getAttribute("data-shot") === "true", null, { timeout: 60_000 });
  const homeBack = () => page.waitForFunction(() => !document.querySelector("[data-testid=projects]"), null, { timeout: 30_000 });
  const tileCentre = async () => {
    const q = (await page.evaluate(() => window.__projects.home())).quad;
    return { x: (q[0] + q[2] + q[4] + q[6]) / 4, y: (q[1] + q[3] + q[5] + q[7]) / 4 };
  };

  if (process.env.PLAYTEST_REDUCED) {
    const link = page.getByRole("link", { name: "projects", exact: true });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${base}/`);
    await page.getByTestId("blurb").waitFor();
    await page.waitForTimeout(1500);
    for (const pass of ["first", "again"]) {
      await record(`reduced-out-${pass}`, () => press(link), 5000);
      await shotReady();
      note(`${tag} reduced out ${pass}: url ${url()}`);
      await record(`reduced-in-${pass}`, () => press(page.getByTestId("projects-home")), 1500);
      await homeBack();
      note(`${tag} reduced in ${pass}: url ${url()}`);
      await page.waitForTimeout(1000);
    }
    note(`${tag} console errors: ${errors.length ? errors.join(" | ") : "none"}`);
    await context.close();
    return;
  }

  await page.goto(`${base}/projects`);
  await page.getByTestId("projects").waitFor();
  await page.waitForTimeout(1500);
  await page.goto(`${base}/`);
  await page.getByTestId("blurb").waitFor();
  await page.waitForTimeout(4000);
  await press(page.getByRole("button", { name: "secrets", exact: true }));
  await page.waitForTimeout(900);
  const scroller = page.locator(".blurb-scroll").first();
  const sb = await scroller.boundingBox();
  if (phone) {
    await touch("touchStart", [{ x: sb.x + sb.width / 2, y: sb.y + sb.height * 0.7 }]);
    for (let i = 1; i <= 10; i++) {
      await touch("touchMove", [{ x: sb.x + sb.width / 2, y: sb.y + sb.height * 0.7 - i * 15 }]);
      await page.waitForTimeout(16);
    }
    await touch("touchEnd", []);
  } else {
    await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2);
    await page.mouse.wheel(0, 240);
  }
  await page.waitForTimeout(700);
  const scrolled = () => scroller.evaluate((el) => el.scrollTop);
  note(`${tag} secrets view open, blurb scrolled to ${await scrolled()}`);
  await page.screenshot({ path: join(dir, "00-home-before.png") });
  const projectsLink = page.getByRole("link", { name: "projects", exact: true });
  await record("1-zoom-out", () => press(projectsLink), 2600);
  await shotReady();
  await page.waitForTimeout(300);
  note(`${tag} after zoom out: url ${url()}, page hidden ${await page.evaluate(() => getComputedStyle(document.querySelector("[data-flat-page]")).visibility)}`);
  await page.screenshot({ path: join(dir, "01-sphere-after-zoom-out.png") });

  await record("2-look-around", async () => {
    await drag(width * 0.25, 0);
    await drag(-width * 0.25, height * 0.1);
  }, 600);
  await page.screenshot({ path: join(dir, "02-looked-around.png") });

  const c = await tileCentre();
  await record("3-zoom-in-by-tile", () => tap(c.x, c.y), 2400);
  await homeBack();
  await page.waitForTimeout(300);
  const focused = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
  note(`${tag} after tile: url ${url()}, focus on "${focused}", blurb scroll ${await scrolled()}`);
  await page.screenshot({ path: join(dir, "03-home-after-tile.png") });

  await record("4-zoom-out-again", () => press(projectsLink), 2600);
  await shotReady();
  await page.waitForTimeout(300);
  await record("5-zoom-in-by-back-arrow", () => press(page.getByTestId("projects-home")), 2400);
  await homeBack();
  note(`${tag} after back arrow: url ${url()}`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(dir, "05-home-after-back-arrow.png") });

  await page.goBack();
  await shotReady();
  note(`${tag} browser back from / after the arrow: url ${url()}`);
  await page.waitForTimeout(300);
  await record("6-browser-back", () => page.goBack(), 2400);
  await homeBack();
  note(`${tag} after browser back: url ${url()}`);
  await record("7-browser-forward", () => page.goForward(), 2600);
  await shotReady();
  note(`${tag} after browser forward: url ${url()}`);
  await page.waitForTimeout(300);

  await page.goto(`${base}/projects`);
  await sphere.waitFor();
  await shotReady();
  await page.waitForTimeout(500);
  note(`${tag} cold /projects: shot ready`);
  await page.screenshot({ path: join(dir, "08-cold-projects.png") });
  for (let i = 0; i < 12; i++) {
    const t = await page.evaluate(() => window.__projects.home());
    const m = await tileCentre();
    if (t.front && m.x > width * 0.15 && m.x < width * 0.85 && m.y > height * 0.15 && m.y < height * 0.85) break;
    if (t.front && m.y < height * 0.15) await drag(0, height * 0.2);
    else if (t.front && m.y > height * 0.85) await drag(0, -height * 0.2);
    else await drag(t.front && m.x < width / 2 ? width * 0.3 : -width * 0.3, 0);
  }
  const c3 = await tileCentre();
  await record("9-cold-zoom-in", () => tap(c3.x, c3.y), 2400);
  await homeBack();
  note(`${tag} after cold tile: url ${url()}`);
  await page.screenshot({ path: join(dir, "09-home-after-cold.png") });

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${base}/`);
  await page.getByTestId("blurb").waitFor();
  await page.waitForTimeout(1500);
  await record("10-reduced-out", () => press(projectsLink), 3000);
  await shotReady();
  await record("11-reduced-in", () => press(page.getByTestId("projects-home")), 1000);
  await homeBack();
  note(`${tag} reduced motion back: url ${url()}`);
  note(`${tag} console errors: ${errors.length ? errors.join(" | ") : "none"}`);
  await context.close();
}

try {
  const sizes = only
    ? only.split(",").map((s) => s.split("x").map(Number)).map(([w, h]) => [w, h, w < 600])
    : [
        [1280, 800, false],
        [2560, 1080, false],
        [390, 844, true],
      ];
  for (const [w, h, phone] of sizes) await run(w, h, phone);
} finally {
  writeFileSync(join(out, "report.txt"), report.join("\n") + "\n");
  await browser.close();
  process.kill(server.pid);
}
