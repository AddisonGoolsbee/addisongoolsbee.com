import { expect, test } from "../support/fixtures";
import { coinsAre, data, game, painted, solo, tapAt } from "./casino";

const id = "reel-snap";

test.describe(id, () => {
  test("spins for the bet and stops each reel where you press, by key and by click", async ({ page }) => {
    await solo(page, id);
    await painted(page, id);
    const g = game(page, id);
    await page.keyboard.press("Space");
    await expect(g).toHaveAttribute("data-state", "spinning");
    await coinsAre(page, id, 19);
    await expect(g).toHaveAttribute("data-running", "3");
    await page.keyboard.press("Space");
    await expect(g).toHaveAttribute("data-running", "2");
    await tapAt(page, id, 0.37, 0.5);
    await expect(g).toHaveAttribute("data-running", "1");
    await page.keyboard.press("Space");
    await expect(g).toHaveAttribute("data-state", "settled");
    const landed = (await data(page, id, "landed"))!.split(" ");
    expect(landed).toHaveLength(3);
    const won = Number(await data(page, id, "win"));
    expect(won > 0).toBe(landed[0] === landed[1] && landed[1] === landed[2]);
    await coinsAre(page, id, 19 + won);
  });
});
