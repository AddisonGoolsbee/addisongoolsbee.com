import { expect, test } from "../support/fixtures";
import { leftCleanly, openInRoom } from "./arcade-reaction-kit";

test.describe.configure({ timeout: 90_000 });

const sides = async (attr: string | null) => (attr ?? "").split(",").map(Number);

test("hew chops one block per press, crushes on a branch and records the chops", async ({ page }) => {
  await page.goto("/arcade?solo=hew");
  const game = page.getByTestId("hew");
  await expect(game).toHaveAttribute("data-state", "ready");
  await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", "");
  let score = 0;
  for (; score < 6; score++) {
    const [low, next] = await sides(await game.getAttribute("data-next"));
    await page.keyboard.press(low !== -1 && next !== -1 ? "ArrowLeft" : "ArrowRight");
    await expect(game).toHaveAttribute("data-score", String(score + 1));
  }
  await expect(game).toHaveAttribute("data-state", "playing");
  for (let i = 0; i < 40; i++) {
    const [low, next] = await sides(await game.getAttribute("data-next"));
    if (next !== 0) {
      await page.keyboard.press(next === -1 ? "ArrowLeft" : "ArrowRight");
      break;
    }
    await page.keyboard.press(low === -1 ? "ArrowRight" : "ArrowLeft");
    await expect(game).toHaveAttribute("data-score", String(++score));
  }
  await expect(game).toHaveAttribute("data-state", "over");
  await expect(game).toHaveAttribute("data-cause", "branch");
  const final = await game.getAttribute("data-score");
  expect(Number(final)).toBeGreaterThanOrEqual(7);
  await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", final!);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("hew taps the left and right halves", async ({ page }) => {
    await page.goto("/arcade?solo=hew");
    const game = page.getByTestId("hew");
    await expect(game).toHaveAttribute("data-state", "ready");
    const box = (await page.getByTestId("arcade-stage").boundingBox())!;
    const [low, next] = await sides(await game.getAttribute("data-next"));
    const right = low === -1 || next === -1;
    await page.touchscreen.tap(box.x + box.width * (right ? 0.8 : 0.2), box.y + box.height * 0.5);
    await expect(game).toHaveAttribute("data-score", "1");
    await expect(game).toHaveAttribute("data-side", right ? "right" : "left");
  });
});

test("hew in the room pauses on Escape, steps away on the next and leaves nothing running", async ({ page }) => {
  await openInRoom(page, "hew");
  const game = page.getByTestId("hew");
  await expect(game).toHaveAttribute("data-state", "ready");
  const [low, next] = await sides(await game.getAttribute("data-next"));
  await page.keyboard.press(low !== -1 && next !== -1 ? "ArrowLeft" : "ArrowRight");
  await expect(game).toHaveAttribute("data-state", "playing");
  await page.keyboard.press("Escape");
  await expect(game).toHaveAttribute("data-paused", "true");
  await page.keyboard.press("Escape");
  await expect(game).toHaveCount(0);
  await leftCleanly(page);
});
