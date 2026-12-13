import { expect, test } from "../support/fixtures";
import { colors, solo, stepAway } from "./arcade-frames";

test.describe.configure({ timeout: 60_000 });

test("klondike deals and turns a card from the stock", async ({ page }) => {
  const frame = await solo(page, "klondike");
  await expect(frame.locator(".kl-pile .kl-card").first()).toBeVisible();
  await expect.poll(() => colors(page, page.getByTestId("arcade-stage"))).toBeGreaterThan(4);
  await expect(frame.locator("#waste .kl-card")).toHaveCount(0);
  await frame.locator("#stock button").click();
  await expect(frame.locator("#waste .kl-card")).toHaveCount(1);
});

test("klondike steps away on Escape and leaves nothing behind", async ({ page }) => {
  await stepAway(page, "klondike", (frame) => frame.locator(".kl-pile .kl-card").first());
});
