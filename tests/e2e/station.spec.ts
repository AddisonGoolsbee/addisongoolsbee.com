import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";

const station = (page: Page) => page.getByTestId("station");

declare global {
  interface Window {
    __stationGl: WebGL2RenderingContext[];
  }
}

async function open(page: Page, seed: { progress?: object; pocket?: object } = {}) {
  await page.addInitScript(() => {
    window.__stationGl = [];
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      const ctx = (getContext as (...a: unknown[]) => RenderingContext | null).call(this, type, ...rest);
      if (type === "webgl2" && this.dataset.testid === "station-canvas" && ctx) window.__stationGl.push(ctx as WebGL2RenderingContext);
      return ctx;
    } as typeof getContext;
  });
  await page.goto("/");
  await page.evaluate((s) => {
    localStorage.clear();
    if (s.progress) localStorage.setItem("station:v1", JSON.stringify(s.progress));
    if (s.pocket) localStorage.setItem("pocket", JSON.stringify(s.pocket));
  }, seed);
  await page.goto("/station");
  await expect(station(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  await page.evaluate(() => window.__station!.skipIntro());
  await expect(station(page)).toHaveAttribute("data-mode", "play");
}

const call = <T>(page: Page, fn: string, ...args: unknown[]) => page.evaluate(([f, a]) => (window.__station as unknown as Record<string, (...x: unknown[]) => T>)[f as string](...(a as unknown[])), [fn, args] as const);

async function frames(page: Page, n: number) {
  const start = Number(await station(page).getAttribute("data-frame"));
  await expect.poll(async () => Number(await station(page).getAttribute("data-frame"))).toBeGreaterThanOrEqual(start + n);
}

async function aim(page: Page, pos: number[], yaw: number, pitch: number, id: string) {
  await call(page, "place", pos, yaw, pitch);
  await frames(page, 2);
  const p = await call<{ x: number; y: number }>(page, "screenOf", id);
  await page.mouse.move(p.x, p.y);
  await call(page, "place", pos, yaw, pitch);
  await expect(station(page)).toHaveAttribute("data-hover", id);
}

test.describe("station", () => {
  test("paints, walks, and turns with the mouse without a click", async ({ page }) => {
    await open(page);
    const shot = await page.getByTestId("station-canvas").screenshot();
    expect(shot.byteLength).toBeGreaterThan(20_000);
    const before = await call<{ yaw: number }>(page, "view");
    await page.mouse.move(640, 450);
    await page.mouse.move(560, 450);
    await expect.poll(async () => (await call<{ yaw: number }>(page, "view")).yaw - before.yaw).toBeGreaterThan(0.05);
    await page.keyboard.down("KeyW");
    await expect.poll(async () => Number(await station(page).getAttribute("data-walked")), { timeout: 10_000 }).toBeGreaterThan(0.5);
    await page.keyboard.up("KeyW");
  });

  test("cycles the airlock by hand and opens the inner door", async ({ page }) => {
    await open(page);
    await aim(page, [0, 0, 2.5], 1.35, -0.05, "airlock-wheel");
    for (let i = 0; i < 10; i++) {
      await page.mouse.down();
      await page.mouse.up();
    }
    await expect(station(page)).toHaveAttribute("data-airlock", "equal", { timeout: 20_000 });
    await aim(page, [0.6, 0, 1.4], -0.5, -0.15, "airlock-lever");
    await page.mouse.down();
    await page.mouse.up();
    await expect(station(page)).toHaveAttribute("data-airlock", "open", { timeout: 10_000 });
  });

  test("picks up a box and throws it", async ({ page }) => {
    await open(page, { progress: { airlock: true, pried: false, bay: false, on: ["lights"] } });
    const id = await page.evaluate(() => {
      const list = (window.__station as unknown as { ids(): string[] }).ids();
      return list.find((x) => x.startsWith("prop-"))!;
    });
    await aim(page, [0.8, 0, 4.9], 0, -0.75, id);
    await page.mouse.down();
    await page.mouse.up();
    await expect(station(page)).toHaveAttribute("data-held", /helmet/i);
    await page.mouse.down();
    await page.mouse.up();
    await expect(station(page)).toHaveAttribute("data-held", "");
  });

  test("turns a held holey token into ice at the vending machine", async ({ page }) => {
    await open(page, { pocket: { v: 1, items: ["token"], found: ["token"], held: "token" }, progress: { airlock: true, pried: false, bay: false, on: [] } });
    await call(page, "place", [-0.3, 0, -10.6], -Math.PI / 2, -0.05);
    await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /\bice\b/, { timeout: 5_000 });
    expect(await page.getByTestId("pocket").getAttribute("data-items")).not.toMatch(/\btoken\b/);
  });

  test("leaves for home and stops everything", async ({ page }) => {
    await open(page);
    await page.getByTestId("station-home").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(station(page)).toHaveCount(0);
    expect(await page.evaluate(() => window.__stationGl.every((gl) => gl.isContextLost()))).toBe(true);
  });
});

test.describe("station on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("taps the valve wheel to turn it", async ({ page }) => {
    await open(page);
    await call(page, "place", [0, 0, 2.5], 1.35, -0.05);
    await frames(page, 2);
    const p = await call<{ x: number; y: number }>(page, "screenOf", "airlock-wheel");
    await page.touchscreen.tap(p.x, p.y);
    await expect.poll(async () => Number(await station(page).getAttribute("data-pressure")), { timeout: 8_000 }).toBeGreaterThan(0.01);
  });
});
