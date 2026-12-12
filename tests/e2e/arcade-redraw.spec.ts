import { expect, test } from "../support/fixtures";
import { bestIsChips, game, painted, solo, throughRoom } from "./casino";

test.describe("redraw", () => {
  test("deals five each, holds and redraws, then settles against the house", async ({ page }) => {
    await solo(page, "redraw");
    await painted(page, "redraw");
    const g = game(page, "redraw");
    await page.keyboard.press("Space");
    await expect(g).toHaveAttribute("data-state", "hold");
    const dealt = (await g.getAttribute("data-hand"))!.split(" ");
    await page.keyboard.press("Digit1");
    await page.keyboard.press("Digit3");
    await page.keyboard.press("Digit3");
    await page.keyboard.press("Digit5");
    await expect(g).toHaveAttribute("data-held", "10001");
    await page.keyboard.press("Space");
    await expect(g).toHaveAttribute("data-state", "settled");
    const after = (await g.getAttribute("data-hand"))!.split(" ");
    expect([after[0], after[4]]).toEqual([dealt[0], dealt[4]]);
    await expect(g).toHaveAttribute("data-house", /.+/);
    await expect(g).toHaveAttribute("data-outcome", /win|lose|push/);
    await bestIsChips(page, "redraw");
  });

  test("holds by tapping a card", async ({ page }) => {
    await solo(page, "redraw");
    await page.getByTestId("redraw-deal").click();
    const g = game(page, "redraw");
    await expect(g).toHaveAttribute("data-state", "hold");
    const box = (await g.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.68);
    await expect(g).toHaveAttribute("data-held", "00100");
  });

  test("plays on the cabinet and settles a held hand when you step away", async ({ page }) => {
    await throughRoom(page, "redraw", async () => {
      await page.keyboard.press("Space");
      await expect(game(page, "redraw")).toHaveAttribute("data-state", "hold");
    });
    await expect.poll(() => page.evaluate(() => localStorage.getItem("arcade:redraw:best"))).toMatch(/^\d+$/);
  });
});
