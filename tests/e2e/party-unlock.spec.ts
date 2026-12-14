import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { navButton, openHome, secretMessage } from "../support/site";

test.use({ access: "none" });

const highFive = (page: Page) => page.getByRole("button", { name: "High five" });
const tabs = (page: Page) => page.locator("button.navbarButton");

test("the party tab waits for 400 high fives, pops in with a message and stays", async ({ page }) => {
  await openHome(page);
  await page.evaluate(() => localStorage.setItem("high-fives", "398"));
  await openHome(page);
  await expect(tabs(page)).toHaveText(["secrets", "changelog"]);

  await highFive(page).click();
  await expect(tabs(page)).toHaveText(["secrets", "changelog"]);
  await page.waitForTimeout(300);
  await highFive(page).click();
  const party = navButton(page, "party");
  await expect(party).toBeVisible();
  await expect(party).toHaveAttribute("data-arrived", "");
  await expect(secretMessage(page)).toHaveText("Party mode unlocked");
  await expect(tabs(page)).toHaveText(["secrets", "party", "changelog"]);
  await expect(party).not.toHaveAttribute("data-arrived", "", { timeout: 4_000 });

  await openHome(page);
  await expect(party).toBeVisible();
  await expect(party).not.toHaveAttribute("data-arrived", "");
  await expect(secretMessage(page)).not.toHaveText("Party mode unlocked");
  await party.click();
  await expect(page.getByTestId("party-container")).toBeAttached();
});

test("the tab the word leaves behind needs no high fives and does not pop in again", async ({ page }) => {
  await openHome(page);
  await page.evaluate(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["party"] })));
  await openHome(page);
  const party = navButton(page, "party");
  await expect(party).toBeVisible();
  await expect(party).not.toHaveAttribute("data-arrived", "");
  expect(await page.evaluate(() => localStorage.getItem("high-fives") ?? "0")).toBe("0");
});
