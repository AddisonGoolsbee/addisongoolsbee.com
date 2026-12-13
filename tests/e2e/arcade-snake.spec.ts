import { expect, test } from "../support/fixtures";
import { colors, solo, stepAway } from "./arcade-frames";

test.describe.configure({ timeout: 60_000 });

test("snake starts on a key, runs into the wall and posts its score", async ({ page }) => {
  const frame = await solo(page, "snake");
  const board = frame.locator("#board");
  await expect(board).toBeVisible();
  await expect.poll(() => colors(page, page.getByTestId("arcade-stage"))).toBeGreaterThan(4);
  await expect(frame.locator("#play-btn")).toHaveText("▶ play");
  await board.press("ArrowUp");
  await expect(frame.locator("#play-btn")).toHaveText("❚❚ pause");
  await expect(frame.locator("#status .bad")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", /^\d+$/);
});

test("snake steps away on Escape and leaves nothing behind", async ({ page }) => {
  await stepAway(page, "snake", (frame) => frame.locator("#board"));
});
