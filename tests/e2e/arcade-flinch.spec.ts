import { expect, test } from "../support/fixtures";
import { openInRoom, untilState } from "./arcade-reaction-kit";

const KEY: Record<string, string> = { left: "ArrowLeft", right: "ArrowRight", up: "ArrowUp" };

test("flinch: shoot the rival under the gold flare, score, and keep going", { tag: "@realtime" }, async ({ page }) => {
  await page.goto("/arcade?solo=flinch");
  const game = page.getByTestId("flinch");
  await expect(game).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "standoff");
  await untilState(game, "signal", 400);
  await expect(game).toHaveAttribute("data-flare", "gold");
  const side = (await game.getAttribute("data-sides"))!;
  await page.waitForTimeout(160);
  await page.keyboard.press(KEY[side]);
  await expect(game).toHaveAttribute("data-state", "won");
  expect(Number(await game.getAttribute("data-score"))).toBeGreaterThan(0);
  expect(Number(await game.getAttribute("data-ms"))).toBeGreaterThanOrEqual(100);
  await untilState(game, "standoff", 200);
  await expect(game).toHaveAttribute("data-round", "2");
});

test("flinch: a false start costs one life and a stun, not the run", async ({ page }) => {
  await page.goto("/arcade?solo=flinch");
  const game = page.getByTestId("flinch");
  await expect(game).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "standoff");
  await page.keyboard.press("ArrowLeft");
  await expect(game).toHaveAttribute("data-state", "hit");
  await expect(game).toHaveAttribute("data-cause", "early");
  await expect(game).toHaveAttribute("data-lives", "2");
  await untilState(game, "standoff", 300);
  await expect(game).toHaveAttribute("data-round", "2");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("flinch starts on a tap and a tap on a side shoots that side", async ({ page }) => {
    await page.goto("/arcade?solo=flinch");
    const game = page.getByTestId("flinch");
    await expect(game).toHaveAttribute("data-state", "ready");
    const box = (await page.getByTestId("arcade-stage").boundingBox())!;
    await page.touchscreen.tap(box.x + box.width * 0.2, box.y + box.height * 0.8);
    await expect(game).toHaveAttribute("data-state", "standoff");
    await page.touchscreen.tap(box.x + box.width * 0.85, box.y + box.height * 0.8);
    await expect(game).toHaveAttribute("data-state", "hit");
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
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-mode", "room");
  await page.evaluate(() => ((window as unknown as { __rafFrom: object }).__rafFrom = {}));
  const room = page.getByTestId("arcade-room");
  const start = Number(await room.getAttribute("data-frames"));
  await expect.poll(async () => Number(await room.getAttribute("data-frames"))).toBeGreaterThanOrEqual(start + 20);
  expect(await page.evaluate(() => (window as unknown as { __rafFrom: object }).__rafFrom)).toEqual({});
});
