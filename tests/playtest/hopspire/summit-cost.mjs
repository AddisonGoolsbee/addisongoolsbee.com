#!/usr/bin/env node
import { chromium } from "@playwright/test";

const [base = "http://127.0.0.1:4752"] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
page.on("console", (m) => console.log("console", m.text()));
await page.goto(`${base}/arcade?solo=hopspire`);
await page.waitForFunction(() => !!window.__hopspire, null, { timeout: 60_000 });
const r = await page.evaluate(() => {
  const h = window.__hopspire;
  h.pause(true);
  h.place(1.3, 198.6);
  const s = h.act([{ aim: -56.1, hold: true, ms: 617 }, { aim: -56.1, hold: false, ms: 1500 }]);
  const t0 = performance.now();
  h.render();
  return { done: s.done, height: s.height, render: performance.now() - t0 };
});
console.log(JSON.stringify(r));
const t = Date.now();
await page.evaluate(() => window.__hopspire.pause(false));
console.log("unpaused in", Date.now() - t);
const f = await page.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const tick = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(tick); else res(n); }; requestAnimationFrame(tick); }));
console.log("frames in 2 s", f);
await browser.close();
