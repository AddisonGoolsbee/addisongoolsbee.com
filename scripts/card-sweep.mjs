import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const out = resolve(process.argv[2] ?? "/tmp/card-sweep");
mkdirSync(out, { recursive: true });
const port = Number(process.env.PLAYWRIGHT_PORT ?? 5260) + 2;

export const VIEWPORTS = [
  [360, 800], [375, 667], [390, 844], [414, 896], [430, 932],
  [768, 1024], [820, 1180], [1024, 768], [1024, 1366],
  [1280, 720], [1280, 800], [1366, 768], [1440, 900], [1536, 864],
  [1680, 1050], [1920, 1080], [2560, 1440],
];

const tier = (n, extra = {}) => ({ n, ...extra });
const ladder = (n) => [25, 100, 400, 1600, 6400, 25600, 102400, 409600].filter((r) => r <= n).map((r) => `high-five-${r}`);
const STATES = {
  fresh: tier(0),
  t400: tier(400),
  t1600: tier(1600),
  t6400: tier(6400, { items: ["auto-clapper"] }),
  t25600: tier(25600, { items: ["auto-clapper"] }),
  t409600: tier(409600, { items: ["auto-clapper", "quiet-power-mittens"], held: "quiet-power-mittens", found: ["neighbor-noise-complaint", "neighbor-cease-and-desist", "quiet-power-mittens"] }),
};
const only = process.env.STATES?.split(",");
const sizes = process.env.SIZES?.split(",");
const scroll = Number(process.env.SCROLL ?? 0);

const server = await createServer({ configFile: "vite.config.ts", logLevel: "error", server: { host: "127.0.0.1", port, strictPort: true } });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const rows = [];
try {
  for (const [state, s] of Object.entries(STATES)) {
    if (only && !only.includes(state)) continue;
    const shots = [];
    for (const [width, height] of VIEWPORTS) {
      if (sizes && !sizes.includes(`${width}x${height}`)) continue;
      const ctx = await browser.newContext({ viewport: { width, height } });
      await ctx.addInitScript((s) => {
        if (localStorage.getItem("seeded")) return;
        localStorage.setItem("seeded", "1");
        if (s.n) {
          localStorage.setItem("high-fives", String(s.n));
          localStorage.setItem("high-fives-seal", ((s.n + 1) * 7919).toString(36));
        }
        const found = [...s.ladder, ...(s.found ?? [])];
        localStorage.setItem("pocket", JSON.stringify({ v: 1, items: s.items ?? [], found, held: s.held ?? null }));
      }, { ...s, ladder: ladder(s.n) });
      const page = await ctx.newPage();
      page.on("pageerror", (e) => console.log(`${state} ${width}x${height}: pageerror ${e.message}`));
      await page.goto(`http://127.0.0.1:${port}/`);
      await page.waitForSelector("[data-high-five]");
      await page.waitForFunction(() => /global claps/.test(document.querySelector("[data-high-five]")?.parentElement?.textContent ?? ""));
      await page.evaluate(async () => {
        await document.fonts.ready;
        const entering = document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
        await Promise.all(entering.map((a) => a.finished));
      });
      if (scroll) await page.locator(".blurb-scroll").evaluate((el, by) => el.scrollBy(0, by), scroll);
      await page.waitForTimeout(600);
      const m = await page.evaluate(() => {
        const button = document.querySelector("[data-high-five]");
        const block = button.parentElement;
        const box = document.querySelector(".blurb-scroll");
        const card = document.querySelector("[data-testid=blurb]");
        const img = document.querySelector("img[data-portrait]");
        const r = (el) => el && el.getBoundingClientRect();
        const b = r(block), bx = r(box), c = r(card), i = r(img), btn = r(button);
        return {
          block: Math.round(b.height),
          blockWidth: Math.round(b.width),
          card: Math.round(c.height),
          overflow: Math.round(box.scrollHeight - box.clientHeight),
          buttonShown: btn.bottom <= bx.bottom + 0.5 && btn.top >= bx.top - 0.5,
          portrait: img?.getAttribute("src"),
          room: Math.round(block.parentElement.clientWidth),
          spill: [...block.querySelectorAll("*")]
            .map((el) => [el, Math.round(Math.max(bx.left - el.getBoundingClientRect().left, el.getBoundingClientRect().right - bx.right))])
            .filter(([el, d]) => d > 0 && el.getBoundingClientRect().width > 0)
            .map(([el, d]) => `${el.tagName.toLowerCase()}.${String(el.className.baseVal ?? el.className).split(" ")[0]}:${d}`)
            .slice(0, 2)
            .join(","),
          wide: getComputedStyle(block).display === "grid",
          cardPortraitOverlap: i ? Math.round(Math.max(0, Math.min(c.bottom, i.bottom) - Math.max(c.top, i.top)) * (Math.max(0, Math.min(c.right, i.right) - Math.max(c.left, i.left)) > 0 ? 1 : 0)) : null,
        };
      });
      rows.push({ state, viewport: `${width}x${height}`, ...m });
      const file = `${out}/${state}-${width}x${height}.png`;
      await page.screenshot({ path: file });
      shots.push({ file, label: `${width}x${height}`, width, height });
      await ctx.close();
    }
    const sheet = await browser.newPage({ viewport: { width: 2000, height: 800 } });
    await sheet.setContent(
      `<body style="margin:0;background:#222;font:14px sans-serif;color:#eee;display:flex;flex-wrap:wrap;gap:8px;padding:8px;align-items:flex-end">` +
        shots.map((s) => `<figure style="margin:0"><img src="data:image/png;base64,${readFileSync(s.file).toString("base64")}" style="height:${s.width < 700 ? 380 : 300}px;display:block"><figcaption>${state} ${s.label}</figcaption></figure>`).join("") +
        `</body>`,
    );
    await sheet.waitForTimeout(300);
    await sheet.screenshot({ path: `${out}/sheet-${state}.png`, fullPage: true });
    await sheet.close();
  }
} finally {
  await browser.close();
  await server.close();
}
writeFileSync(`${out}/table.json`, JSON.stringify(rows, null, 1));
const cols = ["state", "viewport", "block", "blockWidth", "room", "wide", "spill", "card", "overflow", "buttonShown", "cardPortraitOverlap", "portrait"];
console.log(cols.join("\t"));
for (const r of rows) console.log(cols.map((c) => r[c]).join("\t"));
