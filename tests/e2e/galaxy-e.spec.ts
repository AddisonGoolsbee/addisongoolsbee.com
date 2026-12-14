import { test, expect } from "../support/fixtures";
import type { Page } from "@playwright/test";

interface GalaxyProbe {
  start(planet: string): unknown;
  act(steps: { keys?: string[]; ms?: number; turn?: number }[]): { planet: string; grounded: boolean };
}

declare global {
  interface Window {
    __galaxy?: GalaxyProbe;
  }
}

const world = (page: Page) => page.getByTestId("galaxy-world");

async function open(page: Page) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.removeItem("galaxy:v1");
    sessionStorage.removeItem("galaxy:here");
  });
  await page.goto("/galaxy");
  await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  await page.waitForFunction(() => !!window.__galaxy);
  await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
}

const colors = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) =>
        requestAnimationFrame(() => {
          const source = document.querySelector<HTMLCanvasElement>("[data-testid=galaxy-canvas]")!;
          const sample = document.createElement("canvas");
          sample.width = 64;
          sample.height = 40;
          const ctx = sample.getContext("2d")!;
          ctx.drawImage(source, 0, 0, 64, 40);
          const data = ctx.getImageData(0, 0, 64, 40).data;
          const seen = new Set<number>();
          for (let i = 0; i < data.length; i += 4) seen.add(((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4));
          resolve(seen.size);
        }),
      ),
  );

const LEVELS = [
  ["crumble", "crumble-down"],
  ["spoke", "spoke-car"],
  ["dial", "dial-bridges"],
  ["squall", "squall-glower"],
  ["thaw", "thaw-frozen"],
] as const;

test.describe("galaxy group e levels", () => {
  for (const [planet, key] of LEVELS)
    test(`${planet} starts on safe ground and draws`, async ({ page }) => {
      await open(page);
      await page.evaluate((p) => window.__galaxy!.start(p), planet);
      await expect(world(page)).toHaveAttribute("data-planet", planet);
      await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 5_000 });
      await expect(world(page)).toHaveAttribute(`data-${key}`, /.+/);
      const deaths = await world(page).getAttribute("data-deaths");
      await page.waitForTimeout(2_000);
      await expect(world(page)).toHaveAttribute("data-deaths", deaths!);
      await expect(world(page)).toHaveAttribute("data-planet", planet);
      expect(await colors(page)).toBeGreaterThan(12);
    });
});
