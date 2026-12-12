import { test, expect } from "../support/fixtures";
import { DEFAULT_NAME, nameEl } from "../support/site";
import type { Page } from "@playwright/test";

interface GalaxyProbe {
  pad(id: string): boolean;
  stand(spot: string): void;
  act(steps: { keys?: string[]; ms?: number; turn?: number; pitch?: number }[]): { planet: string; grounded: boolean };
}

declare global {
  interface Window {
    __galaxy?: GalaxyProbe;
  }
}

const world = (page: Page) => page.getByTestId("galaxy-world");
const stat = (page: Page, key: string) => world(page).getAttribute(`data-${key}`);
const num = async (page: Page, key: string) => Number(await stat(page, key));

async function open(page: Page, path = "/galaxy") {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.removeItem("galaxy:v1");
    sessionStorage.removeItem("galaxy:here");
  });
  await page.goto(path);
  await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  await page.waitForFunction(() => !!window.__galaxy);
}

async function play(page: Page, path?: string) {
  await open(page, path);
  await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
  await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 20_000 });
}

async function jump(page: Page) {
  const before = await num(page, "jumps");
  await page.keyboard.down("Space");
  await expect.poll(() => num(page, "jumps"), { timeout: 2_000 }).toBeGreaterThan(before);
  await page.keyboard.up("Space");
}

function distinctColors(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) =>
        requestAnimationFrame(() => {
          const source = document.querySelector<HTMLCanvasElement>("[data-testid=galaxy-canvas]")!;
          const sample = document.createElement("canvas");
          sample.width = 64;
          sample.height = 40;
          const ctx = sample.getContext("2d")!;
          ctx.drawImage(source, 0, 0, 64, 40);
          const data = ctx.getImageData(0, 0, 64, 40).data;
          const seen = new Set<number>();
          for (let i = 0; i < data.length; i += 4) seen.add(((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4));
          resolve(seen.size);
        }),
      ),
  );
}

const touch = (page: Page, type: "pointerdown" | "pointermove" | "pointerup", x: number, y: number, target = "[data-testid=galaxy-world]") =>
  page.evaluate(
    ([type, x, y, target]) => {
      const event = new PointerEvent(type as string, { pointerId: 7, pointerType: "touch", clientX: x as number, clientY: y as number, bubbles: true });
      (type === "pointermove" ? window : document.querySelector(target as string)!).dispatchEvent(event);
    },
    [type, x, y, target],
  );

