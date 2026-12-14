import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? fallback : args[i + 1];
};
const port = Number(process.env.PLAYWRIGHT_PORT ?? 4900) + 2;
const out = flag("out", "/tmp/models-sheets");
const tag = flag("tag", "audit");
const only = (flag("places", "") || "").split(",").filter(Boolean);
const pick = flag("items", "");
const inplace = args.includes("--inplace");

const PLACES = {
  moon: { url: "/moon", up: "radial" },
  vault: { url: "/vault" },
  arcade: { url: "/arcade", ready: '[data-room="ready"]' },
  station: { url: "/station" },
  lab: { url: "/lab" },
  desk: { url: "/desk" },
  lost: { url: "/lost" },
  lighthouse: { url: "/lighthouse" },
  ringline: { url: "/ringline" },
  "drive-in": { url: "/drive-in" },
  galaxy: { url: "/galaxy", up: "radial" },
};

const server = spawn("vite", ["--config", "vite.test.config.ts", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { stdio: ["ignore", "pipe", "inherit"] });
console.log("server pid", server.pid);
await new Promise((ok) => server.stdout.on("data", (d) => String(d).includes("ready") && ok()));
const base = `http://127.0.0.1:${port}`;
const inpage = readFileSync(new URL("./inpage.js", import.meta.url), "utf8");
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"] });

const save = (file, url) => writeFileSync(file, Buffer.from(url.split(",")[1], "base64"));

async function open(name, w = 1280, h = 800) {
  const place = PLACES[name];
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: w < 500, isMobile: w < 500 });
  await ctx.route(/\/__counter\//, (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"value":1234}' }));
  await ctx.addInitScript(() => {
    Element.prototype.requestPointerLock = () => Promise.reject(new Error("free"));
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("pageerror", name, e.message.split("\n")[0]));
  await page.goto(base + place.url);
  await page.waitForSelector(place.ready ?? '[data-ready="1"]', { timeout: 60_000 });
  await page.waitForTimeout(2500);
  await page.addScriptTag({ content: inpage });
  console.log(name, "scenes", await page.evaluate(() => window.__sheets.init()));
  return { ctx, page, place };
}

const summary = {};
try {
  for (const name of Object.keys(PLACES)) {
    if (only.length && !only.includes(name)) continue;
    const dir = `${out}/${tag}/${name}`;
    mkdirSync(dir, { recursive: true });
    let opened;
    try {
      opened = await open(name);
    } catch (e) {
      console.log("FAIL open", name, e.message.split("\n")[0]);
      continue;
    }
    const { ctx, page, place } = opened;
    try {
      const stats = await page.evaluate(() => window.__sheets.stats());
      const near = flag("near", "");
      if (near) {
        console.log(await page.evaluate(([v]) => window.__sheets.near(...v), [near.split(",").map(Number)]));
        continue;
      }
      const dump = flag("dump", "");
      if (dump) {
        for (const d of dump.split(",")) console.log(await page.evaluate(([p]) => window.__sheets.tree(p, 2), [d]));
        continue;
      }
      let items = await page.evaluate(() => window.__sheets.list());
      if (pick) {
        const want = JSON.parse(readFileSync(pick, "utf8"))[name] ?? [];
        items = want.map((w) => ({ path: w.path, name: w.name, up: w.up, az: w.az }));
      }
      console.log(name, stats, items.length, "items");
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const title = `${name} ${String(i).padStart(2, "0")} ${it.name || ""} [${it.path}]${it.copies > 1 ? ` x${it.copies}` : ""}`;
        try {
          const url = await page.evaluate(([p, o]) => window.__sheets.sheet(p, o), [it.path, { up: it.up ?? place.up, title, az: it.az ?? 0, frame: it.frame }]);
          save(`${dir}/${String(i).padStart(2, "0")}${it.name ? "-" + it.name : ""}.png`, url);
        } catch (e) {
          console.log("FAIL sheet", name, it.path, e.message.split("\n")[0]);
        }
      }
      for (let p = 0; p * 9 < items.length; p++) save(`${dir}/page-${p}.png`, await page.evaluate(([a, b]) => window.__sheets.page(a, b), [p * 9, p * 9 + 9]));
      summary[name] = { stats, items };
      writeFileSync(`${dir}/index.json`, JSON.stringify({ stats, items }, null, 1));
    } finally {
      await ctx.close();
    }
    if (inplace && pick) {
      const want = (JSON.parse(readFileSync(pick, "utf8"))[name] ?? []).filter((w) => w.inplace);
      for (const [w, h] of [
        [1280, 800],
        [2560, 1080],
        [390, 844],
      ]) {
        const { ctx, page, place } = await open(name, w, h);
        try {
          for (const it of want) {
            const url = await page.evaluate(([p, o]) => window.__sheets.inplace(p, o), [it.path, { up: it.up ?? place.up, az: it.inAz ?? it.az, dist: it.dist, frame: it.frame, camAt: it.camAt, moveTo: it.moveTo, lift: it.lift }]);
            save(`${dir}/inplace-${it.name}-${w}x${h}.png`, url);
          }
        } catch (e) {
          console.log("FAIL inplace", name, w, e.message.split("\n")[0]);
        } finally {
          await ctx.close();
        }
      }
    }
  }
} finally {
  writeFileSync(`${out}/${tag}/summary.json`, JSON.stringify(summary, null, 1));
  await browser.close();
  server.kill("SIGTERM");
}
