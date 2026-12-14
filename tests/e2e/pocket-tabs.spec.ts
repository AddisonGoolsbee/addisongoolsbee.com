import { test, expect } from "../support/fixtures";
import type { Page } from "@playwright/test";

type Hook = { give(id: string): boolean; found(id: string): boolean };
const pocket = (page: Page) => page.getByTestId("pocket-pouch");
const give = (page: Page, id: string) => page.evaluate((x) => (window as unknown as { __pocket: Hook }).__pocket.give(x), id);
const found = (page: Page, ids: string[]) =>
  page.evaluate((xs) => xs.filter((x) => (window as unknown as { __pocket: Hook }).__pocket.found(x)), ids);
const saved = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("pocket") ?? "{}").found ?? []) as string[]);

test("a find made in each of two tabs survives in both, even when one tab missed the other's save", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.removeItem("pocket"));
  await page.goto("/");
  const other = await context.newPage();
  await other.addInitScript(() => {
    addEventListener("storage", (e) => (window as unknown as { __deaf?: boolean }).__deaf && e.stopImmediatePropagation(), true);
  });
  await other.goto("/");
  await expect(pocket(page)).toHaveCount(0);
  await expect(pocket(other)).toHaveCount(0);

  await other.evaluate(() => ((window as unknown as { __deaf: boolean }).__deaf = true));
  expect(await give(page, "moon-dust")).toBe(true);
  await expect(pocket(page)).toBeVisible();
  await expect.poll(() => saved(other)).toContain("moon-dust");
  expect(await give(other, "feather")).toBe(true);
  await other.evaluate(() => ((window as unknown as { __deaf: boolean }).__deaf = false));

  const all = ["moon-dust", "feather"];
  await expect.poll(() => saved(page)).toEqual(expect.arrayContaining(all));
  await expect.poll(() => found(page, all)).toEqual(all);
  expect(await found(other, all)).toEqual(all);

  expect(await give(page, "watch")).toBe(true);
  await expect.poll(() => found(other, [...all, "watch"])).toEqual([...all, "watch"]);
  await other.reload();
  await expect(pocket(other)).toBeVisible();
  expect(await found(other, [...all, "watch"])).toEqual([...all, "watch"]);
});
