import { expect, test } from "../support/fixtures";
import { colors, solo, stepAway } from "./arcade-frames";

test.describe.configure({ timeout: 60_000 });

test("chess sets up the board and plays a pawn", async ({ page }) => {
  const frame = await solo(page, "chess");
  await expect(frame.locator(".sq")).toHaveCount(64);
  await expect.poll(() => colors(page, page.getByTestId("arcade-stage"))).toBeGreaterThan(4);
  await frame.locator('.sq[aria-label^="e2,"]').click();
  await frame.locator('.sq[aria-label="e4"]').click();
  await expect(frame.locator('.sq[aria-label="e4, white pawn"]')).toBeVisible();
});

test("chess steps away on Escape and leaves nothing behind", async ({ page }) => {
  await stepAway(page, "chess", (frame) => frame.locator('.sq[aria-label^="e2,"]'));
});
