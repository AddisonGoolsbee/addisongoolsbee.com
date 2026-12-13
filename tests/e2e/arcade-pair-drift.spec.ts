import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { bestIsCoins, coinsAre, data, game, num, painted, solo, tapAt, throughRoom } from "./casino";

const id = "pair-drift";

const findPair = (grid: string[]) => {
  for (let a = 0; a < grid.length; a++)
    for (const b of [a + 1, a + 5]) if (b < grid.length && (b === a + 5 || a % 5 !== 4) && grid[a] === grid[b]) return [a, b] as const;
  return null;
};

async function moveTo(page: Page, from: number, to: number) {
  if (from < 0) {
    await page.keyboard.press("ArrowRight");
    from = 0;
  }
  for (let i = from; i < to; i++) await page.keyboard.press("ArrowRight");
  for (let i = from; i > to; i--) await page.keyboard.press("ArrowLeft");
}

test.describe(id, () => {
  test("clears touching pairs with the keyboard until none are left and pays by what is left", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await solo(page, id);
    await painted(page, id);
    const g = game(page, id);
    await page.keyboard.press("Space");
    await expect(g).toHaveAttribute("data-state", /play|settled/);
    await coinsAre(page, id, 19);
    for (let i = 0; i < 20 && (await data(page, id, "state")) === "play"; i++) {
      await expect(g).toHaveAttribute("data-dealing", "false");
      const grid = (await data(page, id, "grid"))!.split(" ");
      const pair = findPair(grid);
      if (!pair) break;
      const cleared = await num(page, id, "cleared");
      await moveTo(page, await num(page, id, "cursor"), pair[0]);
      await page.keyboard.press("Space");
      await expect(g).toHaveAttribute("data-picked", String(pair[0]));
      await moveTo(page, pair[0], pair[1]);
      await page.keyboard.press("Space");
      await expect(g).toHaveAttribute("data-cleared", String(cleared + 1));
    }
    await expect(g).toHaveAttribute("data-state", "settled");
    const left = await num(page, id, "left");
    const gross = left === 0 ? 8 : left <= 4 ? 3 : left <= 10 ? 1 : 0;
    await coinsAre(page, id, 19 + gross);
    await bestIsCoins(page, id);
  });

  test("a tap picks the card under it", async ({ page }) => {
    await solo(page, id);
    await page.getByTestId(`${id}-deal`).click();
    const g = game(page, id);
    await expect(g).toHaveAttribute("data-state", "play");
    await expect.poll(async () => {
      await tapAt(page, id, 0.22, 0.258);
      return g.getAttribute("data-picked");
    }).toBe("0");
  });

  test("stepping away from the cabinet mid round settles it", async ({ page }) => {
    await throughRoom(page, id, async () => {
      await page.keyboard.press("Space");
      await expect(game(page, id)).toHaveAttribute("data-state", /play|settled/);
    });
    await expect.poll(() => page.evaluate(() => localStorage.getItem("arcade:pair-drift:best"))).toMatch(/^\d+$/);
  });
});
