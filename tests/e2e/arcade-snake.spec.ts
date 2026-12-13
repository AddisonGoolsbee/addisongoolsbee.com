import { expect, test } from "../support/fixtures";
import { openInRoom } from "./arcade-reaction-kit";

test("snake starts on an arrow, costs a heart per crash and records the score after the third", async ({ page }) => {
  await page.goto("/arcade?solo=snake");
  const game = page.getByTestId("snake");
  await expect(game).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("ArrowUp");
  await expect(game).toHaveAttribute("data-state", "play");
  await expect(game).toHaveAttribute("data-lives", "2", { timeout: 4000 });
  await expect(game).toHaveAttribute("data-state", "wait");
  await page.keyboard.press("Escape");
  await expect(game).toHaveAttribute("data-state", "paused");
  await page.keyboard.press("ArrowUp");
  await expect(game).toHaveAttribute("data-lives", "1");
  await expect(game).toHaveAttribute("data-state", "wait");
  await page.keyboard.press("ArrowUp");
  await expect(game).toHaveAttribute("data-state", "over");
  await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", "0");
  await page.waitForTimeout(700);
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "ready");
});

test("snake steers by dragging across the screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/arcade?solo=snake");
  const game = page.getByTestId("snake");
  await expect(game).toHaveAttribute("data-state", "ready");
  const box = (await page.getByTestId("arcade-stage").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 40, { steps: 4 });
  await page.mouse.up();
  await expect(game).toHaveAttribute("data-state", "play");
  await expect(game).toHaveAttribute("data-dir", "2");
});

test("snake steps away on Escape from the cabinet and leaves no frame loop", async ({ page }) => {
  await openInRoom(page, "snake");
  await expect(page.getByTestId("snake")).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-mode", "room");
  await page.evaluate(() => ((window as unknown as { __rafFrom: object }).__rafFrom = {}));
  const room = page.getByTestId("arcade-room");
  const start = Number(await room.getAttribute("data-frames"));
  await expect.poll(async () => Number(await room.getAttribute("data-frames")), { timeout: 60_000 }).toBeGreaterThanOrEqual(start + 20);
  expect(await page.evaluate(() => (window as unknown as { __rafFrom: object }).__rafFrom)).toEqual({});
});
