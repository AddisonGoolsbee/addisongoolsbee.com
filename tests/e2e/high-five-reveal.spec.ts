import { test, expect } from "../support/fixtures";
import { openHome, portraits, typeSecret, waitForEntrance } from "../support/site";
import type { Page } from "@playwright/test";

const highFive = (page: Page) => page.getByRole("button", { name: "High five" });
const found = (page: Page, id: string) => page.evaluate((id) => (window as any).__pocket.found(id) as boolean, id);

test("the tenth high five makes the portrait vanish at once and blows it apart from its centre", async ({ page }) => {
  await openHome(page);
  for (let i = 0; i < 9; i++) await highFive(page).click();
  await page.evaluate(() => {
    const w = window as any;
    new MutationObserver((records) => {
      for (const r of records)
        for (const n of r.addedNodes)
          if (n instanceof HTMLElement && n.dataset.testid === "high-five-flash") {
            const img = document.querySelector<HTMLImageElement>('img[data-portrait="particles"]')!;
            const f = n.getBoundingClientRect();
            const p = img.getBoundingClientRect();
            w.__blast = { flash: [f.left + f.width / 2, f.top + f.height / 2], portrait: [p.left + p.width / 2, p.top + p.height / 2], opacity: getComputedStyle(img).opacity };
          }
    }).observe(document.body, { childList: true });
  });
  await highFive(page).click();
  const blast = await page.waitForFunction(() => (window as any).__blast).then((h) => h.jsonValue());
  expect(blast.opacity).toBe("0");
  expect(Math.abs(blast.flash[0] - blast.portrait[0])).toBeLessThan(40);
  expect(Math.abs(blast.flash[1] - blast.portrait[1])).toBeLessThan(80);
  expect(Number(await page.getByTestId("high-five-confetti").getAttribute("data-pieces"))).toBeGreaterThanOrEqual(200);
  await expect(page.getByTestId("particle-portrait")).toHaveAttribute("data-motion", "moving");
});

test("your own lifetime high fives sit quietly beside the global count", async ({ page }) => {
  await openHome(page);
  await expect(page.getByTestId("my-high-fives")).toHaveCount(0);
  await highFive(page).click();
  await highFive(page).click();
  await expect(page.getByTestId("my-high-fives")).toHaveText("· 2 yours");
});

test("a silly edit to the stored count is a find of its own", async ({ page }) => {
  await openHome(page);
  expect(await found(page, "high-five-cooked")).toBe(false);
  await page.evaluate(() => localStorage.setItem("high-fives", "179000"));
  await highFive(page).click();
  await expect.poll(() => found(page, "high-five-cooked")).toBe(true);
  await expect(page.getByTestId("my-high-fives")).toHaveText("· 179,001 yours");
});

test("hand stars are the static stars swelling and shrinking, with no second moving layer", async ({ page }) => {
  await page.addInitScript(() => localStorage.getItem("high-fives") ?? localStorage.setItem("high-fives", "24"));
  await openHome(page);
  await highFive(page).click();
  const sprites = page.locator("[data-testid=starfield] .star[data-sprite]");
  await expect(sprites.first()).toHaveText("✋");
  expect(await sprites.first().evaluate((el) => getComputedStyle(el).animationName)).toBe("star-swell");
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const ink = await page.getByTestId("particles").evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let a = 0;
    for (let i = 3; i < d.length; i += 4) a += d[i];
    return a;
  });
  expect(ink).toBe(0);
});

for (const [w, h] of [
  [1280, 800],
  [390, 844],
]) {
  test(`the typed word sits optically centred on its card at ${w} wide`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await openHome(page);
    await waitForEntrance(page);
    await page.clock.install();
    await page.clock.pauseAt(Date.now() + 60_000);
    await typeSecret(page, "neon");
    const card = page.getByTestId("secret-typing-text");
    await expect(card).toHaveText("neon");
    const m = await card.evaluate((el) => {
      const cs = getComputedStyle(el);
      const g = document.createElement("canvas").getContext("2d")!;
      g.font = `${cs.fontWeight} ${cs.fontSize} Fredoka`;
      const x = g.measureText("x");
      const range = document.createRange();
      range.selectNodeContents(el);
      const text = range.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      const baseline = text.top + x.fontBoundingBoxAscent;
      return { band: baseline - x.actualBoundingBoxAscent / 2, mid: box.top + box.height / 2, family: cs.fontFamily, weight: cs.fontWeight };
    });
    expect(m.family.startsWith("Fredoka")).toBe(true);
    expect(m.weight).toBe("600");
    expect(Math.abs(m.band - m.mid)).toBeLessThan(1.5);
  });
}
