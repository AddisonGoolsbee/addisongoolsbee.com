import { expect, test } from "../support/fixtures";
import { leftCleanly, openInRoom } from "./arcade-reaction-kit";

test.describe.configure({ timeout: 90_000 });

const sides = async (attr: string | null) => (attr ?? "").split(",").map(Number);

test("hew chops one block per press, a branch costs a heart, the third ends it and records the chops", async ({ page }) => {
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
  let lives = 3;
  for (let i = 0; i < 80 && lives > 0; i++) {
    const [low, next] = await sides(await game.getAttribute("data-next"));
    const branch = low !== 0 ? low : next;
    if (branch === 0) {
      await page.keyboard.press("ArrowLeft");
      await expect(game).toHaveAttribute("data-score", String(++score));
      continue;
    }
    await page.keyboard.press(branch === -1 ? "ArrowLeft" : "ArrowRight");
    if (low === 0) score++;
    await expect(game).toHaveAttribute("data-lives", String(--lives));
    if (lives > 0) {
      await expect(game).toHaveAttribute("data-state", "playing");
      await expect(game).toHaveAttribute("data-stunned", "false");
    }
  }
  await expect(game).toHaveAttribute("data-state", "over");
  await expect(game).toHaveAttribute("data-cause", "branch");
  const final = await game.getAttribute("data-score");
  expect(Number(final)).toBeGreaterThanOrEqual(6);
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
