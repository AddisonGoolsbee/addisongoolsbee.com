import type { Page, TestInfo } from "@playwright/test";
import { expect } from "../support/fixtures";

export const viewports = {
  desktop: { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
} as const;

const START = new Date("2026-01-01T12:00:00Z").getTime();

function seedRandom() {
  Object.defineProperty(window, "__realRequestAnimationFrame", { value: window.requestAnimationFrame.bind(window) });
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

export async function settle(page: Page, ready: () => Promise<void>, keepCanvases = "") {
  await ready();
  await page.clock.runFor(5_000);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => Array.from(document.images).every((img) => img.complete && img.naturalWidth > 0));
  await page.evaluate(async (keep) => {
    await Promise.all(Array.from(document.images).map((img) => img.decode()));
    const finite = document
      .getAnimations()
      .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity);
    await Promise.all(finite.map((animation) => animation.finished));
    for (const animation of finite) {
      animation.commitStyles();
      animation.cancel();
    }
    // Particle loops in the frozen versions react to load-time resize events, so their canvases are hidden.
    document.querySelectorAll("canvas").forEach((canvas) => {
      if (!keep || !canvas.matches(keep)) canvas.style.visibility = "hidden";
    });
  }, keepCanvases);
}

// Layers composited during the entrance animations keep tiles rastered mid-animation.
// Enabling the LayerTree domain and drawing real frames makes Chrome commit and re-raster them.
export async function expectScreenshot(page: Page, name: string) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("LayerTree.enable");
  await page.evaluate(async () => {
    const frame = (window as unknown as { __realRequestAnimationFrame: typeof requestAnimationFrame })
      .__realRequestAnimationFrame;
    await new Promise((resolve) => frame(() => frame(resolve)));
  });
  await expect(page).toHaveScreenshot(`${name}.png`, {
    animations: "disabled",
    caret: "hide",
    threshold: 0,
  });
  await cdp.detach();
}

export function forbidSnapshotUpdates(testInfo: TestInfo) {
  if (["all", "changed"].includes(testInfo.config.updateSnapshots)) {
    throw new Error(
      "Past-version baselines are frozen and must never be regenerated. If one differs, the live code or CSS changed a past version: fix that instead.",
    );
  }
}
