import type { Locator, Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { blurb, changelog, navButton, openHome, waitForEntrance } from "../support/site";

async function center(locator: Locator) {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function steadyHand(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const start = Date.now() / 1000;
  let n = 0;
  return (type: "mousePressed" | "mouseMoved" | "mouseReleased", x: number, y: number) =>
    cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, timestamp: start + n++ * 0.016 });
}

test("the card hugs the portrait on a wide monitor", async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1080 });
  await openHome(page);
  await waitForEntrance(page);
  const card = (await blurb(page).boundingBox())!;
  expect(card.x).toBeCloseTo(Math.min(2560 * 0.22, 1080 * 0.36) + 1080 * 0.31, -1);
  expect(card.x + card.width).toBeLessThan(2560 * 0.65);
});

test("High five is a calm flat gem: three facets, one outline, no shadow or gradient", async ({ page }) => {
  await openHome(page);
  const button = page.locator("[data-high-five]");
  await expect(button.locator("svg polygon:not(.gem-edge)")).toHaveCount(3);
  await expect(button.locator("svg polygon.gem-edge")).toHaveCount(1);
  const style = await button.evaluate((el) => ({ shadow: getComputedStyle(el).boxShadow, image: getComputedStyle(el).backgroundImage }));
  expect(style).toEqual({ shadow: "none", image: "none" });
});

test("the changelog is the blurb's turquoise and moonlit, flat, and its hidden line matches the panel", async ({ page }) => {
  await openHome(page);
  const band = await blurb(page).locator(".bg-turquoise").first().evaluate((el) => getComputedStyle(el).backgroundColor);
  const card = await blurb(page).locator(".paper").evaluate((el) => getComputedStyle(el).backgroundColor);
  await navButton(page, "changelog").click();
  const panel = changelog(page);
  await expect(panel).toBeVisible();
  const look = (el: Element) => ({ bg: getComputedStyle(el).backgroundColor, image: getComputedStyle(el).backgroundImage, shadow: getComputedStyle(el).boxShadow });
  expect(await panel.evaluate(look)).toEqual({ bg: band, image: "none", shadow: "none" });
  const entry = await panel.getByTestId("changelog-card").first().evaluate(look);
  expect(entry).toEqual({ bg: card, image: "none", shadow: "none" });
  const ink = await page.getByTestId("changelog-ink").evaluate((el) => getComputedStyle(el).color);
  expect(ink).toBe(band);
});

test("a thrown moon flies behind the card and comes home when it stops under it", async ({ page }) => {
  await openHome(page);
  await waitForEntrance(page);
  const moon = page.getByTestId("moon");
  await expect(moon).toHaveAttribute("data-state", "home");
  const home = await center(moon);
  const card = await center(blurb(page));
  const hand = await steadyHand(page);
  await hand("mousePressed", home.x, home.y);
  for (let i = 1; i <= 30; i++) await hand("mouseMoved", home.x + ((card.x - home.x) * i) / 30, home.y + ((card.y - home.y) * i) / 30);
  await expect(moon).toHaveAttribute("data-state", "held");
  const z = await page.evaluate(() => {
    const wrap = document.querySelector('[data-testid="moon"]')!.parentElement!;
    const box = document.querySelector('[data-testid="blurb"]')!;
    return { moon: Number(getComputedStyle(wrap).zIndex), card: Number(getComputedStyle(box).zIndex) };
  });
  expect(z.moon).toBeLessThan(z.card);
  for (let i = 0; i < 12; i++) await hand("mouseMoved", card.x, card.y);
  await hand("mouseReleased", card.x, card.y);
  await page.mouse.move(5, 5);
  await expect(moon).toHaveAttribute("data-state", "home", { timeout: 15_000 });
  const back = await center(moon);
  expect(Math.hypot(back.x - home.x, back.y - home.y)).toBeLessThan(4);
});
