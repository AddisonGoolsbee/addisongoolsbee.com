import { expect, test } from "../support/fixtures";
import { bestIsCoins, coinsAre, game, num, painted, solo, tapAt, throughRoom } from "./casino";

const id = "lamp-loop";

test.describe(id, () => {
  test("places coins on a row and a picture, clears them, then runs the lamp and pays the row", async ({ page }) => {
    await solo(page, id);
    await painted(page, id);
    const g = game(page, id);
    await expect(page.getByTestId(`${id}-go`)).toBeDisabled();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Digit6");
    await expect(g).toHaveAttribute("data-table", "2");
    await coinsAre(page, id, 18);
    await page.keyboard.press("KeyX");
    await expect(g).toHaveAttribute("data-table", "0");
    await coinsAre(page, id, 20);
    await page.keyboard.press("ArrowUp");
    await expect(g).toHaveAttribute("data-bets", "side:top=1");
    await page.keyboard.press("Space");
    await expect(g).toHaveAttribute("data-state", "running");
    await expect(g).toHaveAttribute("data-state", "settled", { timeout: 8000 });
    const landed = await num(page, id, "landed");
    expect(landed).toBeGreaterThanOrEqual(0);
    expect(landed).toBeLessThan(16);
    await coinsAre(page, id, 19 + (landed <= 4 ? 3 : 0));
    await bestIsCoins(page, id);
    await page.getByTestId(`${id}-rebet`).click();
    await expect(g).toHaveAttribute("data-bets", "side:top=1");
  });

  test("a tap on a corner lamp bets on that corner and the bet coins set how many go down", async ({ page }) => {
    await solo(page, id);
    await page.getByTestId(`${id}-bet`).click();
    await expect(game(page, id)).toHaveAttribute("data-bet", "2");
    await tapAt(page, id, 0.278, 0.264);
    await expect(game(page, id)).toHaveAttribute("data-bets", "corner:0=2");
    await coinsAre(page, id, 18);
  });

  test("stepping away from the cabinet mid run lands the lamp and pays", async ({ page }) => {
    await throughRoom(page, id, async () => {
      await page.keyboard.press("ArrowLeft");
      await page.keyboard.press("Space");
      await expect(game(page, id)).toHaveAttribute("data-state", "running");
    });
    await expect.poll(() => page.evaluate(() => localStorage.getItem("arcade:lamp-loop:best"))).toMatch(/^\d+$/);
  });
});
