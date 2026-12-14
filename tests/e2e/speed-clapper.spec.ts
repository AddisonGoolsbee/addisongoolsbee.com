import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { nameEl, openHome, portraits } from "../support/site";
import { RECORD_VIDEO_URL, SPEED_CLAP_GIF } from "../../src/features/speedclap/constants";

const highFive = (page: Page) => page.getByRole("button", { name: "High five" });
const clock = (page: Page) => page.getByTestId("clap-clock");
const audience = (page: Page) => page.getByTestId("audience");
const from = (page: Page, n: number) => page.addInitScript((n) => localStorage.getItem("high-fives") ?? localStorage.setItem("high-fives", String(n)), n);

test("at sixteen hundred the card belongs to the Speed Clapper", async ({ page }) => {
  await from(page, 1600);
  await openHome(page, "/", "Speed Clapper");
  await expect(page.getByTestId("blurb-start")).toContainText("I clap 19.5 times a second");
  await expect(page.getByTestId("speed-clap").getByRole("link", { name: "the video" })).toHaveAttribute("href", RECORD_VIDEO_URL);
  await expect(page.getByTestId("quad-clap")).toBeVisible();
  await expect(page.getByText("When I'm not coding")).toHaveCount(0);
  await expect(portraits(page).first()).toHaveAttribute("src", SPEED_CLAP_GIF);
  await expect(portraits(page).first()).toHaveAttribute("data-portrait", "plain");
  await expect(clock(page)).toHaveText(/0\.0 claps\/s · best 0\.0 · to beat 19\.5/);
});

test("the clap clock counts your presses and keeps your best", async ({ page }) => {
  await from(page, 1600);
  await openHome(page, "/", "Speed Clapper");
  for (let i = 0; i < 6; i++) {
    await highFive(page).click();
    await page.waitForTimeout(90);
  }
  await expect.poll(async () => Number(await clock(page).getAttribute("data-rate"))).toBeGreaterThan(2);
  await expect.poll(async () => Number(await clock(page).getAttribute("data-best"))).toBeGreaterThan(1);
  await expect.poll(async () => Number(await clock(page).getAttribute("data-rate")), { timeout: 8000 }).toBe(0);
  await page.reload();
  await expect(nameEl(page)).toHaveText("Speed Clapper");
  expect(Number(await clock(page).getAttribute("data-best"))).toBeGreaterThan(1);
});

test("beating 19.5 a second raises a cheering crowd that sinks when you stop", async ({ page }) => {
  await from(page, 1600);
  await openHome(page, "/", "Speed Clapper");
  await expect(audience(page)).not.toHaveAttribute("data-cheering");
  await page.evaluate(() => (window as any).__speedClap.fake(17));
  await page.waitForTimeout(3500);
  await expect(audience(page)).not.toHaveAttribute("data-cheering");
  await page.evaluate(() => (window as any).__speedClap.fake(24));
  await expect(audience(page)).toHaveAttribute("data-cheering", "", { timeout: 6000 });
  expect(await page.evaluate(() => (window as any).__speedClap.records)).toBe(1);
  await page.evaluate(() => (window as any).__speedClap.fake(0));
  await expect(audience(page)).not.toHaveAttribute("data-cheering", "", { timeout: 3000 });
});

test("the one press that reaches sixteen hundred hands over the name, and the name still makes a sandwich", async ({ page }) => {
  await from(page, 1599);
  await openHome(page);
  await expect(clock(page)).toHaveCount(0);
  await highFive(page).click();
  await expect(nameEl(page)).toHaveText("Speed Clapper");
  await expect(clock(page)).toBeVisible();
  await nameEl(page).click();
  await expect(nameEl(page)).toHaveText("Sandwich");
  await expect(page.getByTestId("speed-clap")).toHaveCount(0);
  await nameEl(page).click();
  await expect(nameEl(page)).toHaveText("Speed Clapper");
});
