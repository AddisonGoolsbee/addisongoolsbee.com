import { expect, test } from "../support/fixtures";
import { bestIsCoins, coinsAre, game, num, painted, solo, tapAt, throughRoom } from "./casino";

const id = "reel-snap";

test.describe(id, () => {
  test("lights two lines, spins, stops the reels left to right and pays the lines", async ({ page }) => {
    await solo(page, id);
    await painted(page, id);
    const g = game(page, id);
    await page.keyboard.press("Equal");
    await expect(g).toHaveAttribute("data-bet", "2");
    await page.keyboard.press("Space");
    await expect(g).toHaveAttribute("data-state", "spinning");
    await expect(g).toHaveAttribute("data-running", "3");
    await coinsAre(page, id, 18);
    for (const left of ["2", "1", "0"]) {
      await page.keyboard.press("Space");
      await expect(g).toHaveAttribute("data-running", left);
    }
    await expect(g).toHaveAttribute("data-state", "settled");
    await coinsAre(page, id, 18 + (await num(page, id, "win")));
    await bestIsCoins(page, id);
  });

  test("a tap on the reels stops the next one", async ({ page }) => {
    await solo(page, id);
    await page.getByTestId(`${id}-spin`).click();
    const g = game(page, id);
    await expect(g).toHaveAttribute("data-running", "3");
    await tapAt(page, id, 0.5, 0.5);
    await expect(g).toHaveAttribute("data-running", "2");
  });

  test("stepping away mid spin lands the reels and pays", async ({ page }) => {
    await throughRoom(page, id, async () => {
      await page.keyboard.press("Space");
      await expect(game(page, id)).toHaveAttribute("data-state", "spinning");
    });
    await expect.poll(() => page.evaluate(() => localStorage.getItem("arcade:reel-snap:best"))).toMatch(/^\d+$/);
  });
});
