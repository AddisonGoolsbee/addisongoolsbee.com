import { expect, test } from "../support/fixtures";
import { colors, solo, stepAway } from "./arcade-frames";

test.describe.configure({ timeout: 60_000 });

test("pinball draws its table and play starts a ball", async ({ page }) => {
  const frame = await solo(page, "pinball");
  const play = frame.getByText("PLAY", { exact: true });
  await expect(play).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => colors(page, frame.locator("canvas").first())).toBeGreaterThan(4);
  await play.click();
  await expect(play).toBeHidden();
});

test("pinball steps away on Escape and leaves nothing behind", async ({ page }) => {
  await stepAway(page, "pinball", (frame) => frame.getByText("PLAY", { exact: true }));
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("pinball starts on a tap and shows its touch buttons", async ({ page }) => {
    const frame = await solo(page, "pinball");
    const play = frame.getByText("PLAY", { exact: true });
    await expect(play).toBeVisible({ timeout: 20_000 });
    await play.tap();
    await expect(play).toBeHidden();
    const canvas = frame.locator("canvas").first();
    const before = await canvas.screenshot();
    const box = (await canvas.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width * 0.8, box.y + box.height * 0.7);
    await expect.poll(async () => (await canvas.screenshot()).equals(before)).toBe(false);
  });
});
