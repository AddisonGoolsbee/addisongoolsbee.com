import { expect, test } from "../support/fixtures";
import { colors, solo, stepAway } from "./arcade-frames";

test.describe.configure({ timeout: 60_000 });

test("micro racer draws its track and play starts the race", async ({ page }) => {
  const frame = await solo(page, "micro-racer");
  const play = frame.getByText("PLAY", { exact: true });
  await expect(play).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => colors(page, frame.locator("canvas").first())).toBeGreaterThan(4);
  await play.click();
  await expect(play).toBeHidden();
});

test("micro racer steps away on Escape and leaves nothing behind", async ({ page }) => {
  await stepAway(page, "micro-racer", (frame) => frame.getByText("PLAY", { exact: true }));
});
