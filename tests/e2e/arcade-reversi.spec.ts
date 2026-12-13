import { expect, test } from "../support/fixtures";
import { colors, solo, stepAway } from "./arcade-frames";

test.describe.configure({ timeout: 60_000 });

test("reversi sets up four discs and a move flips one", async ({ page }) => {
  const frame = await solo(page, "reversi");
  await expect(frame.locator(".rv-disc")).toHaveCount(4);
  await expect.poll(() => colors(page, page.getByTestId("arcade-stage"))).toBeGreaterThan(4);
  await frame.locator(".rv-cell.hint").first().click();
  await expect(frame.locator("#score-b")).toHaveText("4");
});

test("reversi steps away on Escape and leaves nothing behind", async ({ page }) => {
  await stepAway(page, "reversi", (frame) => frame.locator(".rv-disc").first());
});
