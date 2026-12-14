import type { Page } from "@playwright/test";
import { screenSize } from "../../src/worlds/arcade/room/screen";
import { expect, test } from "../support/fixtures";

const jugs = (page: Page) => page.getByTestId("jugs");
const canvas = (page: Page) => page.getByTestId("jugs-canvas");

async function open(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __frames: number };
    w.__frames = 0;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      if (new Error().stack?.includes("/games/jugs/")) w.__frames++;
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
    return { colors: colors.size, blue: blue / (data.length / (4 * 7)) };
  });
  expect(paint.colors).toBeGreaterThan(40);
  expect(paint.blue).toBeGreaterThan(0.001);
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

test("every turn input turns by the same step, and Space still drops after clicking a button", async ({ page }) => {
  await open(page);
  await ready(page);
  const box = (await canvas(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.45);
  const turns = () => jugs(page).getAttribute("data-turns");
  await page.keyboard.press("e");
  await expect(jugs(page)).toHaveAttribute("data-turns", "1");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.45, { button: "right" });
  await expect(jugs(page)).toHaveAttribute("data-turns", "2");
  await page.mouse.wheel(0, 100);
  await expect(jugs(page)).toHaveAttribute("data-turns", "3");
  await page.getByTestId("jugs-rotate").click();
  await expect(jugs(page)).toHaveAttribute("data-turns", "4");
  await page.keyboard.press("q");
  expect(await turns()).toBe("3");
  await ready(page);
  await page.keyboard.press("Space");
  await expect(jugs(page)).toHaveAttribute("data-placed", "1");
  expect(await turns()).toBe("3");
});

test("a quick flick and a click drop the jug where the pointer is", async ({ page }) => {
  await open(page);
  await ready(page);
  const box = (await canvas(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2 - 200, box.y + box.height * 0.45);
  await page.waitForTimeout(120);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.45);
  await expect(jugs(page)).toHaveAttribute("data-placed", "1");
  expect(Math.abs(Number(await jugs(page).getAttribute("data-dropped")))).toBeLessThanOrEqual(1);
  await expect(jugs(page)).toHaveAttribute("data-standing", "1", { timeout: 10_000 });
});

const overlaps = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

test("the HUD leaves the pocket corner clear and grows with a big screen", async ({ page }) => {
  await open(page);
  await ready(page);
  const ids = ["jugs-pieces", "jugs-stats", "jugs-restart", "jugs-rotate", "jugs-exhibit"];
  const heights: number[] = [];
  for (const size of [
    { width: 390, height: 844 },
    { width: 700, height: 900 },
    { width: 1440, height: 900 },
    { width: 2560, height: 1440 },
    { width: 5120, height: 2880 },
  ]) {
    await page.setViewportSize(size);
    const screen = screenSize(size);
    await expect(jugs(page)).toHaveAttribute("data-size", `${screen.width}x${screen.height}`);
    const pouch = await page.getByTestId("pocket-pouch").evaluate((e) => e.getBoundingClientRect().toJSON() as DOMRect);
    for (const id of ids) {
      const rect = await page.getByTestId(id).evaluate((e) => e.getBoundingClientRect().toJSON() as DOMRect);
      expect(overlaps(rect, pouch), `${id} at ${size.width}x${size.height}`).toBe(false);
    }
    heights.push((await page.getByTestId("jugs-exhibit").boundingBox())!.height);
  }
  await expect.poll(async () => (await page.getByTestId("jugs-exhibit").boundingBox())!.height).toBeGreaterThan(heights[2] * 1.5);
});

test("arrow keys aim the jug", async ({ page }) => {
  await open(page);
  await ready(page);
  await page.keyboard.down("ArrowLeft");
  await expect.poll(async () => Number(await jugs(page).getAttribute("data-aim"))).toBeLessThan(-40);
  await page.keyboard.up("ArrowLeft");
});

test("a piece can be started over", async ({ page }) => {
  await open(page);
  const restart = page.getByTestId("jugs-restart");
  await expect(restart).toBeDisabled();
  await dropAt(page, 0);
  await expect(jugs(page)).toHaveAttribute("data-placed", "1");
  await restart.click();
  await expect(jugs(page)).toHaveAttribute("data-placed", "0");
  await expect(jugs(page)).toHaveAttribute("data-phase", "aim");
  await expect(page.getByText("Piece No. 1", { exact: true })).toBeVisible();
});

async function judge(page: Page, tap: boolean) {
  const press = (id: string) => (tap ? page.getByTestId(id).tap() : page.getByTestId(id).click());
  for (const dx of [0, 0, 0]) {
    await press("jugs-rotate");
    await press("jugs-rotate");
    await ready(page);
    const box = (await canvas(page).boundingBox())!;
    const at = { x: box.x + box.width / 2 + dx, y: box.y + box.height * 0.45 };
    await (tap ? page.touchscreen.tap(at.x, at.y) : page.mouse.click(at.x, at.y));
    await expect(jugs(page)).toHaveAttribute("data-standing", /[1-9]/, { timeout: 10_000 });
  }
  await expect(jugs(page)).toHaveAttribute("data-placed", "3");
  await press("jugs-exhibit");
  for (const phase of ["settle", "gust", "judge", "result"]) {
    await expect(jugs(page)).toHaveAttribute("data-phase", phase, { timeout: 20_000 });
  }
  return Number(await jugs(page).getAttribute("data-score"));
}

