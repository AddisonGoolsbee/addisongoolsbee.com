import { test, expect } from "../support/fixtures";
import { openHome, secretMessage } from "../support/site";
import type { Page } from "@playwright/test";

const highFive = (page: Page) => page.getByRole("button", { name: "High five" });
const found = (page: Page, id: string) => page.evaluate((id) => (window as any).__pocket.found(id) as boolean, id);
const mine = (page: Page) => page.getByTestId("my-high-fives");
const from = (page: Page, n: number) => page.addInitScript((n) => localStorage.getItem("high-fives") ?? localStorage.setItem("high-fives", String(n)), n);

test("your own count sits under the global one and always names the next milestone", async ({ page }) => {
  await openHome(page);
  await expect(mine(page)).toHaveCount(0);
  await highFive(page).click();
  await page.waitForTimeout(300);
  await highFive(page).click();
  await expect(mine(page)).toHaveText("2 yours · next at 25");
});

test("a milestone says where the next one is", async ({ page }) => {
  await from(page, 99);
  await openHome(page);
  await highFive(page).click();
  await expect(secretMessage(page).filter({ hasText: "Next thing" })).toHaveText("Next thing at 250.");
  await expect(mine(page)).toHaveText("100 yours · next at 250");
  expect(await found(page, "high-five-100")).toBe(true);
});

test("holding Enter on the button counts one high five", async ({ page }) => {
  await openHome(page);
  await highFive(page).focus();
  await page.keyboard.down("Enter");
  for (let i = 0; i < 20; i++) await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(mine(page)).toHaveText("1 yours · next at 25");
});

test("the golden hand from two fifty counts every high five twice while you hold it", async ({ page }) => {
  await from(page, 249);
  await openHome(page);
  await highFive(page).click();
  await expect.poll(() => page.evaluate(() => (window as any).__pocket.has("golden-hand"))).toBe(true);
  await page.evaluate(() => (window as any).__pocket.hold("golden-hand"));
  await expect(mine(page)).toHaveText("250 yours ×2 · next at 500");
  await page.waitForTimeout(300);
  await highFive(page).click();
  await expect(mine(page)).toHaveText("252 yours ×2 · next at 500");
});

test("five hundred draws a hand in the stars, two thousand throws a star with every high five", async ({ page }) => {
  await from(page, 499);
  await openHome(page);
  await expect(page.getByTestId("hand-constellation")).toHaveCount(0);
  await highFive(page).click();
  await expect(page.getByTestId("hand-constellation")).toBeVisible();
  await page.evaluate(() => {
    localStorage.setItem("high-fives", "1999");
    localStorage.removeItem("high-fives-seal");
  });
  await page.waitForTimeout(300);
  await highFive(page).click();
  await page.waitForTimeout(300);
  await highFive(page).click();
  await expect(page.getByTestId("shooting-star").first()).toBeAttached();
});

test("ten thousand turns the hand gold, and every ten thousand after adds a gold star", async ({ page }) => {
  await from(page, 9999);
  await page.addInitScript(() => {
    const p = JSON.parse(localStorage.getItem("pocket") ?? '{"v":1,"items":[],"found":[],"held":null}');
    if (!p.found.includes("high-five-500")) p.found.push("high-five-500");
    localStorage.setItem("pocket", JSON.stringify(p));
  });
  await openHome(page, "/", "Speed Clapper");
  await highFive(page).click();
  await expect(page.getByTestId("hand-constellation")).toHaveAttribute("data-gold", "");
  await expect(mine(page)).toHaveText("10,000 yours · next at 20,000");
  await page.evaluate(() => {
    localStorage.setItem("high-fives", "29999");
    localStorage.removeItem("high-fives-seal");
  });
  await page.waitForTimeout(300);
  await highFive(page).click();
  await expect(page.locator("[data-gold-star]")).toHaveCount(2);
});

test("a silly edit to the stored count is a find of its own", async ({ page }) => {
  await openHome(page);
  expect(await found(page, "high-five-cooked")).toBe(false);
  await page.evaluate(() => localStorage.setItem("high-fives", "179000"));
  await highFive(page).click();
  await expect.poll(() => found(page, "high-five-cooked")).toBe(true);
  await expect(mine(page)).toHaveText("179,001 yours · next at 180,000");
});
