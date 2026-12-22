import { writeFileSync } from "node:fs";
import { test, expect } from "../support/fixtures";
import type { Page } from "@playwright/test";

const SHOTS = process.env.LETTER_SHOTS;
const SIZES: [number, number][] = [
  [360, 800], [375, 667], [390, 844], [412, 915], [430, 932], [844, 390], [600, 960], [768, 1024], [820, 1180],
  [1024, 768], [1024, 1366], [1280, 720], [1280, 800], [1366, 768], [1440, 900], [1920, 1080], [2560, 1440],
];
const LETTERS = { complaint: "neighbor-noise-complaint", cease: "neighbor-cease-and-desist", invite: "neighbor-invitation", thanks: "neighbor-thank-you-note" } as const;
const POSTCARD = "neighbor-postcard";

const hold = (page: Page, id: string | null) => page.evaluate((id) => (window as any).__pocket.hold(id), id);
const settle = (page: Page) =>
  page.evaluate(async () => {
    const mine = document.getAnimations().filter((a) => ((a.effect as KeyframeEffect | null)?.target as Element | null)?.closest("[data-testid=neighbor-letters], [data-testid=neighbor-postcards]"));
    await Promise.all(mine.map((a) => a.finished));
    await document.fonts.ready;
  });

interface Fit {
  margin: number;
  inside: boolean;
  clipped: string[];
  lastAbove: boolean;
  corner: boolean;
  hand: boolean;
  overflow: number;
  size: string;
}

async function measureLetter(page: Page): Promise<Fit> {
  return page.evaluate(() => {
    const card = document.querySelector<HTMLElement>("[data-testid=neighbor-letter] [role=dialog]")!;
    const scroll = document.querySelector<HTMLElement>("[data-testid=neighbor-letter-paper]")!;
    const r = card.getBoundingClientRect();
    const onScreen = document.querySelector<HTMLElement>("[data-testid=neighbor-letter-close]")!.getBoundingClientRect();
    card.style.transition = "none";
    card.style.transform = "none";
    const fold = document.querySelector<HTMLElement>("[data-testid=neighbor-letter-close]")!.getBoundingClientRect();
    const s = scroll.getBoundingClientRect();
    const box = { left: s.left + scroll.clientLeft, right: s.left + scroll.clientLeft + scroll.clientWidth };
    const blocks = [...scroll.querySelectorAll<HTMLElement>(".nb-text > :not(.nb-stamp):not(svg)")];
    const clipped = blocks
      .flatMap((b) => [b, ...b.querySelectorAll<HTMLElement>("p, li, span")])
      .filter((el) => {
        const e = el.getBoundingClientRect();
        return el.scrollWidth > el.clientWidth + 1 || e.left < box.left - 1 || e.right > box.right + 1;
      })
      .map((el) => el.textContent!.slice(0, 30));
    const overflow = scroll.scrollHeight - scroll.clientHeight;
    scroll.scrollTop = scroll.scrollHeight;
    const last = blocks[blocks.length - 1].getBoundingClientRect();
    card.style.transform = "";
    card.style.transition = "";
    const vw = innerWidth;
    const vh = innerHeight;
    return {
      margin: Math.round(Math.min(r.left, r.top, vw - r.right, vh - r.bottom)),
      inside: r.left >= 0 && r.top >= 0 && r.right <= vw && r.bottom <= vh,
      clipped,
      lastAbove: last.bottom <= fold.top + 1 && last.bottom <= s.bottom,
      corner: onScreen.left >= 0 && onScreen.top >= 0 && onScreen.right <= vw && onScreen.bottom <= vh,
      hand: getComputedStyle(scroll.querySelector(".nb-text")!).fontFamily.includes("Caveat") && document.fonts.check("16px Caveat"),
      overflow,
      size: `${Math.round(r.width)}x${Math.round(r.height)}`,
    };
  });
}

