import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { bestIsCoins, coinsAre, game, num, painted, solo } from "./casino";

const id = "twin-peek";

async function flip(page: Page, to: number) {
  const at = await num(page, id, "cursor");
  const dx = (to % 4) - (at % 4);
  const dy = Math.floor(to / 4) - Math.floor(at / 4);
  for (let i = 0; i < Math.abs(dx); i++) await page.keyboard.press(dx > 0 ? "ArrowRight" : "ArrowLeft");
  for (let i = 0; i < Math.abs(dy); i++) await page.keyboard.press(dy > 0 ? "ArrowDown" : "ArrowUp");
  await page.keyboard.press("Space");
}

async function deal(page: Page) {
  await game(page, id).evaluate((el) => {
    const w = window as unknown as { __peeked?: string };
    delete w.__peeked;
    new MutationObserver(() => {
      if (el.getAttribute("data-state") === "peek") w.__peeked ??= el.getAttribute("data-faces") ?? "";
    }).observe(el, { attributes: true, attributeFilter: ["data-state", "data-faces"] });
  });
  await page.keyboard.press("Space");
  const handle = await page.waitForFunction(() => (window as unknown as { __peeked?: string }).__peeked);
  return ((await handle.jsonValue()) as string).split(" ");
}

test.describe(id, () => {
  test("shows the board, hides it, and pays a clean board three times the stake", { tag: "@realtime" }, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await solo(page, id);
    await painted(page, id);
    const g = game(page, id);
    const faces = await deal(page);
    expect(faces).toHaveLength(16);
    await coinsAre(page, id, 19);
    await expect(g).toHaveAttribute("data-state", "play");
    await expect(g).toHaveAttribute("data-faces", "");
    const left = faces.map((_, i) => i);
    while (left.length) {
      const a = left.shift()!;
      const b = left.splice(left.findIndex((k) => faces[k] === faces[a]), 1)[0];
      const done = await num(page, id, "done");
      await flip(page, a);
      await flip(page, b);
      await expect(g).toHaveAttribute("data-done", String(done + 2));
    }
    await expect(g).toHaveAttribute("data-state", "settled");
    await coinsAre(page, id, 22);
    await bestIsCoins(page, id);
  });

  test("a miss turns both cards back and counts against the board", { tag: "@realtime" }, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await solo(page, id);
    const g = game(page, id);
    const faces = await deal(page);
    await expect(g).toHaveAttribute("data-state", "play");
    const b = faces.findIndex((f, i) => i > 0 && f !== faces[0]);
    await flip(page, 0);
    await flip(page, b);
    await expect(g).toHaveAttribute("data-misses", "1");
    await expect(g).toHaveAttribute("data-open", "");
  });
});
