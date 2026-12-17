import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const out = process.argv[2] ?? "/tmp/plant-sweep";
const counts = (process.argv[3] ?? "25,2000,100000,10000000").split(",").map(Number);
const port = Number(process.env.PLAYWRIGHT_PORT ?? 5230) + 2;
const base = `http://127.0.0.1:${port}`;
const sizes = [
  [360, 800], [375, 667], [390, 844], [414, 896], [430, 932], [768, 1024], [820, 1180], [1024, 768], [1024, 1366],
  [1280, 720], [1280, 800], [1366, 768], [1440, 900], [1536, 864], [1680, 1050], [1920, 1080], [2560, 1440],
].filter(([w, h]) => !process.env.SIZES || process.env.SIZES.split(",").includes(`${w}x${h}`));
mkdirSync(out, { recursive: true });

const server = spawn("vite", ["--config", "vite.test.config.ts", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { stdio: ["ignore", "pipe", "inherit"] });
console.log("vite pid", server.pid);
process.on("SIGTERM", () => {
  server.kill();
  process.exit(143);
});
await new Promise((resolve) => server.stdout.on("data", (d) => String(d).includes("Local") && resolve()));

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROME_PATH,
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
const rows = [];
try {
  for (const n of counts)
    for (const [width, height] of sizes) {
      const page = await browser.newPage({ viewport: { width, height } });
      page.on("pageerror", (e) => console.log(`${width}x${height} ${n}: pageerror ${e.message}`));
      await page.addInitScript((n) => {
        localStorage.setItem("high-fives", String(n));
        localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
      }, n);
      await page.goto(base, { timeout: 120_000 });
      await page.waitForSelector("[data-testid=plant][data-entering='0']", { state: "attached", timeout: 60_000 });
      await page.waitForTimeout(1500);
      if (process.env.TOP) {
        await page.keyboard.press("End");
        await page.waitForTimeout(2500);
      }
      const name = `${n}-${width}x${height}`;
      await page.screenshot({ path: `${out}/${name}.png` });
      const m = await page.evaluate(() => {
        const c = document.querySelector("[data-testid=plant]");
        const box = c.getBoundingClientRect();
        const copy = Object.assign(document.createElement("canvas"), { width: c.width, height: c.height });
        const g = copy.getContext("2d");
        g.drawImage(c, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
        for (let y = 0; y < c.height; y++)
          for (let x = 0; x < c.width; x++)
            if (d[(y * c.width + x) * 4 + 3] > 8) {
              left = Math.min(left, x);
              right = Math.max(right, x);
              top = Math.min(top, y);
              bottom = Math.max(bottom, y);
            }
        const sx = box.width / c.width;
        const sy = box.height / c.height;
        const stem = window.__plant.stem();
        const xs = stem.map((p) => p[0]);
        const blurb = document.querySelector("[data-testid=blurb]");
        const card = blurb.getBoundingClientRect();
        let text = -Infinity;
        const walk = document.createTreeWalker(blurb, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        while (walk.nextNode()) {
          if (!walk.currentNode.textContent.trim()) continue;
          range.selectNodeContents(walk.currentNode);
          for (const r of range.getClientRects()) if (r.width && r.top >= card.top && r.bottom <= card.bottom) text = Math.max(text, r.right);
        }
        let beside = Infinity;
        for (let y = 0; y < c.height; y++) {
          const sy = box.top + (y * box.height) / c.height;
          if (sy < card.top || sy > card.bottom) continue;
          for (let x = 0; x < c.width; x++)
            if (d[(y * c.width + x) * 4 + 3] > 8) {
              beside = Math.min(beside, box.left + (x * box.width) / c.width);
              break;
            }
        }
        return {
          card: { left: card.left, right: card.right, top: card.top, bottom: card.bottom },
          behind: beside === Infinity ? null : card.right - beside,
          textGap: beside === Infinity ? null : beside - text,
          fit: Number(c.dataset.fit),
          leaves: Number(c.dataset.leaves),
          plantHeight: Number(c.dataset.height),
          ink: { left: box.left + left * sx, right: box.left + (right + 1) * sx, top: box.top + top * sy, bottom: box.top + (bottom + 1) * sy },
          stemLean: xs.length ? Math.max(...xs) - Math.min(...xs) : null,
          stemX: xs[0] ?? null,
        };
      });
      const edge = width - m.ink.right;
      const cap = width < 640 ? Infinity : width >= 1024 && width > height ? 16 : 32;
      const ok = m.ink.left >= 0 && edge >= 6 && edge <= 16 && (m.behind === null || m.behind <= cap) && (process.env.TOP || m.ink.bottom <= height) && m.stemLean !== null && m.stemLean < 0.5;
      rows.push({ n, width, height, name, ok, edge, ...m });
      console.log(JSON.stringify(rows.at(-1)));
      await page.close();
    }
  writeFileSync(`${out}/sweep.json`, JSON.stringify(rows, null, 1));
  const px = (v) => (v === null ? "none" : `${v.toFixed(1)} px`);
  console.log("size | claps | fit | behind card | leaf to text | edge gap | pot bottom gap | stem lean | ok");
  for (const r of rows) console.log(`${r.width}x${r.height} | ${r.n} | ${r.fit} | ${px(r.behind)} | ${px(r.textGap)} | ${r.edge.toFixed(1)} px | ${(r.height - r.ink.bottom).toFixed(1)} px | ${r.stemLean?.toFixed(2)} px | ${r.ok}`);
  if (rows.some((r) => !r.ok)) process.exitCode = 1;
  for (const n of counts) {
    const mine = rows.filter((r) => r.n === n);
    const html = `<body style="margin:0;background:#222;display:flex;flex-wrap:wrap;gap:6px;padding:6px;font:12px sans-serif;color:#eee">${mine
      .map((r) => `<figure style="margin:0"><img src="${r.name}.png" style="height:300px;display:block"><figcaption>${r.width}x${r.height} fit ${r.fit} behind ${r.behind === null ? "none" : r.behind.toFixed(0) + "px"} edge ${r.edge.toFixed(0)}px ${r.ok ? "ok" : "FAIL"}</figcaption></figure>`)
      .join("")}</body>`;
    writeFileSync(`${out}/sheet-${n}.html`, html);
    const page = await browser.newPage({ viewport: { width: 2400, height: 900 } });
    await page.goto(`file://${out}/sheet-${n}.html`);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/sheet-${n}.png`, fullPage: true });
    await page.close();
  }
} finally {
  await browser.close();
  server.kill();
}
