import type { Locator } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { frames, openInRoom } from "./arcade-reaction-kit";

const num = async (game: Locator, key: string) => Number(await game.getAttribute(`data-${key}`));

test("tidewarden starts on Space, moves on WASD and fires while the mouse is held", async ({ page }) => {
  await page.goto("/arcade?solo=tidewarden");
  const game = page.getByTestId("tidewarden");
  await expect(game).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "playing");
  await expect(game).toHaveAttribute("data-hull", "4");
  const x0 = await num(game, "px");
  await page.keyboard.down("KeyD");
  await frames(game, 20);
  await page.keyboard.up("KeyD");
  expect(await num(game, "px")).toBeGreaterThan(x0 + 20);
  const box = (await game.locator("canvas").boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.5);
  await page.mouse.down();
  await expect.poll(() => num(game, "foes"), { timeout: 10_000 }).toBeGreaterThan(0);
  await page.mouse.up();
});

test("tidewarden in the room pauses on Escape with the legend up, steps away on the next and leaves nothing running", async ({ page }) => {
  await openInRoom(page, "tidewarden");
  const game = page.getByTestId("tidewarden");
  const legend = page.getByTestId("arcade-legend");
  await expect(legend).toHaveAttribute("data-open", "true");
  await expect(game).toHaveAttribute("data-state", "ready");
  await frames(game, 2);
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "playing");
  await expect(legend).toHaveAttribute("data-open", "false");
  await page.keyboard.press("Escape");
  await expect(game).toHaveAttribute("data-state", "paused");
  await expect(legend).toHaveAttribute("data-open", "true");
  await page.keyboard.press("Escape");
  await expect(game).toHaveCount(0);
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-mode", "room");
  await page.evaluate(() => ((window as unknown as { __rafFrom: object }).__rafFrom = {}));
  const room = page.getByTestId("arcade-room");
  const start = Number(await room.getAttribute("data-frames"));
  await expect.poll(async () => Number(await room.getAttribute("data-frames"))).toBeGreaterThanOrEqual(start + 20);
  expect(await page.evaluate(() => (window as unknown as { __rafFrom: object }).__rafFrom)).toEqual({});
});
