import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { navButton, openHome } from "../support/site";

test.use({ access: "none" });

const highFive = (page: Page) => page.getByRole("button", { name: "Clap", exact: true });
const tabs = (page: Page) => page.locator("button.navbarButton");
const bottomMessage = (page: Page) => page.locator('div[role="status"]');
const fired = (page: Page) => page.evaluate(() => (window as unknown as { __sfx: { fired: string[] } }).__sfx.fired);
const from = (page: Page, n: number) =>
  page.addInitScript((n) => {
    if (localStorage.getItem("high-fives") !== null) return;
    localStorage.setItem("high-fives", String(n));
    localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
  }, n);

test("the party tab waits for the 400th high five, then arrives with a horn and lights, and stays", async ({ page }) => {
  await from(page, 399);
  await openHome(page);
  await expect(tabs(page)).toHaveText(["secrets", "changelog"]);

  await highFive(page).click();
  const party = navButton(page, "party");
  await expect(party).toBeVisible();
  await expect(party).toHaveAttribute("data-arrived", "");
  await expect(bottomMessage(page)).toHaveText("Party mode unlocked");
  await expect(page.getByTestId("party-arrival")).toBeAttached();
  await expect.poll(() => fired(page)).toContain("party.horn");
  await expect(tabs(page)).toHaveText(["secrets", "party", "changelog"]);
  await expect(party).not.toHaveAttribute("data-arrived", "", { timeout: 6_000 });
  await expect(page.getByTestId("party-arrival")).toHaveCount(0);

  await openHome(page);
  await expect(party).toBeVisible();
  await expect(party).not.toHaveAttribute("data-arrived", "");
  await expect(page.getByTestId("party-arrival")).toHaveCount(0);
  await party.click();
  await expect(page.getByTestId("party-container")).toBeAttached();
});

test("the tab the word leaves behind needs no high fives and makes no entrance", async ({ page }) => {
  await openHome(page);
  await page.evaluate(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["party"] })));
  await openHome(page);
  const party = navButton(page, "party");
  await expect(party).toBeVisible();
  await expect(party).not.toHaveAttribute("data-arrived", "");
  await expect(page.getByTestId("party-arrival")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("high-fives"))).toBeNull();
});
