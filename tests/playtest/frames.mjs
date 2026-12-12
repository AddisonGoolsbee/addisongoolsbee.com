#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [out, base = "http://127.0.0.1:4470", ...shots] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.connect("ws://127.0.0.1:4499/", {
  exposeNetwork: "<loopback>",
  headers: { "x-playwright-launch-options": JSON.stringify({ args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] }) },
});
for (const shot of shots) {
  const [planet, size = "1280x800", turn = "0", pitch = "-20"] = shot.split(":");
  const [width, height] = size.split("x").map(Number);
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.goto(`${base}/galaxy`);
  await page.waitForFunction(() => document.querySelector("[data-testid=galaxy-world]")?.getAttribute("data-mode") === "play", null, { timeout: 60_000 });
  await page.evaluate(
    ([p, t, q]) => {
      const g = window.__galaxy;
      g.pause(true);
      g.start(p);
      g.act([{ ms: 600 }, { turn: Number(t), pitch: Number(q) }, { ms: 400 }]);
    },
    [planet, turn, pitch],
  );
  const path = join(out, `${planet}-${width}-${turn}.png`);
  await page.screenshot({ path });
  console.log(path);
  await page.close();
}
await browser.close();
