import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { plantFit, potRight } from "../../src/features/plant/spot";

type Sample = { plant?: [number, string]; pouch?: number; juke?: number };

const seed = (page: Page, claps: number, found: string[]) =>
  page.addInitScript(
    ([n, found]) => {
      localStorage.setItem("high-fives", String(n));
      localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
      localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found, held: null }));
    },
    [claps, found] as const,
  );

const record = (page: Page) =>
  page.addInitScript(() => {
    const out: Sample[] = [];
    (window as unknown as { __samples: Sample[] }).__samples = out;
    const tick = () => {
      const root = document.querySelector("[data-testid=pocket]")?.shadowRoot;
      const plant = document.querySelector<HTMLElement>("[data-testid=plant]");
      const top = (sel: string) => root?.querySelector(sel)?.getBoundingClientRect().top;
      if (plant || root) out.push({ plant: plant ? [Number(plant.dataset.height), plant.dataset.entering ?? ""] : undefined, pouch: top(".pk-pouch"), juke: top(".jb-button") });
      if (performance.now() < 30_000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

const samples = (page: Page) => page.evaluate(() => (window as unknown as { __samples: Sample[] }).__samples);
const settled = (page: Page, sel: string) =>
  page.evaluate((sel) => Promise.all(document.querySelector("[data-testid=pocket]")!.shadowRoot!.querySelector(sel)!.getAnimations().map((a) => a.finished)).then(() => true), sel);

test("the Clappy Plant pops its pot up and grows to its height on load", async ({ page }) => {
  await seed(page, 10_000, []);
  await record(page);
  await page.goto("/");
  const plant = page.getByTestId("plant");
  await expect(plant).toHaveAttribute("data-entering", "0");
  await expect(plant).toHaveAttribute("data-height", "900");
  const seen = (await samples(page)).flatMap((s) => (s.plant ? [s.plant] : []));
  expect(seen[0]).toEqual([0, "1"]);
  expect(seen.some(([h, e]) => e === "1" && h > 100 && h < 850)).toBe(true);
  const [px, py] = await page.evaluate(() => (window as any).__plant.point("pot"));
  const ground = await page.evaluate(() => Math.round(document.querySelector("[data-testid=backstage-corner]")!.getBoundingClientRect().top));
  expect(px).toBeCloseTo(1440 - potRight(plantFit(1440, 900)), 6);
  expect(Math.round(py)).toBeGreaterThan(ground - 32);
  expect(Math.round(py)).toBeLessThanOrEqual(ground - 32 + 13);
});

test("the pouch and jukebox slide up from the bottom like the nav slides down", async ({ page }) => {
  await seed(page, 100, ["high-five-25", "high-five-100"]);
  await record(page);
  await page.goto("/");
  const pouch = page.getByTestId("pocket-pouch");
  await expect(pouch).toBeVisible();
  await expect(page.getByTestId("jukebox")).toBeVisible();
  await expect(page.locator(".animate-navBar")).toBeVisible();
  const timing = await page.evaluate(() => {
    const root = document.querySelector("[data-testid=pocket]")!.shadowRoot!;
    const of = (el: Element) => {
      const s = getComputedStyle(el);
      return [s.animationDuration, s.animationTimingFunction, s.animationDelay, s.animationFillMode];
    };
    return { nav: of(document.querySelector(".animate-navBar")!), pouch: of(root.querySelector(".pk-pouch")!), juke: of(root.querySelector(".jb-button")!) };
  });
  expect(timing.pouch).toEqual(timing.nav);
  expect(timing.juke).toEqual(timing.nav);
  await settled(page, ".pk-pouch");
  await settled(page, ".jb-button");
  const rest = (await pouch.boundingBox())!;
  const seen = await samples(page);
  const first = seen.find((s) => s.pouch !== undefined)!;
  expect(first.pouch!).toBeGreaterThan(rest.y + 40);
  expect(first.juke!).toBeGreaterThan(rest.y + 40);
  expect(rest.y + rest.height).toBeCloseTo(900 - 10, 0);
});

test("the pouch slides up the same way when the first find lands mid-visit", { tag: "@realtime" }, async ({ page }) => {
  await page.goto("/pocket-test");
  await page.evaluate(() => localStorage.removeItem("pocket"));
  await page.goto("/pocket-test");
  await expect(page.getByTestId("pocket")).toHaveCount(0);
  await page.getByTestId("pt-find-token").click();
  const pouch = page.getByTestId("pocket-pouch");
  await expect(pouch).toBeVisible();
  const start = await pouch.evaluate((el) => el.getAnimations().map((a) => [(a as CSSAnimation).animationName, a.currentTime]));
  expect(start).toHaveLength(1);
  expect(start[0][0]).toBe("pk-rise");
  await settled(page, ".pk-pouch");
  const rest = (await pouch.boundingBox())!;
  expect(rest.y + rest.height).toBeCloseTo(900 - 10, 0);
});

test("reduced motion skips every entrance", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await seed(page, 10_000, ["high-five-25", "high-five-100"]);
  await record(page);
  await page.goto("/");
  await expect(page.getByTestId("pocket-pouch")).toBeVisible();
  await expect(page.getByTestId("plant")).toHaveAttribute("data-height", "900");
  await expect.poll(async () => (await samples(page)).find((s) => s.plant)?.plant).toEqual([900, "0"]);
  const anim = await page.evaluate(() => document.querySelector("[data-testid=pocket]")!.shadowRoot!.getAnimations().filter((a) => (a as CSSAnimation).animationName === "pk-rise").length);
  expect(anim).toBe(0);
});
