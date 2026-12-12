import { expect, test } from "../support/fixtures";
import { bestIsChips, data, game, painted, solo, throughRoom } from "./casino";

test.describe("streak", () => {
  test("calls the likelier way until the streak ends or cashes out", async ({ page }) => {
    await solo(page, "streak");
    await painted(page, "streak");
    const g = game(page, "streak");
    await page.keyboard.press("Space");
    await expect(g).toHaveAttribute("data-state", "play");
    for (let i = 0; i < 3 && (await data(page, "streak", "state")) === "play"; i++) {
      const higher = Number(await data(page, "streak", "higher"));
      const lower = Number(await data(page, "streak", "lower"));
      const seen = await data(page, "streak", "card");
      await page.keyboard.press(lower && (!higher || lower < higher) ? "ArrowDown" : "ArrowUp");
      await expect.poll(async () => (await data(page, "streak", "state")) !== "reveal" && (await data(page, "streak", "card")) !== seen).toBe(true);
    }
    if ((await data(page, "streak", "state")) === "play") {
      const pot = Number(await data(page, "streak", "pot"));
      await page.getByTestId("streak-cash").click();
      await expect(g).toHaveAttribute("data-outcome", "cash");
      await expect(g).toHaveAttribute("data-chips", String(475 + pot));
    } else await expect(g).toHaveAttribute("data-outcome", "lose");
    await expect(g).toHaveAttribute("data-state", "settled");
    await bestIsChips(page, "streak");
  });

  test("cashes out a live streak when you step away from the cabinet", async ({ page }) => {
    await throughRoom(page, "streak", async () => {
      await page.keyboard.press("Space");
      await expect(game(page, "streak")).toHaveAttribute("data-state", "play");
    });
    await expect.poll(() => page.evaluate(() => localStorage.getItem("arcade:casino:chips"))).toBe("500");
  });
});
