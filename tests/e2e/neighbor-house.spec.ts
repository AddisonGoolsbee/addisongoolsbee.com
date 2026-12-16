import { expect, test } from "../support/fixtures";
import type { HouseState } from "../../src/features/neighbor/house";

const state = (page: import("@playwright/test").Page): Promise<HouseState> => page.evaluate(() => window.__house!.state());

test("the neighbor's house is calm until you clap, then settles again", { tag: "@draw" }, async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["quiet-power-mittens"], found: ["quiet-power-mittens"], held: null }));
    localStorage.setItem("quiet-mittens", "off");
  });
  await page.goto("/neighbor");
  const root = page.getByTestId("neighbor-house");
  await page.waitForFunction(() => !!window.__house, null, { timeout: 30_000 });
  await page.waitForTimeout(500);

  await expect(root).toHaveAttribute("data-photos", "5");
  const pixels = await page.getByTestId("neighbor-canvas").screenshot();
  expect(pixels.length).toBeGreaterThan(20_000);
  await expect(root).toHaveAttribute("data-calm", "1");
  const before = await state(page);
  expect(before.level).toBe(0);

  await page.evaluate(() => window.__house!.clap());
  await expect(root).toHaveAttribute("data-claps", "1");
  const after = await state(page);
  expect(after.level).toBeGreaterThan(0.2);
  expect(after.ripples).toBeGreaterThan(before.ripples);
  expect(after.swing).toBeGreaterThan(before.swing);
  await expect.poll(async () => (await state(page)).level, { timeout: 5_000 }).toBeLessThan(after.level * 0.6);
});
