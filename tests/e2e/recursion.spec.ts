import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { changelog, liveChangelogCard, navButton, openHome, portraits } from "../support/site";

declare global {
  interface Window {
    __leftAt?: string;
  }
}

for (const [query, copies] of [
  ["", 1],
  ["?recursion=0", 1],
  ["?recursion=3", 4],
  ["?recursion=10", 11],
  ["?recursion=100", 101],
  ["?recursion=500", 101],
  ["?recursion=-2", 1],
] as const) {
  test(`/${query} stacks ${copies} portrait${copies > 1 ? "s" : ""}`, async ({ page }) => {
    await openHome(page, `/${query}`, copies === 101 ? null : undefined);
    await expect(portraits(page)).toHaveCount(copies);
  });
}

test("at a hundred levels the back copies never let the page pan sideways", async ({ page }) => {
  await openHome(page, "/?recursion=100", null);
  await expect(portraits(page)).toHaveCount(101);
  const panned = await page.evaluate(() => {
    const sky = document.querySelector<HTMLElement>(".sky")!;
    sky.scrollLeft = 5000;
    sky.scrollTo({ left: 5000, behavior: "instant" });
    window.scrollTo({ left: 5000, behavior: "instant" });
    document.querySelectorAll<HTMLImageElement>("img[data-back]")[99].scrollIntoView({ inline: "center", behavior: "instant" });
    return { sky: sky.scrollLeft, page: document.scrollingElement!.scrollLeft, wide: sky.scrollWidth - sky.clientWidth };
  });
  expect(panned).toEqual({ sky: 0, page: 0, wide: 0 });
});

test("clicking the current version's card recurses one level deeper", async ({ page }) => {
  await openHome(page);
  for (const level of [1, 2]) {
    await navButton(page, "changelog").click();
    await Promise.all([
      page.waitForURL(`/?recursion=${level}`),
      liveChangelogCard(page).click(),
    ]);
    await expect(portraits(page)).toHaveCount(level + 1);
    await expect(changelog(page)).toHaveCount(0);
  }
});

test("recursion stops at a hundred levels", async ({ page }) => {
  await openHome(page, "/?recursion=100", null);
  await navButton(page, "changelog").click();
  await Promise.all([
    page.waitForEvent("load"),
    liveChangelogCard(page).click(),
  ]);
  await expect(page).toHaveURL("/?recursion=100");
  await expect(portraits(page)).toHaveCount(101);
});

test("recursion survives a trip to another page and back", async ({ page }) => {
  await openHome(page, "/?recursion=3");
  await page.goto("/projects");
  await page.goto("/");
  await expect(portraits(page)).toHaveCount(4);
  await expect(page).toHaveURL("/?recursion=3");
});

async function settledStack(page: Page, path: string) {
  await openHome(page, path, null);
  await page.evaluate(() => document.querySelectorAll('img[alt="Addison"]').forEach((img) => img.getAnimations().forEach((a) => a.finish())));
  return page.evaluate(() => ({
    screen: innerHeight,
    copies: [...document.querySelectorAll('img[alt="Addison"]')].map((img) => {
      const r = img.getBoundingClientRect();
      return { x: r.x, top: r.top, bottom: r.bottom };
    }),
  }));
}

for (const [name, viewport, step] of [
  ["laptop", { width: 1280, height: 800 }, 40],
  ["phone", { width: 390, height: 844 }, 20],
] as const) {
  test.describe(`a deep stack on a ${name}`, () => {
    test.use({ viewport });

    test("climbs a full step per copy to the top of the screen, then starts again from the bottom with the top of the portrait", async ({ page }) => {
      const { screen, copies } = await settledStack(page, "/?recursion=60");
      expect(copies).toHaveLength(61);
      const wraps: number[] = [];
      for (let i = 1; i < copies.length; i++) {
        expect(copies[i].x - copies[i - 1].x).toBeCloseTo(step, 0);
        if (copies[i].top > copies[i - 1].top) wraps.push(i);
        else expect(copies[i - 1].bottom - copies[i].bottom).toBeCloseTo(step, 0);
      }
      expect(wraps.length).toBeGreaterThan(0);
      for (const i of wraps) {
        expect(copies[i - 1].bottom).toBeLessThanOrEqual(step + 1);
        expect(screen - copies[i].top + copies[i - 1].bottom).toBeCloseTo(step, 0);
      }
    });
  });
}

test("a deep stack settles once every copy has slid in", async ({ page }) => {
  await openHome(page, "/?recursion=100", null);
  await expect(page.locator('img[alt="Addison"][data-settled]')).toHaveCount(101, { timeout: 15_000 });
});

test("a portrait swap waits for the back copy to leave", async ({ page }) => {
  await openHome(page, "/?recursion=10");
  await expect(page.locator('img[alt="Addison"][data-settled]')).toHaveCount(11);
  await page.evaluate(() => {
    const last = [...document.querySelectorAll('img[alt="Addison"]')].at(-1)!;
    new MutationObserver(() => (window.__leftAt ??= getComputedStyle(last).opacity)).observe(last, { attributeFilter: ["src"] });
  });
  await page.getByTestId("name").click();
  await expect.poll(() => page.evaluate(() => window.__leftAt)).toBe("0");
});

test("the back copies hold behind the front portrait until it lands", async ({ page }) => {
  await openHome(page, "/?recursion=10");
  await expect(page.locator('img[alt="Addison"][data-settled]')).toHaveCount(11);
  await page.getByTestId("name").click();
  const held = await page.waitForFunction(() => {
    const [front, back] = [...document.querySelectorAll<HTMLImageElement>('img[alt="Addison"]')];
    const rising = front.getAnimations().find((a) => a instanceof CSSAnimation && a.animationName.startsWith("slideUp"));
    const waiting = back.getAnimations().find((a) => a instanceof CSSAnimation && a.animationName.startsWith("slideUp"));
    return rising?.playState === "running" && waiting ? waiting.playState : null;
  });
  expect(await held.jsonValue()).toBe("paused");
  await expect(page.locator('img[alt="Addison"][data-settled]')).toHaveCount(11);
});
