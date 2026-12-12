import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { leftCleanly, openInRoom, untilState } from "./arcade-reaction-kit";

test.describe.configure({ timeout: 90_000 });

async function echo(page: Page, game: Locator) {
  for (const side of (await game.getAttribute("data-seq"))!) await page.keyboard.press(side === "0" ? "ArrowLeft" : "ArrowRight");
}

test("echo sings a sequence, takes it back, grows, and ends on a wrong bell", async ({ page }) => {
  await page.goto("/arcade?solo=echo");
  const game = page.getByTestId("echo");
  await expect(game).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "show");
  await untilState(game, "input", 120);
  await expect(game).toHaveAttribute("data-length", "3");
  await echo(page, game);
  await expect(game).toHaveAttribute("data-score", "3");
  await untilState(game, "input", 120);
  await expect(game).toHaveAttribute("data-length", "4");
  const first = (await game.getAttribute("data-seq"))![0];
  await page.keyboard.press(first === "0" ? "ArrowRight" : "ArrowLeft");
  await expect(game).toHaveAttribute("data-state", "over");
  await expect(game).toHaveAttribute("data-cause", "wrong");
  await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", "3");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("echo answers with taps on the two halves", async ({ page }) => {
    await page.goto("/arcade?solo=echo");
    const game = page.getByTestId("echo");
    await expect(game).toHaveAttribute("data-state", "ready");
    const box = (await page.getByTestId("arcade-stage").boundingBox())!;
    await page.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await untilState(game, "input", 120);
    for (const side of (await game.getAttribute("data-seq"))!) await page.touchscreen.tap(box.x + box.width * (side === "0" ? 0.2 : 0.8), box.y + box.height * 0.6);
    await expect(game).toHaveAttribute("data-score", "3");
  });
});

test("echo in the room pauses on Escape, steps away on the next and leaves nothing running", async ({ page }) => {
  await openInRoom(page, "echo");
  const game = page.getByTestId("echo");
  await expect(game).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "show");
  await page.keyboard.press("Escape");
  await expect(game).toHaveAttribute("data-paused", "true");
  await page.keyboard.press("Escape");
  await expect(game).toHaveCount(0);
  await leftCleanly(page);
});
