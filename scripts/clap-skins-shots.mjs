import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const [base, out, only] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROME_PATH,
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});

const RUNGS = [25, 100, 400, 1600, 6400, 25_600].map((n) => `high-five-${n}`);
const seed = (page) =>
  page.addInitScript((rungs) => {
    const n = 30_000;
    localStorage.setItem("high-fives", String(n));
    localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
    const items = ["quiet-power-mittens"];
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items, found: [...items, ...rungs], held: null }));
  }, RUNGS);

const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.log(`pageerror ${e.message}`));
await seed(page);
await page.goto(`${base}/`);
const clap = page.locator("[data-high-five]");
await clap.waitFor();
await page.waitForTimeout(3000);
const frame = async () => {
  const box = await clap.boundingBox();
  return { box, around: { x: Math.max(0, box.x + box.width / 2 - 320), y: Math.max(0, box.y + box.height / 2 - 340), width: 640, height: 480 } };
};

if (!only || only === "controls") {
  await page.getByTestId("clap-skin-next").click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/controls.png`, clip: (await frame()).around });
  await page.screenshot({ path: `${out}/home.png` });
}

const skins = (only && only !== "controls" ? only : "sparks,hearts,fireworks,galaxy,snow,coins,bubbles,butterflies,ripples,backwards,stadium,ink").split(",");
for (const id of skins) {
  await page.evaluate(async (id) => (await import("/src/features/clapskins/choice.ts")).pickSkin(id), id);
  const { box, around } = await frame();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 3; i++) {
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(id === "snow" || id === "rain" ? 700 : 260);
  await page.screenshot({ path: `${out}/burst-${id}.png`, clip: around });
  await page.waitForTimeout(1200);
}

const svgs = await page.evaluate(async () => {
  const m = await import("/src/features/neighbor/mittens/cursors.ts");
  return ["default", "pointer", "text", "grab", "grabbing"].map((k) => m.cursorSvg(k));
});
const sheet = await browser.newPage({ viewport: { width: 720, height: 300 }, deviceScaleFactor: 1 });
await sheet.setContent(
  `<body style="margin:0;display:grid;grid-template-columns:repeat(5,144px);font:12px sans-serif">${["#05070f", "#f3f2ee"]
    .map((bg) => svgs.map((s) => `<div style="background:${bg};height:150px;display:grid;place-items:center"><div style="width:128px;height:128px">${s.replace('width="32" height="32"', 'width="128" height="128"')}</div></div>`).join(""))
    .join("")}</body>`,
);
await sheet.screenshot({ path: `${out}/cursors.png` });
await browser.close();
