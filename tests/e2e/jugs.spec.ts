import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";

const jugs = (page: Page) => page.getByTestId("jugs");
const canvas = (page: Page) => page.getByTestId("jugs-canvas");

async function open(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __frames: number };
    w.__frames = 0;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      w.__frames++;
      return raf(cb);
    };
  });
  await page.goto("/arcade?game=jugs");
  await expect(page.getByTestId("arcade-stage")).toBeVisible();
  await expect(jugs(page)).toHaveAttribute("data-phase", "aim");
}

const ready = (page: Page) => expect(jugs(page)).toHaveAttribute("data-ready", "1", { timeout: 15_000 });
const frames = (page: Page) => page.evaluate(() => (window as unknown as { __frames: number }).__frames);

async function dropAt(page: Page, dx: number) {
  await ready(page);
  const box = (await canvas(page).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2 + dx, box.y + box.height * 0.45);
}

test("the gallery paints a plinth and a blue jug on its rope", async ({ page }) => {
  await open(page);
  await ready(page);
  const paint = await canvas(page).evaluate((c: HTMLCanvasElement) => {
    const { data } = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
    const colors = new Set<number>();
    let blue = 0;
    for (let i = 0; i < data.length; i += 4 * 7) {
      colors.add(((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4));
      if (data[i + 2] > data[i] + 60) blue++;
    }
    return { colors: colors.size, blue };
  });
  expect(paint.colors).toBeGreaterThan(40);
  expect(paint.blue).toBeGreaterThan(200);
});

test("a dropped jug lands on the plinth and counts toward the height", async ({ page }) => {
  await open(page);
  await dropAt(page, 0);
  await expect(jugs(page)).toHaveAttribute("data-placed", "1");
  await expect(jugs(page)).toHaveAttribute("data-standing", "1", { timeout: 10_000 });
  await expect(jugs(page)).toHaveAttribute("data-height", "49");
});

test("keyboard drops and exhibits", async ({ page }) => {
  await open(page);
  await ready(page);
  await page.keyboard.press("r");
  await page.keyboard.press("r");
  await page.keyboard.press("Space");
  await expect(jugs(page)).toHaveAttribute("data-placed", "1");
  await expect(jugs(page)).toHaveAttribute("data-standing", "1", { timeout: 10_000 });
  await page.keyboard.press("Enter");
  await expect(jugs(page)).toHaveAttribute("data-phase", "settle");
});

test("a scripted piece survives judging and sets the best score", async ({ page }) => {
  test.setTimeout(60_000);
  await open(page);
  await expect(page.getByTestId("arcade-best")).toHaveText("0");
  for (const dx of [0, 0, 0]) {
    await page.getByTestId("jugs-rotate").click();
    await page.getByTestId("jugs-rotate").click();
    await dropAt(page, dx);
    await expect(jugs(page)).toHaveAttribute("data-standing", /[1-9]/, { timeout: 10_000 });
  }
  await expect(jugs(page)).toHaveAttribute("data-placed", "3");
  await page.getByTestId("jugs-exhibit").click();
  for (const phase of ["settle", "gust", "judge", "result"]) {
    await expect(jugs(page)).toHaveAttribute("data-phase", phase, { timeout: 20_000 });
  }
  const score = Number(await jugs(page).getAttribute("data-score"));
  expect(score).toBeGreaterThan(0);
  await expect(page.getByTestId("arcade-best")).toHaveText(String(score));
  const placard = page.getByTestId("jugs-placard");
  await expect(placard).toBeVisible();
  await expect(placard.getByRole("heading")).not.toBeEmpty();
  await expect(page.getByTestId("jugs-total")).toHaveText(score.toLocaleString("en-US"));
  await page.getByTestId("jugs-again").click();
  await expect(jugs(page)).toHaveAttribute("data-phase", "aim");
  await expect(jugs(page)).toHaveAttribute("data-placed", "0");
});

test("pauses while the tab is hidden", async ({ page }) => {
  await open(page);
  await ready(page);
  const setHidden = (hidden: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await setHidden(true);
  const paused = await frames(page);
  await page.waitForTimeout(400);
  expect(await frames(page)).toBe(paused);
  await setHidden(false);
  await expect.poll(() => frames(page)).toBeGreaterThan(paused + 3);
});

test("leaving stops the game and returns home", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __jugsFrames: number };
    w.__jugsFrames = 0;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      if (new Error().stack?.includes("/src/worlds/arcade/games/jugs/")) w.__jugsFrames++;
      return raf(cb);
    };
  });
  const gameFrames = () => page.evaluate(() => (window as unknown as { __jugsFrames: number }).__jugsFrames);
  await open(page);
  await dropAt(page, 0);
  expect(await gameFrames()).toBeGreaterThan(0);
  await page.getByTestId("arcade-exit").click();
  await expect(jugs(page)).toHaveCount(0);
  const after = await gameFrames();
  await page.waitForTimeout(500);
  expect(await gameFrames()).toBe(after);
  await page.getByRole("link", { name: "Home" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("one thumb aims, drops and turns", async ({ page }) => {
    await open(page);
    await ready(page);
    const rotate = page.getByTestId("jugs-rotate");
    await expect(rotate).toBeInViewport();
    await expect(page.getByTestId("jugs-exhibit")).toBeInViewport();
    await rotate.tap();
    const box = (await canvas(page).boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 0.5);
    await expect(jugs(page)).toHaveAttribute("data-placed", "1");
    await page.setViewportSize({ width: 844, height: 390 });
    await ready(page);
    await expect(rotate).toBeInViewport();
  });
});
