import { expect, test } from "../support/fixtures";
import { bestIsCoins, coinsAre, game, num, painted, solo, tapAt, throughRoom } from "./casino";

const id = "dome-shuffle";

test.describe(id, () => {
  test("follows the gem, doubles once, then banks the pot", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await solo(page, id);
    await painted(page, id);
    const g = game(page, id);
    await page.keyboard.press("Space");
    await expect(g).toHaveAttribute("data-state", "show");
    await coinsAre(page, id, 19);
    await expect(g).toHaveAttribute("data-state", "pick");
    await page.keyboard.press(`Digit${(await num(page, id, "gem")) + 1}`);
    await expect(g).toHaveAttribute("data-state", "won");
    await expect(g).toHaveAttribute("data-pot", "2");
    await page.keyboard.press("Space");
    await expect(g).toHaveAttribute("data-state", "pick", { timeout: 8000 });
    await page.keyboard.press(`Digit${(await num(page, id, "gem")) + 1}`);
    await expect(g).toHaveAttribute("data-pot", "4");
    await page.getByTestId(`${id}-take`).click();
    await expect(g).toHaveAttribute("data-state", "settled");
    await coinsAre(page, id, 23);
    await bestIsCoins(page, id);
  });

  test("a tap on the wrong dome loses the stake", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await solo(page, id);
    await page.getByTestId(`${id}-play`).click();
    const g = game(page, id);
    await expect(g).toHaveAttribute("data-state", "pick");
    const wrong = ((await num(page, id, "gem")) + 1) % 3;
    await tapAt(page, id, [0.28, 0.5, 0.72][wrong], 0.55);
    await expect(g).toHaveAttribute("data-outcome", "lose");
    await expect(g).toHaveAttribute("data-chosen", String(wrong));
    await coinsAre(page, id, 19);
  });

  test("stepping away before a pick hands the stake back", async ({ page }) => {
    await throughRoom(page, id, async () => {
      await page.keyboard.press("Space");
      await expect(game(page, id)).toHaveAttribute("data-state", /show|shuffle/);
    });
    await expect.poll(() => page.evaluate(() => localStorage.getItem("arcade:coins:purse"))).toBe("20");
  });
});
