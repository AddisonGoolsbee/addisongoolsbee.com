import type { Locator, Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { blurb, changelog, navButton, openHome, portraits, waitForEntrance } from "../support/site";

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

for (const [width, height] of [
  [1280, 800],
  [2560, 1080],
  [3440, 1440],
]) {
  test(`the card sits centered between the right ear and the right edge at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openHome(page);
    await waitForEntrance(page);
    const card = (await blurb(page).boundingBox())!;
    const portrait = (await portraits(page).first().boundingBox())!;
    const shown = Math.min(portrait.width, (portrait.height * 2598) / 2233);
    const ear = portrait.x + portrait.width / 2 + shown * 0.2;
    const left = card.x - ear;
    const right = width - card.x - card.width;
    expect(Math.abs(left - right)).toBeLessThan(3);
    expect(left).toBeGreaterThan((width - ear) * 0.08);
  });
}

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

for (const id of ["moon", "planet-ring", "planet-berry"]) {
  test(`${id} goes behind the card when held over it, slides out to the card's nearest edge and stays there`, async ({ page }) => {
    await openHome(page);
    await waitForEntrance(page);
    const moon = page.getByTestId(id);
    await expect(moon).toHaveAttribute("data-state", "home");
    const home = await center(moon);
    const box = (await blurb(page).boundingBox())!;
    const drop = { x: box.x + box.width * 0.4, y: box.y + box.height * 0.3 };
    const hand = await steadyHand(page);
    await hand("mousePressed", home.x, home.y);
    for (let i = 1; i <= 30; i++) await hand("mouseMoved", home.x + ((drop.x - home.x) * i) / 30, home.y + ((drop.y - home.y) * i) / 30);
    await expect(moon).toHaveAttribute("data-state", "held");
    const z = await page.evaluate((id) => {
      const wrap = document.querySelector(`[data-testid="${id}"]`)!.parentElement!;
      const card = document.querySelector('[data-testid="blurb"]')!;
      return { moon: Number(getComputedStyle(wrap).zIndex), card: Number(getComputedStyle(card).zIndex) };
    }, id);
    expect(z.moon).toBeLessThan(z.card);
    for (let i = 0; i < 12; i++) await hand("mouseMoved", drop.x, drop.y);
    const released = Date.now();
    await hand("mouseReleased", drop.x, drop.y);
    await page.mouse.move(5, 5);
    await expect(moon).toHaveAttribute("data-state", "rest", { timeout: 4_000 });
    expect(Date.now() - released).toBeLessThan(3_000);
    const out = await center(moon);
    const outside = out.y < box.y || out.y > box.y + box.height || out.x < box.x || out.x > box.x + box.width;
    expect(outside).toBe(true);
    const edge = Math.min(Math.abs(out.y - box.y), Math.abs(out.y - box.y - box.height), Math.abs(out.x - box.x), Math.abs(out.x - box.x - box.width));
    const r = (await moon.boundingBox())!.width * 0.26;
    expect(edge).toBeLessThan(r);
    expect(Math.hypot(out.x - home.x, out.y - home.y)).toBeGreaterThan(50);
    await page.waitForTimeout(600);
    const later = await center(moon);
    expect(Math.hypot(later.x - out.x, later.y - out.y)).toBeLessThan(0.5);
  });
}
