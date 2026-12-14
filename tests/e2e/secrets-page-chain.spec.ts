import type { Locator } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { blurb, navButton, openHome, typeSecret } from "../support/site";

const WIDER = "The page just got wider. Scroll it sideways.";
const MACHINE = "The page shrank back. Something useless turned up halfway back up.";

const inView = (el: Locator) =>
  el.evaluate((node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const t = range.getBoundingClientRect();
    return t.width > 0 && t.left >= 0 && t.right <= innerWidth && t.top >= 0 && t.bottom <= innerHeight;
  });

test("the secrets page hides how far it scrolls, its bottom holds a word, and that word widens it", async ({ page }) => {
  await openHome(page);
  await navButton(page, "secrets").click();
  await expect(blurb(page).getByText("Nice job finding this!")).toBeVisible();
  const box = page.locator(".blurb-scroll");
  await expect(box).not.toHaveAttribute("data-more");
  expect(await box.evaluate((el) => (el as HTMLElement).offsetWidth - el.clientWidth)).toBe(0);
  const bottom = page.getByTestId("page-bottom");
  await expect(bottom).not.toBeEmpty();
  await expect(bottom).not.toBeInViewport();
  await box.hover();
  for (let i = 0; i < 20 && !(await inView(bottom)); i++) await page.mouse.wheel(0, 2500);
  expect(await inView(bottom)).toBe(true);
  expect(await box.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await typeSecret(page, (await bottom.textContent())!);
  await expect(page.locator('div[role="status"]')).toHaveText(WIDER);
  const wide = page.getByTestId("page-wide");
  await expect(wide).not.toBeEmpty();
  expect(await box.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeGreaterThan(1000);
  expect(await inView(wide)).toBe(false);
  for (let i = 0; i < 20 && !(await inView(wide)); i++) await page.mouse.wheel(2500, 0);
  expect(await inView(wide)).toBe(true);
  await typeSecret(page, (await wide.textContent())!);
  await expect(page.locator('div[role="status"]')).toHaveText(MACHINE);
  await expect.poll(() => box.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await expect(page.getByTestId("page-machine")).toBeVisible();
});
