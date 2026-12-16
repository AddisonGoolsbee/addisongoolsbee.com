import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import type { StreamStat } from "../../src/engine/realm";

const SLICE = 4;

const world = (page: Page) => page.getByTestId("galaxy-world");

async function wick(page: Page) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.removeItem("galaxy:v1");
    sessionStorage.removeItem("galaxy:here");
  });
  await page.goto("/galaxy");
  await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
  await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 20_000 });
}

async function streamed(page: Page, id: string, timeout: number) {
  await page.waitForFunction((id) => window.__realm!.stats().streams.some((s) => s.id === id && s.ready > 0), id, { timeout, polling: 250 });
  return page.evaluate((id) => {
    const stats = window.__realm!.stats();
    return { st: stats.streams.filter((s) => s.id === id && s.ready > 0).pop()!, overrun: stats.overrun };
  }, id) as Promise<{ st: StreamStat; overrun: number }>;
}

test.describe("realm streaming", () => {
  test("the moon streams in behind a cold Wick within 150 frames and no frame does more than one step past the slice", async ({ page }) => {
    await wick(page);
    const { st, overrun } = await streamed(page, "moon", 60_000);
    expect(st.ready - st.frame, `moon ready after ${st.ready - st.frame} frames`).toBeLessThan(150);
    expect(overrun, "streaming work in a frame, besides its one longest step").toBeLessThan(SLICE + 1);
  });

  test("the station streams in on the Perigee ride within 150 frames and no frame does more than one step past the slice", { tag: "@realtime" }, async ({ page }) => {
    test.slow();
    await wick(page);
    await page.evaluate(() => (window as unknown as { __galaxy: { pad(id: string): void } }).__galaxy.pad("wick-perigee"));
    await page.waitForTimeout(400);
    const jumps = Number(await world(page).getAttribute("data-jumps"));
    await page.keyboard.down("Space");
    await expect.poll(async () => Number(await world(page).getAttribute("data-jumps")), { timeout: 5_000 }).toBeGreaterThan(jumps);
    await page.keyboard.up("Space");
    const { st, overrun } = await streamed(page, "station", 60_000);
    expect(st.ready - st.frame, `station ready after ${st.ready - st.frame} frames`).toBeLessThan(150);
    expect(overrun, "streaming work in a frame, besides its one longest step").toBeLessThan(SLICE + 1);
    await expect(page).toHaveURL(/\/station$/, { timeout: 30_000 });
  });
});