test("a scripted piece survives judging, sets the best score and hangs on the wall", async ({ page }) => {
  test.setTimeout(90_000);
  await open(page);
  await expect(page.getByTestId("arcade-best")).toHaveText("0");
  await expect(page.getByTestId("jugs-artwork")).toBeHidden();
  const score = await judge(page, false);
  expect(score).toBeGreaterThan(0);
  await expect(page.getByTestId("arcade-best")).toHaveText(String(score));
  const placard = page.getByTestId("jugs-placard");
  await expect(placard).toBeVisible();
  const title = await placard.getByRole("heading").textContent();
  expect(title).toBeTruthy();
  await expect(page.getByTestId("jugs-total")).toHaveText(score.toLocaleString("en-US"));
  await page.getByTestId("jugs-again").click();
  await expect(jugs(page)).toHaveAttribute("data-phase", "aim");
  await expect(jugs(page)).toHaveAttribute("data-placed", "0");
  const artwork = page.getByTestId("jugs-artwork");
  await expect(artwork).toHaveAttribute("aria-label", new RegExp(title!.replace(/[()]/g, "\\$&")));
  await artwork.click();
  await expect(placard.getByRole("heading")).toHaveText(title!);
  await expect(page.getByTestId("jugs-total")).toHaveText(score.toLocaleString("en-US"));
  await expect(page.getByTestId("jugs-close")).toBeInViewport();
  await page.getByTestId("jugs-close").click();
  await expect(placard).toHaveAttribute("inert", "");
  await page.reload();
  await expect(page.getByTestId("jugs-artwork")).toHaveAttribute("aria-label", /Your best piece/, { timeout: 30_000 });
  await page.getByTestId("arcade-exit").click();
  await expect(page.getByTestId("arcade-showcase").filter({ hasText: /^Jugs:/ })).toContainText(title!);
  const image = await page.evaluate(() => JSON.parse(localStorage.getItem("arcade:jugs:masterpiece")!).image as string);
  expect(image).toMatch(/^data:image\/jpeg;base64,/);
  expect(image.length).toBeLessThan(60_000);
});

test("a piece in progress survives a reload", async ({ page }) => {
  await open(page);
  await dropAt(page, 0);
  await expect(jugs(page)).toHaveAttribute("data-standing", "1", { timeout: 10_000 });
  await page.reload();
  await expect(jugs(page)).toHaveAttribute("data-placed", "1", { timeout: 30_000 });
  await expect(jugs(page)).toHaveAttribute("data-standing", "1", { timeout: 10_000 });
  await ready(page);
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
    const speaker = await page.getByTestId("sound-toggle").evaluate((e) => e.getBoundingClientRect().toJSON() as DOMRect);
    for (const id of ["jugs-restart", "jugs-rotate", "jugs-exhibit"])
      expect(overlaps(await page.getByTestId(id).evaluate((e) => e.getBoundingClientRect().toJSON() as DOMRect), speaker), id).toBe(false);
    await page.setViewportSize({ width: 844, height: 390 });
    await ready(page);
    await expect(rotate).toBeInViewport();
  });

  test("the result keeps both actions on screen at every size", async ({ page }) => {
    test.setTimeout(90_000);
    await open(page);
    await judge(page, true);
    for (const size of [
      { width: 390, height: 844 },
      { width: 320, height: 568 },
      { width: 844, height: 390 },
    ]) {
      await page.setViewportSize(size);
      await expect(page.getByTestId("jugs-total")).toBeInViewport({ ratio: 1 });
      await expect(page.getByTestId("jugs-again")).toBeInViewport({ ratio: 1 });
      await expect(page.getByTestId("jugs-leave")).toBeInViewport({ ratio: 1 });
      const lines = await page.getByTestId("jugs-lines").evaluate((list) => {
        const view = list.parentElement!.getBoundingClientRect();
        const pill = document.querySelector('[data-testid="jugs-more"]')!.getBoundingClientRect();
        const rows = [...list.children].map((li) => li.getBoundingClientRect());
        return {
          covered: rows.filter((r) => pill.height > 0 && Math.max(r.top, view.top) < pill.bottom && pill.top < Math.min(r.bottom, view.bottom)).length,
          cut: rows.filter((r) => r.top < view.top || r.bottom > view.bottom + 1).length,
          more: pill.height > 0,
        };
      });
      expect(lines.covered, `${size.width}x${size.height}`).toBe(0);
      expect(lines.cut === 0 || lines.more, `${size.width}x${size.height}`).toBe(true);
      const pouch = await page.getByTestId("pocket-pouch").evaluate((e) => e.getBoundingClientRect().toJSON() as DOMRect);
      const card = await page.getByTestId("jugs-placard").evaluate((e) => e.getBoundingClientRect().toJSON() as DOMRect);
      expect(overlaps(card, pouch), `placard at ${size.width}x${size.height}`).toBe(false);
    }
  });
});
