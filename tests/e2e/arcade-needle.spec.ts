import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { leftCleanly, openInRoom } from "./arcade-reaction-kit";

test.describe.configure({ timeout: 90_000 });

function bot(page: Page, aim: "hit" | "miss") {
  return page.evaluate((aim) => {
    const el = document.querySelector<HTMLElement>("[data-testid=needle]")!;
    const w = window as unknown as { __needle?: MutationObserver };
    w.__needle?.disconnect();
    w.__needle = new MutationObserver(() => {
      if (el.dataset.state !== "swing") return;
      const err = Math.abs(Number(el.dataset.angle) - Number(el.dataset.center));
      const half = Number(el.dataset.half);
      if (aim === "hit" ? err < half * 0.4 : err > half + 0.25) window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space" }));
    });
    w.__needle.observe(el, { attributes: true, attributeFilter: ["data-angle"] });
  }, aim);
}

test("needle threads the gap, misses three times and records the points", async ({ page }) => {
  await page.goto("/arcade?solo=needle");
  const game = page.getByTestId("needle");
  await expect(game).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "swing");
  await bot(page, "hit");
  await expect.poll(async () => Number(await game.getAttribute("data-level")), { timeout: 60_000 }).toBeGreaterThanOrEqual(3);
  await bot(page, "miss");
  await expect(game).toHaveAttribute("data-state", "over", { timeout: 60_000 });
  const score = await game.getAttribute("data-score");
  expect(Number(score)).toBeGreaterThan(100);
  await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", score!);
});

test("needle in the room pauses on Escape, steps away on the next and leaves nothing running", async ({ page }) => {
  await openInRoom(page, "needle");
  const game = page.getByTestId("needle");
  await expect(game).toHaveAttribute("data-state", "ready");
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "swing");
  await page.keyboard.press("Escape");
  await expect(game).toHaveAttribute("data-paused", "true");
  await page.keyboard.press("Escape");
  await expect(game).toHaveCount(0);
  await leftCleanly(page);
});
