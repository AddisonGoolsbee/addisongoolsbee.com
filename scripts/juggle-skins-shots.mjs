import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const [base, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROME_PATH,
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});

const shots = [
  ["preview-desktop", "", { width: 1440, height: 900 }],
  ["preview-phone", "", { width: 390, height: 844 }],
  ...["balls", "dice", "origami", "saucers", "donuts", "home-planets", "juggle-planets"].flatMap((id) => [
    [`${id}-a`, `&only=${id}&r=80`, { width: 1440, height: 420 }],
    [`${id}-b`, `&only=${id}&r=80`, { width: 1440, height: 420 }, 4.1],
  ]),
];

for (const [name, extra, viewport, t = 1.3] of shots) {
  const page = await browser.newPage({ viewport });
  page.on("pageerror", (e) => console.log(`${name}: pageerror ${e.message}`));
  await page.goto(`${base}/juggle-skins?t=${t}${extra}`);
  await page.waitForSelector("[data-testid=skin-preview][data-ready=true]");
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
  console.log(name, await page.locator("p", { hasText: "draw calls" }).textContent());
  await page.close();
}
await browser.close();
