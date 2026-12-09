import { test, expect } from "../support/fixtures";
import { DEFAULT_NAME, nameEl } from "../support/site";
import type { Page } from "@playwright/test";

const world = (page: Page) => page.getByTestId("moon-world");
const stat = (page: Page, key: string) => world(page).getAttribute(`data-${key}`);
const num = async (page: Page, key: string) => Number(await stat(page, key));

async function openMoon(page: Page, path = "/moon") {
  await page.goto(path);
  await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
}

async function play(page: Page) {
  await openMoon(page);
  await page.keyboard.press("KeyA");
  await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
  await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 20_000 });
}

function distinctColors(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) =>
        requestAnimationFrame(() => {
          const source = document.querySelector<HTMLCanvasElement>("[data-testid=moon-canvas]")!;
          const probe = document.createElement("canvas");
          probe.width = 64;
          probe.height = 40;
          const ctx = probe.getContext("2d")!;
          ctx.drawImage(source, 0, 0, 64, 40);
          const data = ctx.getImageData(0, 0, 64, 40).data;
          const seen = new Set<number>();
          for (let i = 0; i < data.length; i += 4) seen.add(((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4));
          resolve(seen.size);
        }),
      ),
  );
}

test.describe("the moon", () => {
  test.slow();

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    test(`loads and draws the moon at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openMoon(page);
      await expect(page.getByTestId("moon-home")).toBeVisible();
      await expect.poll(() => distinctColors(page), { timeout: 15_000 }).toBeGreaterThan(12);
      await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
      await expect.poll(() => distinctColors(page)).toBeGreaterThan(12);
    });
  }

  test("walking moves you across the surface and leaves footprints", async ({ page }) => {
    await play(page);
    await page.keyboard.down("KeyW");
    await expect.poll(() => num(page, "walked"), { timeout: 15_000 }).toBeGreaterThan(2);
    await page.keyboard.up("KeyW");
    expect(await num(page, "prints")).toBeGreaterThan(0);
    await expect(world(page)).toHaveAttribute("data-grounded", "true");
  });

  test("space jumps in low gravity and lands again", async ({ page }) => {
    await play(page);
    await page.keyboard.down("Space");
    await expect(world(page)).toHaveAttribute("data-grounded", "false");
    expect(await num(page, "jumps")).toBe(1);
    await page.keyboard.up("Space");
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 15_000 });
  });

  test("E plants the flag, and it is still there after a reload", async ({ page }) => {
    await play(page);
    await expect(world(page)).toHaveAttribute("data-flag", "held");
    await page.keyboard.press("KeyE");
    await expect(world(page)).toHaveAttribute("data-flag", "planted");
    await page.reload();
    await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(world(page)).toHaveAttribute("data-flag", "planted");
  });

  test("the trapdoor wheel turns, the hatch swings open, and dropping in heads for the vault", async ({ page }) => {
    await openMoon(page, "/moon?from=vault");
    await expect(world(page)).toHaveAttribute("data-mode", "arrive");
    await expect(world(page)).toHaveAttribute("data-hatch", "closed", { timeout: 20_000 });
    await expect(page.getByTestId("moon-prompt")).toHaveText(/Turn the wheel/);
    await page.keyboard.press("KeyE");
    await expect(world(page)).toHaveAttribute("data-hatch", "spinning");
    await expect(world(page)).toHaveAttribute("data-hatch", "open", { timeout: 20_000 });
    await expect(page.getByTestId("moon-prompt")).toHaveText(/Climb in/);
    await page.keyboard.down("KeyW");
    await expect(page).toHaveURL(/\/vault$/, { timeout: 20_000 });
    await page.keyboard.up("KeyW");
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test("the thumb stick walks and the jump button jumps", async ({ page }) => {
      await openMoon(page);
      await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
      await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 20_000 });
      await page.getByTestId("moon-jump").tap();
      await expect.poll(() => num(page, "jumps")).toBe(1);
      await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 15_000 });
      await page.evaluate(() => {
        const root = document.querySelector("[data-testid=moon-world]")!;
        const at = (type: string, x: number, y: number) =>
          new PointerEvent(type, { pointerId: 7, pointerType: "touch", clientX: x, clientY: y, bubbles: true });
        root.dispatchEvent(at("pointerdown", 80, 700));
        window.dispatchEvent(at("pointermove", 80, 620));
      });
      await expect.poll(() => num(page, "walked"), { timeout: 15_000 }).toBeGreaterThan(1);
      await page.evaluate(() => window.dispatchEvent(new PointerEvent("pointerup", { pointerId: 7, pointerType: "touch", bubbles: true })));
    });
  });

  test("reduced motion skips the descent and starts on the ground", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openMoon(page);
    await expect(world(page)).toHaveAttribute("data-mode", "play");
    await expect(world(page)).toHaveAttribute("data-grounded", "true");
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
    await page.getByTestId("moon-home").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
    await expect(world(page)).toHaveCount(0);
    const frame = await root!.evaluate((el: HTMLElement) => el.dataset.frame);
    await page.waitForTimeout(600);
    expect(await root!.evaluate((el: HTMLElement) => el.dataset.frame)).toBe(frame);
    expect(await root!.evaluate((el: HTMLElement) => el.querySelector("canvas")!.getContext("webgl2")!.isContextLost())).toBe(true);
  });
});