async function measurePostcard(page: Page): Promise<Fit> {
  return page.evaluate(() => {
    const card = document.querySelector<HTMLElement>("[data-testid=neighbor-postcard] [role=dialog]")!;
    const back = document.querySelector<HTMLElement>("[data-testid=neighbor-postcard-back]")!;
    const fold = document.querySelector<HTMLElement>("[data-testid=neighbor-postcard-close]")!.getBoundingClientRect();
    const r = card.getBoundingClientRect();
    card.style.transition = "none";
    card.style.transform = "none";
    const b = back.getBoundingClientRect();
    const clipped = [...back.querySelectorAll<HTMLElement>("p")]
      .filter((el) => {
        const e = el.getBoundingClientRect();
        return el.scrollWidth > el.clientWidth + 1 || e.left < b.left - 1 || e.right > b.right + 1 || e.top < b.top - 1 || e.bottom > b.bottom + 1;
      })
      .map((el) => el.textContent!.slice(0, 30));
    card.style.transform = "";
    card.style.transition = "";
    const vw = innerWidth;
    const vh = innerHeight;
    return {
      margin: Math.round(Math.min(r.left, r.top, vw - r.right, vh - r.bottom)),
      inside: r.left >= 0 && r.top >= 0 && r.right <= vw && r.bottom <= vh,
      clipped,
      lastAbove: true,
      corner: fold.left >= 0 && fold.top >= 0 && fold.right <= vw && fold.bottom <= vh,
      hand: getComputedStyle(back).fontFamily.includes("Caveat") && document.fonts.check("16px Caveat"),
      overflow: 0,
      size: `${Math.round(r.width)}x${Math.round(r.height)}`,
    };
  });
}

for (const [w, h] of SIZES) {
  test(`every letter and the postcard fit on paper at ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/");
    await page.waitForFunction(() => !!(window as any).__pocket?.item("neighbor-postcard"));
    await page.evaluate((ids) => ids.forEach((id) => (window as any).__pocket.give(id)), [...Object.values(LETTERS), POSTCARD]);
    await expect(page.getByTestId("pocket")).toHaveCount(1);
    const rows: Record<string, Fit> = {};
    for (const [letter, id] of Object.entries(LETTERS)) {
      await hold(page, null);
      await hold(page, id);
      const view = page.getByTestId("neighbor-letter");
      await expect(view).toHaveAttribute("data-letter", letter);
      await expect(view).toHaveAttribute("data-phase", "open");
      await settle(page);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${w}x${h}-${letter}.png` });
      rows[letter] = await measureLetter(page);
      await page.keyboard.press("Escape");
      await expect(view).toHaveCount(0, { timeout: 3_000 });
    }
    await hold(page, null);
    await hold(page, POSTCARD);
    const card = page.getByTestId("neighbor-postcard");
    await expect(card).toHaveAttribute("data-side", "back", { timeout: 6_000 });
    await expect(card.locator(".nb-pc-corner-hide")).toHaveCount(0);
    await settle(page);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${w}x${h}-postcard.png` });
    rows.postcard = await measurePostcard(page);
    await page.getByTestId("neighbor-postcard-close").click();
    await expect(card).toHaveCount(0, { timeout: 3_000 });
    if (SHOTS) writeFileSync(`${SHOTS}/${w}x${h}.json`, JSON.stringify(rows));
    for (const [name, fit] of Object.entries(rows)) {
      expect.soft(fit.inside, `${name} paper inside ${w}x${h} (${fit.size}, margin ${fit.margin})`).toBe(true);
      expect.soft(fit.margin, `${name} margin at ${w}x${h}`).toBeGreaterThanOrEqual(6);
      expect.soft(fit.clipped, `${name} clipped text at ${w}x${h}`).toEqual([]);
      expect.soft(fit.lastAbove, `${name} last line clear of the fold corner at ${w}x${h}`).toBe(true);
      expect.soft(fit.corner, `${name} fold corner on screen at ${w}x${h}`).toBe(true);
      expect.soft(fit.hand, `${name} in the handwriting face at ${w}x${h}`).toBe(true);
    }
  });
}

test("tapping outside folds a letter away and it opens again from the pocket", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => !!(window as any).__pocket?.item("neighbor-postcard"));
  await page.evaluate((id) => (window as any).__pocket.give(id), LETTERS.complaint);
  await expect(page.getByTestId("pocket")).toHaveCount(1);
  await hold(page, LETTERS.complaint);
  const view = page.getByTestId("neighbor-letter");
  await expect(view).toHaveAttribute("data-phase", "open");
  await page.mouse.click(8, 8);
  await expect(view).toHaveAttribute("data-phase", "fold");
  await expect(view).toHaveCount(0, { timeout: 3_000 });
  await hold(page, null);
  await hold(page, LETTERS.complaint);
  await expect(view).toHaveAttribute("data-phase", "open");
  await page.getByTestId("neighbor-letter-close").click();
  await expect(view).toHaveCount(0, { timeout: 3_000 });
});
