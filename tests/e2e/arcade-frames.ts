import type { FrameLocator, Locator, Page } from "@playwright/test";
import { expect } from "../support/fixtures";

export const frameOf = (page: Page) => page.frameLocator("[data-testid=arcade-frame]");

export async function solo(page: Page, id: string) {
  await page.goto(`/arcade?solo=${id}`);
  await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-game", id);
  return frameOf(page);
}

export const inFrames = (frame: FrameLocator, n: number) =>
  frame.locator("html").evaluate(
    (_, count) => new Promise<void>((done) => {
      const step = (left: number) => (left ? requestAnimationFrame(() => step(left - 1)) : done());
      step(count);
    }),
    n,
  );

export async function colors(page: Page, target: Locator) {
  const shot = await target.screenshot();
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
    const seen = new Set<number>();
    for (let i = 0; i < px.length; i += 4 * 7) seen.add(((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4));
    return seen.size;
  }, shot.toString("base64"));
}

export async function stepAway(page: Page, id: string, ready: (frame: FrameLocator) => Locator) {
  await page.goto(`/arcade?game=${id}`);
  const arcade = page.getByTestId("arcade");
  await expect(arcade).toHaveAttribute("data-mode", "game");
  await expect(arcade).toHaveAttribute("data-game", id);
  const frame = frameOf(page);
  await expect(ready(frame)).toBeVisible({ timeout: 20_000 });
  await frame.locator("body").first().press("Escape");
  await expect(arcade).toHaveAttribute("data-mode", "room");
  await expect(page.getByTestId("arcade-frame")).toHaveCount(0);
  await expect.poll(() => page.frames().length).toBe(1);
}
