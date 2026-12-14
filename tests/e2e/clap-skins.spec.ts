import { test, expect } from "../support/fixtures";
import { openHome, secretMessage } from "../support/site";
import type { Page } from "@playwright/test";

const highFive = (page: Page) => page.getByRole("button", { name: "Clap", exact: true });
const fired = (page: Page) => page.evaluate(() => (window as any).__sfx.fired as string[]);
const from = (page: Page, n: number) =>
  page.addInitScript((n) => {
    if (localStorage.getItem("high-fives") !== null) return;
    localStorage.setItem("high-fives", String(n));
    localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
  }, n);

test("25,600 unlocks the sound and effect pickers, picks persist, and a press uses them", async ({ page }) => {
  await from(page, 25_599);
  await openHome(page);
  await expect(page.getByTestId("clap-skins")).toHaveCount(0);
  await highFive(page).click();
  await expect(secretMessage(page).filter({ hasText: "Clap Skins" })).toHaveText("You got Clap Skins");
  const skins = page.getByTestId("clap-skins");
  await expect(skins).toBeVisible();
  await expect(page.getByTestId("clap-sound-clap")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("clap-effect-confetti")).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("auto-clapper").click();
  await expect(page.getByTestId("auto-clapper")).toHaveAttribute("aria-checked", "false");

  await page.getByTestId("clap-sound-block").click();
  await expect.poll(() => fired(page)).toContain("clap.block");
  await page.getByTestId("clap-effect-stars").click();
  await expect(page.getByTestId("clap-skin-burst")).toHaveAttribute("data-effect", "stars");
  await expect(page.getByTestId("clap-skins-name")).toHaveText("Stars");
  await page.mouse.move(0, 0);
  await expect(page.getByTestId("clap-skins-name")).toHaveText("Wood block · Stars");

  await page.reload();
  await expect(page.getByTestId("clap-sound-block")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("clap-effect-stars")).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("clap-effect-petals").click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(150);
  const before = (await fired(page)).filter((s) => s === "clap.block").length;
  await highFive(page).click();
  await expect.poll(async () => (await fired(page)).filter((s) => s === "clap.block").length).toBeGreaterThan(before);
  expect(await fired(page)).not.toContain("/sounds/clap.mp3");
  const burst = page.getByTestId("clap-skin-burst");
  await expect(burst).toHaveAttribute("data-effect", "petals");
  await expect.poll(async () => Number(await burst.getAttribute("data-pieces"))).toBeGreaterThan(0);

  await page.getByTestId("clapper-mute").click();
  await expect(highFive(page)).toHaveAttribute("data-sfx", "off");
});
