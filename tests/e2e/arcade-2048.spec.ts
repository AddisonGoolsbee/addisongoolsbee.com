import { expect, test } from "../support/fixtures";
import { distinctColors, exitsSolo, gameFrame, stepsAway } from "./arcade-frame-kit";

const tiles = (frame: import("@playwright/test").Frame) => frame.evaluate(() => document.querySelector(".tile-container")!.innerHTML);

test.describe("2048", () => {
  test("loads its board, moves on an arrow key and keeps its storage under arcade:2048", async ({ page }) => {
    await page.goto("/arcade?solo=2048");
    const frame = await gameFrame(page, "2048");
    await expect(frame.locator(".tile")).toHaveCount(2);
    expect(await distinctColors(page)).toBeGreaterThan(4);
    const before = await tiles(frame);
    await page.getByTestId("arcade-frame").focus();
    for (const key of ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"]) await page.keyboard.press(key);
    await expect.poll(() => tiles(frame)).not.toBe(before);
    const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => /game|best/i.test(k)));
    expect(keys.every((k) => k.startsWith("arcade:2048:"))).toBe(true);
    expect(keys).toContain("arcade:2048:gameState");
  });

  test("reaching the 2048 tile reports the score", async ({ page }) => {
    await page.addInitScript(() => {
      const cells = Array.from({ length: 4 }, (_, x) => Array.from({ length: 4 }, (_, y) => (y === 0 && x < 2 ? { position: { x, y }, value: 1024 } : null)));
      localStorage.setItem("arcade:2048:gameState", JSON.stringify({ grid: { size: 4, cells }, score: 0, over: false, won: false, keepPlaying: false }));
    });
    await page.goto("/arcade?solo=2048");
    const frame = await gameFrame(page, "2048");
    await expect(frame.locator(".tile-1024")).toHaveCount(2);
    await page.getByTestId("arcade-frame").focus();
    await page.keyboard.press("ArrowLeft");
    await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", "2048");
  });

  exitsSolo("2048");
  stepsAway("2048", (frame) => expect(frame.locator(".tile").first()).toBeAttached());
});