test.describe("the shoal", () => {
  test.slow();

  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    test(`draws Wick at ${viewport.width}px with only Home, the tally and sound on screen`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await play(page);
      await expect(page).toHaveTitle(/shoal/i);
      await expect(page.getByTestId("galaxy-home")).toBeVisible();
      await expect(page.getByTestId("galaxy-tally")).toBeVisible();
      await expect(page.getByTestId("galaxy-mute")).toBeVisible();
      await expect.poll(() => distinctColors(page), { timeout: 15_000 }).toBeGreaterThan(12);
      await expect(world(page)).toHaveAttribute("data-planet", "wick");
    });
  }

  test("arriving from the moon flies you in and lands you on Wick", async ({ page }) => {
    await open(page, "/galaxy?from=moon");
    await expect(page).toHaveURL(/\/galaxy$/);
    await expect(world(page)).toHaveAttribute("data-mode", "arrive");
    await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
    await expect(world(page)).toHaveAttribute("data-planet", "wick");
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
  });

  test("walking moves you round the planet and Space jumps and lands", async ({ page }) => {
    await play(page);
    const before = (await stat(page, "pos"))!;
    await page.keyboard.down("KeyW");
    await expect.poll(() => stat(page, "pos"), { timeout: 10_000 }).not.toBe(before);
    await page.keyboard.up("KeyW");
    await jump(page);
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
  });

  test("a jump on a bloom flies you across to Sprig, and Sprig's bloom flies you home", async ({ page }) => {
    await play(page);
    await page.evaluate(() => window.__galaxy!.pad("wick-sprig"));
    await page.waitForTimeout(400);
    await jump(page);
    await expect(world(page)).toHaveAttribute("data-flying", "wick-sprig");
    await expect(world(page)).toHaveAttribute("data-planet", "sprig", { timeout: 10_000 });
    await expect(world(page)).toHaveAttribute("data-flying", "", { timeout: 10_000 });
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 5_000 });
    await page.evaluate(() => window.__galaxy!.pad("sprig-home"));
    await page.waitForTimeout(400);
    await jump(page);
    await expect(world(page)).toHaveAttribute("data-planet", "wick", { timeout: 10_000 });
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
  });

  test("a ground pound breaks Sprig's crate and the lamp inside lights", async ({ page }) => {
    await play(page);
    await page.evaluate(() => window.__galaxy!.stand("sprig:crate"));
    await expect(world(page)).toHaveAttribute("data-lit", "0");
    await page.evaluate(() => window.__galaxy!.act([{ keys: ["Space"], ms: 300 }, { keys: ["KeyC"], ms: 700 }, { ms: 400 }, { keys: ["KeyW"], ms: 500 }, { ms: 300 }]));
    await expect(world(page)).toHaveAttribute("data-lit", "1", { timeout: 5_000 });
    await expect(page.getByTestId("galaxy-named")).toBeVisible();
  });

  test("the moon bloom flies you back down to the moon's launch pad", async ({ page }) => {
    await play(page);
    await page.evaluate(() => window.__galaxy!.pad("wick-moon"));
    await page.waitForTimeout(400);
    await jump(page);
    await expect(page).toHaveURL(/\/moon$/, { timeout: 20_000 });
    await expect(page.getByTestId("moon-world")).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
    await expect(page.getByTestId("moon-world")).toHaveAttribute("data-place", "pad");
  });

  test("reduced motion lands a bloom jump straight on the next planet", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await play(page);
    await page.evaluate(() => window.__galaxy!.pad("wick-sprig"));
    await page.waitForTimeout(300);
    await jump(page);
    await expect(world(page)).toHaveAttribute("data-planet", "sprig", { timeout: 2_000 });
    await expect(world(page)).toHaveAttribute("data-flying", "");
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test("the left thumb walks and the Jump button jumps", async ({ page }) => {
      await play(page);
      await expect(page.getByTestId("touch-crouch")).toBeVisible();
      await touch(page, "pointerdown", 0, 0, "[data-testid=touch-jump]");
      await expect.poll(() => num(page, "jumps")).toBe(1);
      await touch(page, "pointerup", 0, 0, "[data-testid=touch-jump]");
      await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
      const before = (await stat(page, "pos"))!;
      await touch(page, "pointerdown", 80, 700);
      await touch(page, "pointermove", 80, 620);
      await expect.poll(() => stat(page, "pos"), { timeout: 10_000 }).not.toBe(before);
      await touch(page, "pointerup", 80, 620, "body");
    });
  });

  test("pauses while the tab is hidden", async ({ page }) => {
    await play(page);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const before = await stat(page, "frame");
    await page.waitForTimeout(600);
    expect(await stat(page, "frame")).toBe(before);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect.poll(() => stat(page, "frame")).not.toBe(before);
  });

  test("Home returns to the site and leaves nothing running", async ({ page }) => {
    await play(page);
    const root = await world(page).elementHandle();
    await page.evaluate(() => document.exitPointerLock());
    await page.getByTestId("galaxy-home").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
    await expect(world(page)).toHaveCount(0);
    const frame = await root!.evaluate((el: HTMLElement) => el.dataset.frame);
    await page.waitForTimeout(600);
    expect(await root!.evaluate((el: HTMLElement) => el.dataset.frame)).toBe(frame);
    expect(await root!.evaluate((el: HTMLElement) => el.querySelector("canvas")!.getContext("webgl2")!.isContextLost())).toBe(true);
  });
});
