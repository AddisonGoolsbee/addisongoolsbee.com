import { test, expect } from "../support/fixtures";
import { openHome, secretMessage } from "../support/site";
import type { Page } from "@playwright/test";

const highFive = (page: Page) => page.getByRole("button", { name: "High five" });
const plant = (page: Page) => page.getByTestId("plant");
const from = (page: Page, n: number) => page.addInitScript((n) => localStorage.getItem("high-fives") ?? localStorage.setItem("high-fives", String(n)), n);

test("the Clappy Plant shows up at 25 high fives", async ({ page }) => {
  await from(page, 24);
  await openHome(page);
  await expect(plant(page)).toHaveCount(0);
  await highFive(page).click();
  await expect(secretMessage(page).filter({ hasText: "Clappy" })).toHaveText("You got the Clappy Plant");
  await expect(plant(page)).toHaveAttribute("data-leaves", "0");
  await expect(plant(page)).toHaveAttribute("data-height", "67");
});

test("a leaf unfurls at its count and is still there after a reload", async ({ page }) => {
  await from(page, 48);
  await openHome(page);
  await expect(plant(page)).toHaveAttribute("data-leaves", "1");
  await highFive(page).click();
  await expect(plant(page)).toHaveAttribute("data-leaves", "2");
  await expect(plant(page)).toHaveAttribute("data-unfurling", "0");
  expect(await page.evaluate(() => (window as any).__sfx.fired)).toContain("plant.bloop");
  await page.reload();
  await expect(plant(page)).toHaveAttribute("data-leaves", "2");
  await expect(plant(page)).toHaveAttribute("data-unfurling", "0");
  await expect(secretMessage(page).filter({ hasText: "Clappy" })).toHaveCount(0);
});

test("scrolling up climbs a plant taller than the screen and scrolling down comes back", async ({ page }) => {
  await from(page, 100_000);
  await openHome(page);
  await expect(plant(page)).toHaveAttribute("data-height", "2445");
  await page.mouse.move(1400, 450);
  await page.mouse.wheel(0, -800);
  await expect(plant(page)).toHaveAttribute("data-climb", "800");
  await expect(page.locator(".sky")).toHaveCSS("top", "800px");
  await page.mouse.wheel(0, -100_000);
  await expect.poll(async () => Number(await plant(page).getAttribute("data-climb"))).toBeGreaterThan(1500);
  await page.mouse.wheel(0, 100_000);
  await expect(plant(page)).toHaveAttribute("data-climb", "0");
  await expect(page.locator(".sky")).toHaveCSS("top", "0px");
});
