#!/usr/bin/env node
import { chromium } from "@playwright/test";

const [base = "http://127.0.0.1:4752"] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
for (const [width, height] of [[1280, 800], [390, 844]]) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: width < 600 ? 3 : 2, hasTouch: width < 600 });
  await page.goto(`${base}/arcade?solo=hopspire`);
  await page.waitForFunction(() => !!window.__hopspire, null, { timeout: 60_000 });
  const out = await page.evaluate(async () => {
    const h = window.__hopspire;
    const res = {};
    for (const [name, x, y] of [["start", -18, 0], ["drums", 0, 110], ["spire", -3, 186]]) {
      h.pause(true);
      h.place(x, y);
      for (let i = 0; i < 20; i++) h.render();
      const t0 = performance.now();
      for (let i = 0; i < 200; i++) h.render();
      res[name] = Math.round(((performance.now() - t0) / 200) * 100) / 100;
    }
    return res;
  });
  console.log(`${width}x${height}`, JSON.stringify(out), "ms per frame drawn");
  await page.close();
}
await browser.close();
