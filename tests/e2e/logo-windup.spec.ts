import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { openHome, waitForEntrance } from "../support/site";

const logo = (page: Page) => page.getByAltText("logo", { exact: true });
const found = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("pocket") ?? "{}").found ?? []) as string[]);
const spun = (page: Page) => logo(page).evaluate((img) => img.style.rotate);

test("holding the cursor on the logo winds it up until the star spins loose, flies around and comes home, and a second wind splits it in five", async ({ page }) => {
  test.setTimeout(100_000);
  await openHome(page);
  await waitForEntrance(page);
  await logo(page).hover();
  await page.waitForTimeout(3_500);
  expect(await spun(page)).toBe("");
  await page.mouse.move(600, 500);
  await logo(page).hover();
  await page.waitForTimeout(4_000);
  expect(await spun(page)).toBe("");
  await expect.poll(() => spun(page), { timeout: 4_000 }).not.toBe("");
  await expect(page.locator("[data-loose]")).toHaveCount(1, { timeout: 12_000 });
  await expect(logo(page)).toHaveCSS("visibility", "hidden");
  expect(await found(page)).toContain("wound-up");
  const path = await page.locator("[data-loose]").evaluate(
    (el) =>
      new Promise<number>((done) => {
        const at = () => new DOMMatrix(getComputedStyle(el).transform);
        const start = at();
        setTimeout(() => done(Math.hypot(at().e - start.e, at().f - start.f)), 400);
      }),
  );
  expect(path).toBeGreaterThan(100);
  await expect(page.locator("[data-loose]")).toHaveCount(0, { timeout: 12_000 });
  await expect(logo(page)).toHaveCSS("visibility", "visible");
  await expect(page.locator("[data-loose]")).toHaveCount(5, { timeout: 16_000 });
  expect(await found(page)).toContain("five-points");
  await page.mouse.move(600, 500);
  await expect(page.locator("[data-loose]")).toHaveCount(0, { timeout: 15_000 });
  await expect.poll(() => spun(page), { timeout: 5_000 }).toBe("");
});

test.describe("on a touch phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("pressing and holding the logo winds it up the same way and the long press does not reload the page", async ({ page }) => {
    test.setTimeout(60_000);
    await openHome(page);
    await waitForEntrance(page);
    const box = (await logo(page).boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const point = [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }];
    await page.evaluate(() => ((window as unknown as { __stay: boolean }).__stay = true));
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point });
    await expect(page.locator("[data-loose]")).toHaveCount(1, { timeout: 20_000 });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    expect(await found(page)).toContain("wound-up");
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as unknown as { __stay?: boolean }).__stay)).toBe(true);
  });
});
