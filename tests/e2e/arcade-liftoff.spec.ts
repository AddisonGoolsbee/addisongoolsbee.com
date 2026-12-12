import { expect, test } from "../support/fixtures";
import { frames, leftCleanly, openInRoom, untilState } from "./arcade-reaction-kit";

test.describe.configure({ timeout: 90_000 });

test("liftoff counts down, wins a heat by alternating, and jumps the gun on the next", async ({ page }) => {
  await page.goto("/arcade?solo=liftoff");
  const game = page.getByTestId("liftoff");
  await expect(game).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("ArrowLeft");
  await expect(game).toHaveAttribute("data-state", "count");
  await untilState(game, "race", 90);
  for (let i = 0; i < 400 && (await game.getAttribute("data-state")) === "race"; i++) {
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowRight");
  }
  await expect(game).toHaveAttribute("data-state", "won");
  await expect(game).toHaveAttribute("data-wins", "1");
  await untilState(game, "count", 60);
  await expect(game).toHaveAttribute("data-heat", "2");
  await frames(game, 16);
  await page.keyboard.press("ArrowRight");
  await expect(game).toHaveAttribute("data-state", "lost");
  await expect(game).toHaveAttribute("data-cause", "early");
  await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", "1");
});

test("liftoff stalls when one button is hammered", async ({ page }) => {
  await page.goto("/arcade?solo=liftoff");
  const game = page.getByTestId("liftoff");
  await expect(game).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("KeyA");
  await untilState(game, "race", 90);
  for (let i = 0; i < 30; i++) await page.keyboard.press("KeyA");
  expect(Number(await game.getAttribute("data-me"))).toBeLessThan(2);
  await untilState(game, "lost", 400);
  await expect(game).toHaveAttribute("data-cause", "beaten");
});

test("liftoff in the room pauses on Escape, steps away on the next and leaves nothing running", async ({ page }) => {
  await openInRoom(page, "liftoff");
  const game = page.getByTestId("liftoff");
  await expect(game).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("ArrowLeft");
  await expect(game).toHaveAttribute("data-state", "count");
  await page.keyboard.press("Escape");
  await expect(game).toHaveAttribute("data-paused", "true");
  await page.keyboard.press("Escape");
  await expect(game).toHaveCount(0);
  await leftCleanly(page);
});
