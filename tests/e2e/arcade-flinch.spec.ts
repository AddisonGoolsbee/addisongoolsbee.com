import { expect, test } from "../support/fixtures";
import { frames, leftCleanly, openInRoom, untilState } from "./arcade-reaction-kit";

test.describe.configure({ timeout: 90_000 });

test("flinch waits for the signal, shows the reaction in ms and loses on a false start", async ({ page }) => {
  await page.goto("/arcade?solo=flinch");
  const game = page.getByTestId("flinch");
  await expect(game).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "standoff");
  await untilState(game, "signal", 160);
  await frames(game, 3);
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "won");
  const ms = Number(await game.getAttribute("data-ms"));
  expect(ms).toBeGreaterThanOrEqual(100);
  expect(ms).toBeLessThan(Number(await game.getAttribute("data-rival")));
  await expect(game).toHaveAttribute("data-wins", "1");
  await untilState(game, "standoff", 60);
  await expect(game).toHaveAttribute("data-round", "2");
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "lost");
  await expect(game).toHaveAttribute("data-cause", "early");
  await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", "1");
  expect(Number(await page.evaluate(() => localStorage.getItem("arcade:flinch:fastest")))).toBe(ms);
});

test("flinch loses when the rival draws first", async ({ page }) => {
  await page.goto("/arcade?solo=flinch");
  const game = page.getByTestId("flinch");
  await expect(game).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("Enter");
  await untilState(game, "lost", 200);
  await expect(game).toHaveAttribute("data-cause", "slow");
  await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", "0");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("flinch draws on a tap anywhere", async ({ page }) => {
    await page.goto("/arcade?solo=flinch");
    const game = page.getByTestId("flinch");
    await expect(game).toHaveAttribute("data-state", "ready");
    const box = (await page.getByTestId("arcade-stage").boundingBox())!;
    await page.touchscreen.tap(box.x + box.width * 0.3, box.y + box.height * 0.3);
    await expect(game).toHaveAttribute("data-state", "standoff");
  });
});

test("flinch in the room pauses on Escape, steps away on the next and leaves nothing running", async ({ page }) => {
  await openInRoom(page, "flinch");
  const game = page.getByTestId("flinch");
  await expect(game).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "standoff");
  await page.keyboard.press("Escape");
  await expect(game).toHaveAttribute("data-paused", "true");
  await page.keyboard.press("Escape");
  await expect(game).toHaveCount(0);
  await leftCleanly(page);
});
