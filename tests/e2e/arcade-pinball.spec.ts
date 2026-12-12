import { expect, test } from "../support/fixtures";
import { colors, solo, stepAway } from "./arcade-frames";

test.describe.configure({ timeout: 60_000 });

test("pinball draws its table and play starts a ball", async ({ page }) => {
  const frame = await solo(page, "pinball");
  const play = frame.getByText("PLAY", { exact: true });
  await expect(play).toBeVisible({ timeout: 20_000 });
  expect(await colors(page, frame.locator("canvas").first())).toBeGreaterThan(4);
  await play.click();
  await expect(play).toBeHidden();
});

test("pinball steps away on Escape and leaves nothing behind", async ({ page }) => {
  await stepAway(page, "pinball", (frame) => frame.getByText("PLAY", { exact: true }));
});
