import type { Page } from "@playwright/test";
import { expect } from "../support/fixtures";

export const viewports = {
  desktop: { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
} as const;

const START = new Date("2026-01-01T12:00:00Z").getTime();

function seedRandom() {
  let state = 0x2f6b3a1d;
  Math.random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function freezeTime(page: Page) {
  await page.addInitScript(seedRandom);
  await page.clock.install({ time: START });
  await page.clock.pauseAt(START + 1);
}

export async function settle(page: Page, ready: () => Promise<void>) {
  await ready();
  await page.clock.runFor(5_000);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => Array.from(document.images).every((img) => img.complete && img.naturalWidth > 0));
  await page.evaluate(
    () =>
      Promise.all(
        document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished),
      ),
  );
}

export async function expectScreenshot(page: Page, name: string) {
  await expect(page).toHaveScreenshot(`${name}.png`, { animations: "disabled", caret: "hide", threshold: 0 });
}
