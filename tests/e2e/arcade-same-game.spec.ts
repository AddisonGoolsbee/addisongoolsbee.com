import { expect, test } from "../support/fixtures";
import { colors, inFrames, solo, stepAway } from "./arcade-frames";

test.describe.configure({ timeout: 60_000 });

test("same game selects a group and clears it for points", async ({ page }) => {
  const frame = await solo(page, "same-game");
  const canvas = frame.locator("#puzzlecanvas");
  const status = frame.locator("#statusbar");
  await expect(status).toHaveText("Score: 0");
  await expect.poll(() => colors(page, canvas)).toBeGreaterThan(3);
  const box = (await canvas.boundingBox())!;
  let at = { x: 0, y: 0 };
  const scoring = /Selected: \d+ \([1-9]\d*\)/;
  for (let i = 0; i < 25 && !scoring.test((await status.textContent()) ?? ""); i++) {
    at = { x: box.width * (0.18 + 0.16 * (i % 5)), y: box.height * (0.18 + 0.16 * Math.floor(i / 5)) };
    await canvas.click({ position: at });
    await inFrames(frame, 3);
  }
  await expect(status).toHaveText(scoring);
  await inFrames(frame, 4);
  await canvas.click({ position: at });
  await expect(status).toHaveText(/^Score: [1-9]\d*/);
});

test("same game steps away on Escape and leaves nothing behind", async ({ page }) => {
  await stepAway(page, "same-game", (frame) => frame.locator("#statusbar", { hasText: "Score" }));
});
