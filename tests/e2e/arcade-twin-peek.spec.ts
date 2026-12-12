import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { coinsAre, data, game, num, painted, solo, tapAt, throughRoom } from "./casino";

const id = "twin-peek";

async function flip(page: Page, to: number) {
  let at = await num(page, id, "cursor");
  if (at < 0) {
    await page.keyboard.press("ArrowRight");
    at = 0;
  }
  for (; at < to; at++) await page.keyboard.press("ArrowRight");
  for (; at > to; at--) await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Space");
}

test.describe(id, () => {
  test("peeks, clears a board from memory, then misses out on the next one", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await solo(page, id);
    await painted(page, id);
    const g = game(page, id);
    await page.keyboard.press("Space");
    await expect(g).toHaveAttribute("data-state", "peek");
    await expect(g).toHaveAttribute("data-faces", /^[a-z]+( [a-z]+){5}$/);
    await coinsAre(page, id, 19);
    await expect(g).toHaveAttribute("data-state", "play");
    const faces = (await data(page, id, "faces"))!.split(" ");
    const left = faces.map((_, i) => i);
    while (left.length) {
      const a = left.shift()!;
      const b = left.splice(left.findIndex((k) => faces[k] === faces[a]), 1)[0];
      const done = await num(page, id, "done");
      await flip(page, a);
      await flip(page, b);
      await expect(g).toHaveAttribute("data-done", String(done + 2));
    }
    await coinsAre(page, id, 20);
    await expect(g).toHaveAttribute("data-board", "2");
    await expect(g).toHaveAttribute("data-state", "play");
    const next = (await data(page, id, "faces"))!.split(" ");
    const b = next.findIndex((f) => f !== next[0]);
    for (let miss = 1; miss <= 4; miss++) {
      await flip(page, 0);
      await flip(page, b);
      await expect(g).toHaveAttribute(miss <= 3 ? "data-misses" : "data-state", miss <= 3 ? String(miss) : "settled");
      if (miss <= 3) await expect(g).toHaveAttribute("data-open", "");
    }
    await expect(g).toHaveAttribute("data-outcome", "push");
    await coinsAre(page, id, 20);
  });

  test("a tap flips the card under it once the peek is over", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await solo(page, id);
    await page.getByTestId(`${id}-start`).click();
    const g = game(page, id);
    await expect(g).toHaveAttribute("data-state", "play");
    await tapAt(page, id, 0.45, 0.53 - 0.12);
    await expect(g).toHaveAttribute("data-open", "1");
  });

  test("plays on the cabinet", async ({ page }) => {
    await throughRoom(page, id, async () => {
      await page.keyboard.press("Space");
      await expect(game(page, id)).toHaveAttribute("data-state", "peek");
    });
    await expect.poll(() => page.evaluate(() => localStorage.getItem("arcade:coins:purse"))).toBe("19");
  });
});
