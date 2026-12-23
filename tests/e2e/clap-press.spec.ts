import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { openHome, settled } from "../support/site";

declare global {
  interface Window {
    __least: number;
    __presses: number;
    __autoPresses: number;
  }
}

const highFive = (page: Page) => page.getByRole("button", { name: "Clap", exact: true });
const stored = (page: Page) => page.evaluate(() => Number(localStorage.getItem("high-fives")));
const clapsHeard = (page: Page) => page.evaluate(() => (window.__sfx?.fired ?? []).filter((s: string) => s === "/sounds/clap.mp3").length as number);
const autoFrom = (page: Page, n: number, mute = false) =>
  page.addInitScript(
    ([n, mute]) => {
      if (localStorage.getItem("high-fives") !== null) return;
      localStorage.setItem("high-fives", String(n));
      localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
      localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["auto-clapper"], found: [], held: null }));
      localStorage.setItem("high-fives-auto", "on");
      if (mute) localStorage.setItem("high-fives-mute", "on");
    },
    [n, mute] as const,
  );

const watchScale = (page: Page) =>
  page.evaluate(() => {
    const el = document.querySelector<HTMLElement>("[data-high-five]")!;
    const w = window;
    w.__least = Infinity;
    w.__presses = 0;
    new MutationObserver(() => el.hasAttribute("data-pressed") && w.__presses++).observe(el, { attributes: true, attributeFilter: ["data-pressed"] });
    const look = () => {
      w.__least = Math.min(w.__least, new DOMMatrix(getComputedStyle(el).transform).a);
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });

test("a tap that lets go at once still shows the whole press", async ({ page }) => {
  await openHome(page);
  const box = (await highFive(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await settled(page, "[data-high-five]");
  await watchScale(page);
  await page.mouse.down();
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.__least)).toBeLessThan(0.96);
});

test("the auto clapper presses the button while muted, then shows it's your turn one short of the next rung until you clap", { tag: "@realtime" }, async ({ page }) => {
  await autoFrom(page, 6350, true);
  await page.addInitScript(() => {
    const w = window;
    w.__autoPresses = 0;
    new MutationObserver((records) => {
      for (const r of records) if ((r.target as Element).matches("[data-high-five][data-pressed]")) w.__autoPresses++;
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-pressed"] });
  });
  await openHome(page);
  await expect(highFive(page)).toHaveAttribute("data-auto-clapping", "");
  await expect(page.getByTestId("your-turn")).toBeVisible({ timeout: 15_000 });
  await expect(highFive(page)).not.toHaveAttribute("data-auto-clapping", "");
  expect(await stored(page)).toBe(6399);
  expect(await page.evaluate(() => window.__autoPresses)).toBeGreaterThanOrEqual(40);
  await highFive(page).click();
  await expect(page.getByTestId("your-turn")).toHaveCount(0);
  expect(await page.evaluate(() => window.__pocket!.found("high-five-6400"))).toBe(true);
  await expect(highFive(page)).toHaveAttribute("data-auto-clapping", "");
  await expect.poll(() => stored(page)).toBeGreaterThan(6402);
});

test("the auto clapper keeps counting off the home page but only claps out loud where its button is", async ({ page }) => {
  await autoFrom(page, 7000);
  await openHome(page);
  await page.mouse.click(5, 5);
  await expect.poll(() => clapsHeard(page)).toBeGreaterThan(3);
  await page.goto("/no-such-page");
  await page.mouse.click(5, 5);
  await page.getByTestId("not-found-home").hover();
  await expect.poll(() => page.evaluate(() => (window.__sfx?.fired ?? []).includes("ui.hover"))).toBe(true);
  const at = await stored(page);
  await expect.poll(() => stored(page)).toBeGreaterThan(at + 5);
  expect(await clapsHeard(page)).toBe(0);
});
