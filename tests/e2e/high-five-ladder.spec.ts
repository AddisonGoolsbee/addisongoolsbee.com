import { test, expect, DEV_COUNTER_PATH, HIGH_FIVES_AFTER, HIGH_FIVES_BEFORE } from "../support/fixtures";
import { openHome, secretMessage } from "../support/site";
import type { Page, Route } from "@playwright/test";

const highFive = (page: Page) => page.getByRole("button", { name: "Clap", exact: true });
const found = (page: Page, id: string) => page.evaluate((id) => (window as any).__pocket.found(id) as boolean, id);
const mine = (page: Page) => page.getByTestId("my-high-fives");
const global = (page: Page, n: number) => page.getByText(`${n.toLocaleString("en-US")} global claps`);
const stored = (page: Page) => page.evaluate(() => Number(localStorage.getItem("high-fives")));
const from = (page: Page, n: number) =>
  page.addInitScript((n) => {
    if (localStorage.getItem("high-fives") !== null) return;
    localStorage.setItem("high-fives", String(n));
    localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
  }, n);
const clapsHeard = (page: Page) => page.evaluate(() => (window as any).__sfx.fired.filter((s: string) => s === "/sounds/clap.mp3").length as number);

test("your own count sits under the global one and always names the next rung", async ({ page }) => {
  await openHome(page);
  await expect(mine(page)).toHaveCount(0);
  await highFive(page).click();
  await page.waitForTimeout(300);
  await highFive(page).click();
  await expect(mine(page)).toHaveText("2 yours · next at 25");
});

test("twenty five gives the Clappy Plant and names a hundred next", async ({ page }) => {
  await from(page, 24);
  await openHome(page);
  await highFive(page).click();
  await expect(secretMessage(page).filter({ hasText: "Clappy" })).toHaveText("You got the Clappy Plant");
  await expect(mine(page)).toHaveText("25 yours · next at 100");
  expect(await found(page, "high-five-25")).toBe(true);
});

test("holding Enter on the button counts one high five", async ({ page }) => {
  await openHome(page);
  await highFive(page).focus();
  await page.keyboard.down("Enter");
  for (let i = 0; i < 20; i++) await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(mine(page)).toHaveText("1 yours · next at 25");
});

test("the global count goes up the moment you press, before the counter answers", async ({ page }) => {
  let answer!: () => Promise<void>;
  await page.route(`**${DEV_COUNTER_PATH}/hit/**`, (route: Route) => {
    answer = () => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: HIGH_FIVES_AFTER }) });
  });
  await openHome(page);
  await expect(global(page, HIGH_FIVES_BEFORE)).toBeVisible();
  await highFive(page).click();
  await expect(global(page, HIGH_FIVES_AFTER)).toBeVisible();
  await expect.poll(() => typeof answer).toBe("function");
  await answer();
  await page.waitForTimeout(200);
  await expect(global(page, HIGH_FIVES_AFTER)).toBeVisible();
});

test("two clap rings and the held quiet mittens count every press a thousand times, but a press stops at the next rung and claims only that one", async ({ page }) => {
  await from(page, 990);
  await openHome(page);
  await page.evaluate(() => {
    const pocket = (window as any).__pocket;
    ["clap-ring-brass", "clap-ring-silver", "quiet-power-mittens"].forEach((id) => pocket.give(id));
    pocket.hold("quiet-power-mittens");
  });
  await highFive(page).click();
  await expect(mine(page)).toHaveText("1,600 yours ×1,000 · next at 6,400");
  await expect(secretMessage(page).filter({ hasText: "Next thing" })).toHaveText("Next thing at 6,400.");
  expect(await found(page, "high-five-1600")).toBe(true);
  await expect(global(page, HIGH_FIVES_AFTER)).toBeVisible();
  await highFive(page).click();
  await expect(mine(page)).toHaveText("2,600 yours ×1,000 · next at 6,400");
});

test("sixty four hundred switches on an auto clapper that keeps clapping on other pages, and its mute silences presses", async ({ page }) => {
  const hits: string[] = [];
  page.on("request", (r) => r.url().includes(`${DEV_COUNTER_PATH}/hit/`) && hits.push(r.url()));
  await from(page, 6399);
  await openHome(page);
  await highFive(page).click();
  await expect(secretMessage(page).filter({ hasText: "Auto Clapper" })).toHaveText("You got the Auto Clapper");
  const auto = page.getByTestId("auto-clapper");
  await expect(auto).toHaveAttribute("aria-checked", "true");
  await expect(highFive(page)).toHaveAttribute("data-auto-clapping", "");
  await expect.poll(() => stored(page)).toBeGreaterThan(6405);
  expect(hits).toHaveLength(1);

  await page.getByTestId("clapper-mute").click();
  await expect(highFive(page)).toHaveAttribute("data-sfx", "off");
  const heard = await clapsHeard(page);
  await highFive(page).click();
  await page.waitForTimeout(300);
  expect(await clapsHeard(page)).toBe(heard);

  await auto.click();
  await expect(highFive(page)).not.toHaveAttribute("data-auto-clapping", "");
  await auto.click();
  await page.goto("/no-such-page");
  const there = await stored(page);
  await expect.poll(() => stored(page)).toBeGreaterThan(there + 3);
});

test("every auto clap plays the clap while the button is in view, unless the clapper or the site is muted", async ({ page }) => {
  await from(page, 6399);
  await openHome(page);
  await highFive(page).click();
  await expect(page.getByTestId("auto-clapper")).toHaveAttribute("aria-checked", "true");
  await highFive(page).scrollIntoViewIfNeeded();
  const pressed = await clapsHeard(page);
  await expect.poll(() => clapsHeard(page)).toBeGreaterThan(pressed + 3);

  const quiet = async () => {
    const heard = await clapsHeard(page);
    const at = await stored(page);
    await expect.poll(() => stored(page)).toBeGreaterThan(at + 3);
    expect(await clapsHeard(page)).toBe(heard);
  };
  await page.getByTestId("clapper-mute").click();
  await quiet();
  await page.getByTestId("clapper-mute").click();
  await page.getByTestId("jukebox").click();
  await page.getByTestId("jukebox-mute").click();
  await expect(page.getByTestId("jukebox-mute")).toHaveAttribute("aria-pressed", "true");
  await quiet();
});

test("an edited count goes back to the last sealed one and is not a find", async ({ page }) => {
  await openHome(page);
  await highFive(page).click();
  await expect(mine(page)).toHaveText("1 yours · next at 25");
  await page.evaluate(() => localStorage.setItem("high-fives", "179000"));
  await page.waitForTimeout(300);
  await highFive(page).click();
  await expect(mine(page)).toHaveText("2 yours · next at 25");
  expect(await found(page, "high-five-cooked")).toBe(false);
});
