import { expect, test } from "../support/fixtures";
import { bestIsChips, data, game, num, painted, solo, throughRoom } from "./casino";

const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

test.describe("moonwheel", () => {
  test("takes chips on the board and the wheel, spins and pays what landed", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await solo(page, "moonwheel");
    await painted(page, "moonwheel");
    const g = game(page, "moonwheel");
    await expect(page.getByTestId("moonwheel-spin")).toBeDisabled();
    await page.getByTestId("moonwheel-spot-red").click();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(g).toHaveAttribute("data-staked", "50");
    await expect(g).toHaveAttribute("data-chips", "450");
    const pick = await num(page, "moonwheel", "pick");
    await page.keyboard.press("Space");
    await expect(g).toHaveAttribute("data-state", "spinning");
    await expect(g).toHaveAttribute("data-state", "settled");
    const result = await num(page, "moonwheel", "result");
    const gross = (RED.has(result) ? 50 : 0) + (result === pick ? 900 : 0);
    await expect(g).toHaveAttribute("data-chips", String(450 + gross));
    await bestIsChips(page, "moonwheel");
  });

  test("clears the board back into your stack", async ({ page }) => {
    await solo(page, "moonwheel");
    const g = game(page, "moonwheel");
    await page.getByTestId("moonwheel-spot-dozen2").click();
    await page.getByTestId("moonwheel-spot-dozen2").click();
    await expect(g).toHaveAttribute("data-bets", /^dozen:13-.*=50$/);
    await page.keyboard.press("KeyC");
    await expect(g).toHaveAttribute("data-staked", "0");
    await expect(g).toHaveAttribute("data-chips", "500");
    expect(await data(page, "moonwheel", "bets")).toBe("");
  });

  test("a tap on a pocket bets on that number", async ({ page }) => {
    await solo(page, "moonwheel");
    const g = game(page, "moonwheel");
    const box = (await g.boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.29, box.y + box.height * 0.53 - box.width * 0.2);
    await expect(g).toHaveAttribute("data-bets", /^straight:\d+=25$/);
  });

  test("hands unspun chips back when you step away from the cabinet", async ({ page }) => {
    await throughRoom(page, "moonwheel", async () => {
      await page.getByTestId("moonwheel-spot-odd").click();
      await expect(game(page, "moonwheel")).toHaveAttribute("data-chips", "475");
    });
    await expect.poll(() => page.evaluate(() => localStorage.getItem("arcade:casino:chips"))).toBe("500");
  });
});
