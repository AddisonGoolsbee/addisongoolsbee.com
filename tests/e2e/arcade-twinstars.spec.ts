import { expect, test } from "../support/fixtures";
import { bestIsChips, game, num, painted, solo, throughRoom } from "./casino";

test.describe("twinstars", () => {
  test("flips pairs with the keyboard until the moves run out or the board clears", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await solo(page, "twinstars");
    await painted(page, "twinstars");
    const g = game(page, "twinstars");
    await page.keyboard.press("Space");
    await expect(g).toHaveAttribute("data-state", "play");
    await expect(g).toHaveAttribute("data-moves", "14");
    for (let i = 0; i < 40 && (await g.getAttribute("data-state")) !== "settled"; i++) {
      const moves = await num(page, "twinstars", "moves");
      const open = (await g.getAttribute("data-open"))!;
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("Space");
      await expect.poll(async () => (await g.getAttribute("data-state")) === "settled" || (await num(page, "twinstars", "moves")) !== moves || (await g.getAttribute("data-open")) !== open).toBe(true);
    }
    await expect(g).toHaveAttribute("data-state", "settled");
    const pairs = await num(page, "twinstars", "pairs");
    expect(pairs === 9 || (await num(page, "twinstars", "moves")) === 0).toBe(true);
    await expect(g).toHaveAttribute("data-faces", /^[a-z]+( [a-z]+){17}$/);
    await bestIsChips(page, "twinstars");
  });

  test("a tap flips the tile under it", async ({ page }) => {
    await solo(page, "twinstars");
    await page.getByTestId("twinstars-deal").click();
    const g = game(page, "twinstars");
    await expect(g).toHaveAttribute("data-state", "play");
    const box = (await g.boundingBox())!;
    await expect.poll(async () => {
      await page.mouse.click(box.x + box.width / 2 - box.width * 0.067, box.y + box.height * 0.53);
      return g.getAttribute("data-open");
    }).toBe("8");
  });

  test("plays on the cabinet", async ({ page }) => {
    await throughRoom(page, "twinstars", async () => {
      await page.keyboard.press("Space");
      await expect(game(page, "twinstars")).toHaveAttribute("data-state", "play");
    });
    await expect.poll(() => page.evaluate(() => localStorage.getItem("arcade:twinstars:best"))).toBe("475");
  });
});
