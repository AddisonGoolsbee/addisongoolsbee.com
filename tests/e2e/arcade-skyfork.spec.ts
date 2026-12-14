import { expect, test } from "../support/fixtures";

test("skyfork starts on Space, runs on the arrows, jumps on Space, dashes on X and pauses on Escape", async ({ page }) => {
  await page.goto("/arcade?solo=skyfork");
  const game = page.getByTestId("skyfork");
  await expect(game).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "storm");
  await expect(game).toHaveAttribute("data-storm", "1");
  const x = Number(await game.getAttribute("data-x"));
  await page.keyboard.down("ArrowRight");
  await expect.poll(async () => Number(await game.getAttribute("data-x"))).toBeGreaterThan(x + 10);
  await page.keyboard.up("ArrowRight");
  await page.keyboard.press("Space");
  await expect.poll(async () => Number(await game.getAttribute("data-z"))).toBeGreaterThan(3);
  await page.keyboard.press("KeyX");
  await expect(game).toHaveAttribute("data-cool", "1");
  await page.keyboard.press("Escape");
  await expect(game).toHaveAttribute("data-paused", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(game).toHaveAttribute("data-paused", "false");
});

test("skyfork in the room steps away on the second Escape and leaves nothing running", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __rafFrom: Record<string, number> };
    w.__rafFrom = {};
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      const from = new Error().stack?.match(/\/src\/worlds\/arcade\/games\/[^\s:?)]+/)?.[0];
      if (from) w.__rafFrom[from] = (w.__rafFrom[from] ?? 0) + 1;
      return raf(cb);
    };
  });
  await page.goto("/arcade?game=skyfork");
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-game", "skyfork");
  const game = page.getByTestId("skyfork");
  await expect(game).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "storm");
  await page.keyboard.press("Escape");
  await expect(game).toHaveAttribute("data-paused", "true");
  await page.keyboard.press("Escape");
  await expect(game).toHaveCount(0);
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-mode", "room");
  await page.evaluate(() => ((window as unknown as { __rafFrom: object }).__rafFrom = {}));
  const room = page.getByTestId("arcade-room");
  const start = Number(await room.getAttribute("data-frames"));
  await expect.poll(async () => Number(await room.getAttribute("data-frames"))).toBeGreaterThanOrEqual(start + 10);
  expect(await page.evaluate(() => (window as unknown as { __rafFrom: object }).__rafFrom)).toEqual({});
});
