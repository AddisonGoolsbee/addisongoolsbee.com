#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [out, base = "http://127.0.0.1:4752", ...shots] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME_PATH, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [];
for (const shot of shots) {
  const [route, size, place = "", steps = "", wait = ""] = shot.split("|");
  const [width, height] = size.split("x").map(Number);
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: width < 600, isMobile: width < 600 });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`${base}/arcade?${route}=hopspire`);
  await page.waitForFunction(() => !!window.__hopspire, null, { timeout: 60_000 });
  await page.evaluate(
    ([p, s]) => {
      const h = window.__hopspire;
      h.pause(true);
      if (p) h.place(...p.split(",").map(Number));
      if (s) h.act(JSON.parse(s));
      h.render();
    },
    [place, steps],
  );
  if (wait) {
    await page.evaluate(() => window.__hopspire.pause(false));
    await page.waitForTimeout(Number(wait));
  }
  const name = `${route}-${width}-${(place || "start").replace(/,/g, "_")}${steps ? "-act" : ""}.png`;
  const path = join(out, name);
  await page.screenshot({ path });
  console.log(path);
  await page.close();
}
await browser.close();
if (errors.length) console.log("errors:", errors);
