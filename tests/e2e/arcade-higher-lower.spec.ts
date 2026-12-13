import { expect, test } from "../support/fixtures";
import { bestIsCoins, coinsAre, data, game, num, painted, solo } from "./casino";

const id = "higher-lower";

test.describe(id, () => {
  test("calls cards until a miss or a bank, and the shoe rail counts down", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await solo(page, id);
    await painted(page, id);
    const g = game(page, id);
    await page.keyboard.press("Space");
    await expect(g).toHaveAttribute("data-state", "guess");
    await coinsAre(page, id, 19);
    expect(await num(page, id, "left")).toBeLessThanOrEqual(18);
    for (let i = 0; i < 6; i++) {
      const card = await num(page, id, "card");
      await page.keyboard.press(card <= 4 ? "ArrowUp" : "ArrowDown");
      await expect(g).toHaveAttribute("data-state", /guess|settled/);
      if ((await data(page, id, "state")) === "settled" || (await num(page, id, "steps")) >= 1) break;
    }
    if ((await data(page, id, "state")) === "guess") {
      const pot = await num(page, id, "pot");
      await page.keyboard.press("Space");
      await expect(g).toHaveAttribute("data-state", "settled");
      await coinsAre(page, id, 19 + pot);
      await bestIsCoins(page, id);
    } else await coinsAre(page, id, 19);
  });
});
