import { expect, test } from "../support/fixtures";
import { bestIsChips, game, num, painted, solo, throughRoom } from "./casino";

test.describe("reelstop", () => {
  test("spins five reels, stops each one yourself and pays the lines", async ({ page }) => {
    await solo(page, "reelstop");
    await painted(page, "reelstop");
    const g = game(page, "reelstop");
    await page.keyboard.press("Space");
    await expect(g).toHaveAttribute("data-state", "spinning");
    await expect(g).toHaveAttribute("data-running", "5");
    await page.keyboard.press("Digit3");
    await expect(g).toHaveAttribute("data-running", "4");
    for (const left of ["3", "2", "1", "0"]) {
      await page.keyboard.press("Space");
      await expect(g).toHaveAttribute("data-running", left);
    }
    await expect(g).toHaveAttribute("data-state", "settled");
    const win = await num(page, "reelstop", "win");
    await expect(g).toHaveAttribute("data-chips", String(475 + win));
    await bestIsChips(page, "reelstop");
  });

  test("a tap on a reel stops that reel", async ({ page }) => {
    await solo(page, "reelstop");
    await page.getByTestId("reelstop-spin").click();
    const g = game(page, "reelstop");
    await expect(g).toHaveAttribute("data-running", "5");
    const box = (await g.boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.22, box.y + box.height * 0.5);
    await expect(g).toHaveAttribute("data-running", "4");
  });

  test("stepping away from the cabinet mid spin lands the reels and pays", async ({ page }) => {
    await throughRoom(page, "reelstop", async () => {
      await page.keyboard.press("Space");
      await expect(game(page, "reelstop")).toHaveAttribute("data-state", "spinning");
    });
    await expect.poll(() => page.evaluate(() => localStorage.getItem("arcade:reelstop:best"))).toMatch(/^\d+$/);
  });
});
