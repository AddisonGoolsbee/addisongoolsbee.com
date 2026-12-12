import { expect, test } from "../support/fixtures";
import { colors, solo, stepAway } from "./arcade-frames";

test.describe.configure({ timeout: 60_000 });

test("net draws its grid and a click turns a tile", async ({ page }) => {
  const frame = await solo(page, "net");
  const canvas = frame.locator("#puzzlecanvas");
  await expect(frame.locator("#statusbar")).toHaveText(/Active: \d+\/25/);
  await expect.poll(() => colors(page, canvas)).toBeGreaterThan(3);
  const before = await canvas.screenshot();
  const box = (await canvas.boundingBox())!;
  await canvas.click({ position: { x: box.width * 0.3, y: box.height * 0.3 } });
  await expect.poll(async () => (await canvas.screenshot()).equals(before)).toBe(false);
});

test("net steps away on Escape and leaves nothing behind", async ({ page }) => {
  await stepAway(page, "net", (frame) => frame.locator("#statusbar", { hasText: "Active" }));
});
