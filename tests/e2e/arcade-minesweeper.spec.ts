import { expect, test } from "../support/fixtures";
import { colors, solo, stepAway } from "./arcade-frames";

test.describe.configure({ timeout: 60_000 });

test("minesweeper loads on its stage and a click opens the field", async ({ page }) => {
  const frame = await solo(page, "minesweeper");
  const cells = frame.locator("#board .c");
  await expect(cells.first()).toBeVisible();
  await expect.poll(() => colors(page, page.getByTestId("arcade-stage"))).toBeGreaterThan(4);
  await expect(frame.locator("#board .c.open")).toHaveCount(0);
  await cells.nth(Math.floor((await cells.count()) / 2)).click();
  await expect(frame.locator("#board .c.open").first()).toBeVisible();
});

test("minesweeper steps away on Escape and leaves nothing behind", async ({ page }) => {
  await stepAway(page, "minesweeper", (frame) => frame.locator("#board .c").first());
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("minesweeper opens the field on a tap", async ({ page }) => {
    const frame = await solo(page, "minesweeper");
    const cells = frame.locator("#board .c");
    await expect(cells).toHaveCount(81);
    await cells.nth(40).tap();
    await expect(frame.locator("#board .c.open").first()).toBeVisible();
  });
});
