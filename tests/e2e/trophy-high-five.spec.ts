import { expect, test } from "../support/fixtures";

test.use({ lite: false });

const SIZES: [number, number][] = [
  [360, 800],
  [375, 667],
  [390, 844],
  [412, 915],
  [430, 932],
  [768, 1024],
  [820, 1180],
  [1024, 768],
  [1024, 1366],
  [1180, 820],
  [1280, 720],
  [1280, 800],
  [1366, 768],
  [1440, 900],
  [1536, 864],
  [1920, 1080],
  [2560, 1440],
];
const SHOTS = process.env.TROPHY_SHOTS;
const MARGIN = 8;

const GROUPS: [string, [number, number][]][] = [
  ["phone", SIZES.slice(0, 5)],
  ["tablet", SIZES.slice(5, 10)],
  ["laptop and desktop", SIZES.slice(10)],
];

for (const [group, sizes] of GROUPS)
  test(`the ten million high five sits whole on screen above its name at every ${group} size`, { tag: "@draw" }, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.waitForFunction(() => !!(window as unknown as { __trophies?: object }).__trophies);
    const rows: string[] = [];
    for (const [w, h] of sizes) {
      await page.setViewportSize({ width: w, height: h });
      await page.evaluate(() => {
        const t = (window as unknown as { __trophies: { reset(): void; award(id: string): boolean } }).__trophies;
        t.reset();
        t.award("ten-million");
      });
      const moment = page.getByTestId("trophy-moment");
      await expect(moment).toHaveCount(1);
      await page.waitForFunction(() => Number(document.querySelector<HTMLElement>("[data-testid=trophy-moment] canvas")?.style.opacity) > 0.95, null, { timeout: 10_000 });
      const label = (await page.getByTestId("trophy-moment-name").locator("..").boundingBox())!;
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/moment-${w}x${h}.png` });
      await page.evaluate(() => {
        const canvas = document.querySelector<HTMLElement>("[data-testid=trophy-moment] canvas")!;
        document.documentElement.style.visibility = "hidden";
        canvas.style.visibility = "visible";
        canvas.style.background = "#ff00ff";
      });
      const png = await page.getByTestId("trophy-moment").locator("canvas").screenshot();
      const box = await page.evaluate(async (data) => {
        const img = new Image();
        img.src = `data:image/png;base64,${data}`;
        await img.decode();
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext("2d")!;
        g.drawImage(img, 0, 0);
        const px = g.getImageData(0, 0, c.width, c.height).data;
        let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
        for (let y = 0; y < c.height; y++)
          for (let x = 0; x < c.width; x++) {
            const i = (y * c.width + x) * 4;
            if (Math.abs(px[i] - 255) + px[i + 1] + Math.abs(px[i + 2] - 255) < 60) continue;
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
          }
        return { x0, y0, x1, y1, scale: img.width / innerWidth };
      }, png.toString("base64"));
      const k = box.scale;
      const trophy = { left: box.x0 / k, top: box.y0 / k, right: box.x1 / k, bottom: box.y1 / k };
      rows.push(`${w}x${h} trophy ${trophy.left.toFixed(0)},${trophy.top.toFixed(0)} to ${trophy.right.toFixed(0)},${trophy.bottom.toFixed(0)} label top ${label.y.toFixed(0)} gap ${(label.y - trophy.bottom).toFixed(0)}`);
      expect(trophy.right - trophy.left, `${w}x${h}`).toBeGreaterThan(Math.min(w, h) * 0.15);
      expect(trophy.left, `${w}x${h}`).toBeGreaterThan(MARGIN);
      expect(trophy.top, `${w}x${h}`).toBeGreaterThan(MARGIN);
      expect(trophy.right, `${w}x${h}`).toBeLessThan(w - MARGIN);
      expect(trophy.bottom, `${w}x${h}`).toBeLessThan(label.y);
      await page.evaluate(() => (document.documentElement.style.visibility = ""));
      await expect(moment).toHaveCount(0, { timeout: 10_000 });
    }
    console.log(rows.join("\n"));
  });
