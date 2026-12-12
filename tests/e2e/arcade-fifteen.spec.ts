import { expect, test } from "../support/fixtures";
import { colors, solo, stepAway } from "./arcade-frames";

test.describe.configure({ timeout: 60_000 });

test("fifteen draws its tiles and an arrow key slides one", async ({ page }) => {
  const frame = await solo(page, "fifteen");
  const canvas = frame.locator("#puzzlecanvas");
  const status = frame.locator("#statusbar");
  await expect(status).toHaveText("Moves: 0");
  await expect.poll(() => colors(page, canvas)).toBeGreaterThan(3);
  for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]) {
    if ((await status.textContent()) !== "Moves: 0") break;
    await canvas.press(key);
  }
  await expect(status).toHaveText("Moves: 1");
});

test("fifteen steps away on Escape and leaves nothing behind", async ({ page }) => {
  await stepAway(page, "fifteen", (frame) => frame.locator("#statusbar", { hasText: "Moves" }));
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("fifteen slides a tile on a tap", async ({ page }) => {
    const frame = await solo(page, "fifteen");
    const canvas = frame.locator("#puzzlecanvas");
    const status = frame.locator("#statusbar");
    await expect(status).toHaveText("Moves: 0");
    const box = (await canvas.boundingBox())!;
    for (const [x, y] of [[0.3, 0.3], [0.7, 0.7], [0.3, 0.7], [0.7, 0.3]]) {
      if ((await status.textContent()) !== "Moves: 0") break;
      await canvas.tap({ position: { x: box.width * x, y: box.height * y } });
    }
    await expect(status).toHaveText(/Moves: [1-9]/);
  });
});
