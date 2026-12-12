import type { Frame, Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";

export async function gameFrame(page: Page, id: string): Promise<Frame> {
  const find = () => page.frames().find((f) => f.url().includes(`/arcade-games/${id}/index.html`));
  await expect.poll(() => !!find()).toBe(true);
  const frame = find()!;
  await frame.waitForLoadState("load");
  return frame;
}

export async function distinctColors(page: Page) {
  const shot = await page.getByTestId("arcade-stage").screenshot();
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, img.width, img.height).data;
    const colors = new Set<number>();
    for (let i = 0; i < px.length; i += 4 * 37) colors.add(((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4));
    return colors.size;
  }, shot.toString("base64"));
}

export function inked(frame: Frame, selector = "canvas") {
  return frame.evaluate((sel) => {
    const c = document.querySelector<HTMLCanvasElement>(sel)!;
    const px = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let ink = 0;
    for (let i = 4; i < px.length; i += 4) if (px[i] !== px[0] || px[i + 1] !== px[1] || px[i + 2] !== px[2]) ink++;
    return ink;
  }, selector);
}

export function stepsAway(id: string, ready: (frame: Frame) => Promise<unknown>) {
  test(`${id} steps away from its cabinet on Escape and leaves nothing running`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto(`/arcade?game=${id}`);
    const arcade = page.getByTestId("arcade");
    await expect(arcade).toHaveAttribute("data-mode", "game", { timeout: 20_000 });
    await expect(arcade).toHaveAttribute("data-game", id);
    const frame = await gameFrame(page, id);
    await ready(frame);
    await page.evaluate(() => {
      (window as unknown as { __game: Window }).__game = document.querySelector<HTMLIFrameElement>("[data-testid=arcade-frame]")!.contentWindow!;
    });
    await page.getByTestId("arcade-frame").focus();
    await page.keyboard.press("Escape");
    await expect(arcade).toHaveAttribute("data-mode", "room");
    await expect(page.getByTestId("arcade-frame")).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __game: Window }).__game.closed)).toBe(true);
  });
}

export function exitsSolo(id: string) {
  test(`${id} posts exit from its own page on Escape`, async ({ page }) => {
    await page.goto(`/arcade?solo=${id}`);
    await gameFrame(page, id);
    await page.getByTestId("arcade-frame").focus();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-exited", "true");
  });
}

export const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

type Crisp = Window & { ticks: number; end: () => void; __restarted: boolean };

export function crispSuite(id: string) {
  test.describe(`${id} (crisp-game-lib)`, () => {
    test(`${id} loads, draws, starts on one press and reports the run`, async ({ page }) => {
      await page.goto(`/arcade?solo=${id}`);
      const frame = await gameFrame(page, id);
      await expect.poll(() => frame.evaluate(() => (window as unknown as Crisp).ticks)).toBeGreaterThan(20);
      await frame.evaluate(() => {
        const w = window as unknown as Crisp;
        let last = w.ticks;
        w.__restarted = false;
        setInterval(() => {
          if (w.ticks < last) w.__restarted = true;
          last = w.ticks;
        }, 5);
      });
      await page.getByTestId("arcade-frame").focus();
      await page.keyboard.press("Space");
      await expect.poll(() => frame.evaluate(() => (window as unknown as Crisp).__restarted)).toBe(true);
      expect(await inked(frame)).toBeGreaterThan(20);
      await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", "");
      await frame.evaluate(() => (window as unknown as Crisp).end());
      await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", /^\d+$/);
    });
    exitsSolo(id);
    stepsAway(id, (frame) => expect.poll(() => frame.evaluate(() => (window as unknown as Crisp).ticks)).toBeGreaterThan(0));
  });
}
