import { expect, test } from "../support/fixtures";
import { openInRoom } from "./arcade-reaction-kit";

test("morse starts on a key, takes the shown code from real keys and scores", async ({ page }) => {
  await page.goto("/arcade?solo=morse-game");
  const game = page.getByTestId("morse-game");
  await expect(game).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("z");
  await expect(game).toHaveAttribute("data-state", "play");
  await expect(game).toHaveAttribute("data-code", /^[.-]+$/);
  const code = (await game.getAttribute("data-code"))!;
  for (const c of code) await page.keyboard.press(c === "." ? "z" : "x");
  await expect(game).toHaveAttribute("data-score", "1");
  await page.keyboard.press("Escape");
  await expect(game).toHaveAttribute("data-state", "paused");
  await page.keyboard.press("z");
  await expect(game).toHaveAttribute("data-state", "play");
});

test("morse steps away on Escape from the cabinet and leaves no frame loop", async ({ page }) => {
  await openInRoom(page, "morse-game");
  await expect(page.getByTestId("morse-game")).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-mode", "room");
  await page.evaluate(() => ((window as unknown as { __rafFrom: object }).__rafFrom = {}));
  const room = page.getByTestId("arcade-room");
  const start = Number(await room.getAttribute("data-frames"));
  await expect.poll(async () => Number(await room.getAttribute("data-frames")), { timeout: 60_000 }).toBeGreaterThanOrEqual(start + 20);
  expect(await page.evaluate(() => (window as unknown as { __rafFrom: object }).__rafFrom)).toEqual({});
});
