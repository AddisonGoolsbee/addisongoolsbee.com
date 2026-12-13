import { expect, test } from "../support/fixtures";
import { bestIsCoins, coinsAre, data, game, loopsStopped, num, painted, seed, solo, tapAt, throughRoom, watchLoops } from "./casino";

const id = "hold-five";

test.describe(id, () => {
  test("antes a coin, raises once, holds, redraws and keeps the coin count as the best", async ({ page }) => {
    await solo(page, id);
    await painted(page, id);
    await expect(page.getByTestId("arcade-stage").getByText(/click|press|drag|swipe|tap to|WASD/i)).toHaveCount(0);
    const g = game(page, id);
    await page.keyboard.press("Space");
    await expect(g).toHaveAttribute("data-state", "hold");
    await coinsAre(page, id, 19);
    await expect(g).toHaveAttribute("data-hand", /^[a-z]+( [a-z]+){4}$/);
    await page.keyboard.press("KeyB");
    await expect(g).toHaveAttribute("data-pot", "2");
    await expect(page.getByTestId(`${id}-raise`)).toBeDisabled();
    await page.keyboard.press("Digit1");
    await page.keyboard.press("Digit3");
    await expect(g).toHaveAttribute("data-held", "10100");
    const kept = (await data(page, id, "hand"))!.split(" ");
    await page.keyboard.press("Space");
    await expect(g).toHaveAttribute("data-state", "settled");
    const now = (await data(page, id, "hand"))!.split(" ");
    expect([now[0], now[2]]).toEqual([kept[0], kept[2]]);
    const outcome = await data(page, id, "outcome");
    expect(outcome).toMatch(/win|push|lose/);
    const coins = await num(page, id, "coins");
    if (outcome === "lose") expect(coins).toBe(18);
    else expect(coins).toBeGreaterThanOrEqual(20);
    await bestIsCoins(page, id);
  });

  test("a tap holds the card under it and the bet coins raise mid hand", async ({ page }) => {
    await solo(page, id);
    await page.getByTestId(`${id}-deal`).click();
    const g = game(page, id);
    await expect(g).toHaveAttribute("data-state", "hold");
    await tapAt(page, id, 0.5, 0.73);
    await expect(g).toHaveAttribute("data-held", "00100");
    await page.getByTestId(`${id}-bet`).click();
    await expect(g).toHaveAttribute("data-pot", "2");
    await coinsAre(page, id, 18);
  });

  test("shares one purse across the casino and drops coins back in after a wait when broke", async ({ page }) => {
    await seed(page, { "arcade:coins:purse": "0", "arcade:coins:broke-at": String(Date.now()) });
    await solo(page, id);
    const g = game(page, id);
    await expect(g).toHaveAttribute("data-broke", "true");
    await expect(page.getByTestId(`${id}-deal`)).toBeDisabled();
    await page.evaluate(() => localStorage.setItem("arcade:coins:broke-at", String(Date.now() - 90_000)));
    await expect(g).toHaveAttribute("data-broke", "false");
    await coinsAre(page, id, 5);
    await page.goto("/arcade?solo=dome-shuffle");
    await coinsAre(page, "dome-shuffle", 5);
  });

  test("on the cabinet, stepping away mid hand settles it and stops every loop and sound", async ({ page }) => {
    await watchLoops(page);
    await throughRoom(page, id, async () => {
      await page.keyboard.press("Space");
      await expect(game(page, id)).toHaveAttribute("data-state", /dealing|hold/);
    });
    await expect.poll(() => page.evaluate(() => localStorage.getItem("arcade:hold-five:best"))).toMatch(/^\d+$/);
    await loopsStopped(page);
  });
});
