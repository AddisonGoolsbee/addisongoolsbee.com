import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { probeLeaving } from "./arcade-reaction-kit";

test.describe.configure({ timeout: 60_000 });

const num = async (game: Locator, key: string) => Number(await game.getAttribute(`data-${key}`));

async function rollTo(page: Page, game: Locator, gate: number, seconds: number) {
  const until = Date.now() + seconds * 1000;
  let down = false;
  while (Date.now() < until && (await num(game, "gate")) < gate) {
    const fast = (await num(game, "speed")) > 1.1;
    if (fast && down) await page.keyboard.up("ArrowUp");
    if (!fast && !down) await page.keyboard.down("ArrowUp");
    down = !fast;
    await page.waitForTimeout(60);
  }
  if (down) await page.keyboard.up("ArrowUp");
}

test("tiltglobe opens from its cabinet with the legend up, and holding the arrow rolls the ball through gate 1", async ({ page }) => {
  await probeLeaving(page);
  await page.goto("/arcade");
  const arcade = page.getByTestId("arcade");
  await expect(arcade).toHaveAttribute("data-room", "ready");
  await page.evaluate(() => (window as unknown as { __arcade: { stand(k: string, d: number, s: number): void } }).__arcade.stand("tiltglobe", 1.6, 0));
  const box = (await page.getByTestId("arcade-room").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2 + 1, box.y + box.height / 2);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByTestId("arcade-room")).toHaveAttribute("data-hover", "tiltglobe");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(true);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(arcade).toHaveAttribute("data-game", "tiltglobe");
  const game = page.getByTestId("tiltglobe");
  const legend = page.getByTestId("arcade-legend");
  await expect(legend).toHaveAttribute("data-open", "true");
  await expect(legend).toContainText("numbered gate");
  await expect(game).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "playing");
  await expect(legend).toHaveAttribute("data-open", "false");
  await expect(game).toHaveAttribute("data-track", "pebble");
  await rollTo(page, game, 1, 20);
  await expect(game).toHaveAttribute("data-gate", "1");
  await expect(page.getByTestId("tiltglobe-toast")).toContainText("Gate 1 of 5");
  expect(await num(game, "calls")).toBeLessThan(40);
});

test("tiltglobe pauses on Escape with the legend up, resumes on Space, and the next Escape leaves nothing running", async ({ page }) => {
  await probeLeaving(page);
  await page.goto("/arcade?game=tiltglobe");
  const game = page.getByTestId("tiltglobe");
  const legend = page.getByTestId("arcade-legend");
  await expect(game).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "playing");
  await page.keyboard.down("ArrowUp");
  await expect.poll(() => num(game, "speed")).toBeGreaterThan(0.2);
  await page.keyboard.up("ArrowUp");
  await page.keyboard.press("Escape");
  await expect(game).toHaveAttribute("data-state", "paused");
  await expect(legend).toHaveAttribute("data-open", "true");
  const held = await game.getAttribute("data-time");
  await page.waitForTimeout(400);
  await expect(game).toHaveAttribute("data-time", held!);
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "playing");
  await page.keyboard.press("KeyX");
  await expect.poll(() => num(game, "speed")).toBeLessThan(0.05);
  await page.keyboard.press("Escape");
  await expect(game).toHaveAttribute("data-state", "paused");
  await page.keyboard.press("Escape");
  await expect(game).toHaveCount(0);
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-mode", "room");
  await page.evaluate(() => ((window as unknown as { __rafFrom: object }).__rafFrom = {}));
  const room = page.getByTestId("arcade-room");
  const start = Number(await room.getAttribute("data-frames"));
  await expect.poll(async () => Number(await room.getAttribute("data-frames")), { timeout: 30_000 }).toBeGreaterThanOrEqual(start + 20);
  expect(await page.evaluate(() => (window as unknown as { __rafFrom: object }).__rafFrom)).toEqual({});
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("tiltglobe starts on a tap and a drag tilts the globe", async ({ page, context }) => {
  await page.goto("/arcade?game=tiltglobe");
  const game = page.getByTestId("tiltglobe");
  await expect(game).toHaveAttribute("data-state", "ready");
  const box = (await game.boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 0.8);
  await expect(game).toHaveAttribute("data-state", "playing");
  await expect(page.getByTestId("tiltglobe-back")).toBeVisible();
  const cdp = await context.newCDPSession(page);
  const x = box.x + box.width / 2;
  const y = box.y + box.height * 0.6;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
  for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - i * 5, id: 1 }] });
  await expect.poll(async () => Number((await game.getAttribute("data-tilt"))!.split(",")[1])).toBeGreaterThan(0.3);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(async () => Number((await game.getAttribute("data-tilt"))!.split(",")[1])).toBeLessThan(0.1);
  });
});
