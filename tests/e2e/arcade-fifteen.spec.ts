import { expect, test } from "../support/fixtures";
import { colors, solo, stepAway } from "./arcade-frames";

test.describe.configure({ timeout: 60_000 });

test("fifteen draws its tiles and an arrow key slides one", async ({ page }) => {
  const frame = await solo(page, "fifteen");
  const canvas = frame.locator("#puzzlecanvas");
  const status = frame.locator("#statusbar");
  await expect(status).toHaveText("Moves: 0");
  expect(await colors(page, canvas)).toBeGreaterThan(3);
  for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]) {
    if ((await status.textContent()) !== "Moves: 0") break;
    await canvas.press(key);
  }
  await expect(status).toHaveText("Moves: 1");
});

test("fifteen steps away on Escape and leaves nothing behind", async ({ page }) => {
  await stepAway(page, "fifteen", (frame) => frame.locator("#statusbar", { hasText: "Moves" }));
});
