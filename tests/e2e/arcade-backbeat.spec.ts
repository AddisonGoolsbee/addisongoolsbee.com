import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { leftCleanly, openInRoom, untilState } from "./arcade-reaction-kit";

test.describe.configure({ timeout: 120_000 });

const LANE_KEYS = ["KeyD", "KeyF", "KeyJ", "KeyK"];

function bot(page: Page, on: boolean) {
  return page.evaluate(
    ([on, keys]) => {
      const el = document.querySelector<HTMLElement>("[data-testid=backbeat]")!;
      const w = window as unknown as { __beat?: MutationObserver };
      w.__beat?.disconnect();
      if (!on) return;
      w.__beat = new MutationObserver(() => {
        for (const lane of (el.dataset.due ?? "").split(",").filter(Boolean)) {
          const code = (keys as string[])[Number(lane)];
          window.dispatchEvent(new KeyboardEvent("keydown", { code }));
          window.dispatchEvent(new KeyboardEvent("keyup", { code }));
        }
      });
      w.__beat.observe(el, { attributes: true, attributeFilter: ["data-due"] });
    },
    [on, LANE_KEYS] as const,
  );
}

test("backbeat picks a song, hits notes on the beat, loses the beat and records the score", { tag: "@realtime" }, async ({ page }) => {
  await page.goto("/arcade?solo=backbeat");
  const game = page.getByTestId("backbeat");
  await expect(game).toHaveAttribute("data-state", "menu");
  await page.keyboard.press("ArrowRight");
  await expect(game).toHaveAttribute("data-song", "glass-rain");
  await page.keyboard.press("ArrowLeft");
  await expect(game).toHaveAttribute("data-song", "cherry-byte");
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "play");
  await bot(page, true);
  await expect.poll(async () => Number(await game.getAttribute("data-combo")), { timeout: 90_000 }).toBeGreaterThanOrEqual(8);
  await bot(page, false);
  const score = Number(await game.getAttribute("data-score"));
  expect(score).toBeGreaterThan(0);
  await untilState(game, "result", 1200);
  await expect(game).toHaveAttribute("data-grade", /^[A-F]$/);
  const best = Number(await page.getByTestId("arcade-solo").getAttribute("data-best"));
  expect(best).toBeGreaterThanOrEqual(score);
  expect(Number(await page.evaluate(() => localStorage.getItem("arcade:backbeat:song:cherry-byte")))).toBe(best);
});

test("backbeat calibrates its latency from taps on a metronome", { tag: "@realtime" }, async ({ page }) => {
  await page.goto("/arcade?solo=backbeat");
  const game = page.getByTestId("backbeat");
  await expect(game).toHaveAttribute("data-state", "menu");
  await page.keyboard.press("ArrowLeft");
  await expect(game).toHaveAttribute("data-song", "sync");
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "sync");
  await bot(page, true);
  await untilState(game, "menu", 600);
  const offset = Number(await game.getAttribute("data-offset"));
  expect(Math.abs(offset)).toBeLessThanOrEqual(200);
  expect(await page.evaluate(() => localStorage.getItem("arcade:backbeat:offset"))).toBe(String(offset));
});

test("backbeat in the room pauses its song on Escape, steps away on the next and leaves nothing running", async ({ page }) => {
  await openInRoom(page, "backbeat");
  const game = page.getByTestId("backbeat");
  await expect(game).toHaveAttribute("data-state", "menu");
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "play");
  await page.keyboard.press("Escape");
  await expect(game).toHaveAttribute("data-paused", "true");
  await page.keyboard.press("Escape");
  await expect(game).toHaveCount(0);
  await leftCleanly(page);
});
