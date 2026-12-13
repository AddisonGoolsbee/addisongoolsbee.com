import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { openHome, waitForEntrance } from "../support/site";

declare global {
  interface Window {
    __refused: string[];
  }
}

// Headless Chrome grants pointer lock to any call; desktop Chrome needs a live user activation unless the page already holds the lock.
const likeDesktopChrome = (page: Page) =>
  page.addInitScript(() => {
    window.__refused = [];
    const request = Element.prototype.requestPointerLock;
    Element.prototype.requestPointerLock = function (this: Element, ...args: Parameters<typeof request>) {
      if (!document.pointerLockElement && !navigator.userActivation.isActive) {
        window.__refused.push((this as HTMLElement).dataset.testid ?? this.tagName);
        document.dispatchEvent(new Event("pointerlockerror"));
        return Promise.reject(new DOMException("The user has to interact with the page.", "NotAllowedError"));
      }
      return request.apply(this, args);
    };
  });

const lockedTo = (page: Page) => page.evaluate(() => (document.pointerLockElement as HTMLElement | null)?.dataset.testid ?? null);
const yaw = (page: Page) => page.evaluate(() => window.__look?.yaw ?? null);

async function frames(page: Page, n: number) {
  const at = () => page.getByTestId("moon-world").getAttribute("data-frame").then(Number);
  const start = await at();
  await expect.poll(at, { timeout: 60_000 }).toBeGreaterThanOrEqual(start + n);
}

test.describe("arriving in a space", () => {
  test.slow();

  test.beforeEach(async ({ page }) => {
    await likeDesktopChrome(page);
  });

  test("a cold load by URL starts with the mouse free and the view still until a click captures it", async ({ page }) => {
    await page.goto("/moon");
    await expect(page.getByTestId("moon-world")).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
    expect(await lockedTo(page)).toBeNull();
    const before = await yaw(page);
    await page.mouse.move(600, 400);
    await page.mouse.move(700, 360);
    await frames(page, 4);
    expect(await yaw(page)).toBe(before);
    await expect(page.getByTestId("crosshair")).toHaveCSS("opacity", "0");
    await page.mouse.click(700, 360);
    await expect.poll(() => lockedTo(page)).toBe("moon-canvas");
    await expect(page.getByTestId("crosshair")).toHaveCSS("opacity", "1");
  });

  test("clicking the home moon arrives on the moon already captured, crosshair up, with no click there", async ({ page }) => {
    await openHome(page);
    await waitForEntrance(page);
    await expect(page.getByTestId("moon")).toHaveAttribute("data-state", "home");
    const box = (await page.getByTestId("moon").boundingBox())!;
    for (let i = 0; i < 4; i++) {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(250);
    }
    await expect(page).toHaveURL("/moon", { timeout: 15_000 });
    await expect(page.getByTestId("moon-world")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
    await expect.poll(() => lockedTo(page), { timeout: 15_000 }).toBe("moon-canvas");
    await expect(page.getByTestId("moon-world")).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
    await expect(page.getByTestId("crosshair")).toHaveCSS("opacity", "1");
    expect(await page.evaluate(() => window.__refused)).toEqual([]);
  });

  test("climbing down the moon hatch into the vault keeps the mouse captured the whole way", async ({ page }) => {
    await page.goto("/moon");
    await expect(page.getByTestId("moon-world")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
    await page.evaluate(() => (window as unknown as { __moon: { shaft(h: object): void } }).__moon.shaft({ edge: "shaft", phase: "climb", offset: [0.3, -1.2, 0], yaw: -Math.PI / 2, pitch: -0.9, velocity: [0, 0, 0] }));
    await page.waitForFunction(() => window.__realm!.stats().ready.includes("vault"), null, { timeout: 30_000 });
    await page.keyboard.down("KeyW");
    await expect.poll(() => lockedTo(page)).toBe("moon-canvas");
    await expect(page).toHaveURL(/\/vault$/, { timeout: 30_000 });
    await page.keyboard.up("KeyW");
    await expect.poll(() => lockedTo(page), { timeout: 15_000 }).toBe("vault-canvas");
    await expect.poll(() => page.evaluate(() => window.__look?.locked)).toBe(true);
    expect(await page.evaluate(() => window.__refused)).toEqual([]);
  });

  test("Home from a captured space lets the mouse go", async ({ page }) => {
    await page.goto("/moon");
    await expect(page.getByTestId("moon-world")).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
    await page.keyboard.press("KeyA");
    await expect.poll(() => lockedTo(page)).toBe("moon-canvas");
    await page.evaluate(() => document.querySelector<HTMLAnchorElement>("[data-testid=moon-home]")!.click());
    await expect(page).toHaveURL("/", { timeout: 15_000 });
    expect(await lockedTo(page)).toBeNull();
  });
});
