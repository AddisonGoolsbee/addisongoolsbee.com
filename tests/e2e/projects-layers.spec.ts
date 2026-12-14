import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";

declare global {
  interface Window {
    __projects?: {
      flyTo(yaw: number, pitch: number): void;
      tile(repo: number): { x: number; y: number; size: number; front: boolean };
      port(): { x: number; y: number; front: boolean };
      gap(): { lon: number; lat: number };
      ball(): { x: number; y: number; r: number; front: boolean };
      draw(): void;
    };
    __pocket: { found(id: string): boolean };
  }
}

const root = (page: Page) => page.getByTestId("projects");
const canvas = (page: Page) => page.getByTestId("projects-canvas");
const found = (page: Page, id: string) => page.evaluate((x) => window.__pocket.found(x), id);

async function settle(page: Page) {
  await expect(canvas(page)).toHaveAttribute("data-still", "true", { timeout: 20_000 });
}

async function open(page: Page) {
  await page.goto("/projects");
  await expect(root(page)).toHaveAttribute("data-ready", "true", { timeout: 20_000 });
  await settle(page);
}

async function climb(page: Page) {
  await page.evaluate(() => window.__projects!.flyTo(Math.PI, 1.52));
  await settle(page);
  const p = await page.evaluate(() => window.__projects!.port());
  expect(p.front).toBe(true);
  await page.mouse.click(p.x, p.y);
  await expect(canvas(page)).toHaveAttribute("data-out", "true");
  await settle(page);
}

async function outward(page: Page, loops: number) {
  for (let i = 0; i < 14; i++) await page.mouse.wheel(0, 150);
  await expect(canvas(page)).toHaveAttribute("data-out", "false", { timeout: 20_000 });
  await expect(canvas(page)).toHaveAttribute("data-loops", String(loops));
  await settle(page);
}

async function facingGap(page: Page) {
  const pose = (await canvas(page).getAttribute("data-pose"))!.split(" ").map(Number);
  const g = await page.evaluate(() => window.__projects!.gap());
  expect(Math.abs(((pose[0] - g.lon + 3 * Math.PI) % (2 * Math.PI)) - Math.PI)).toBeLessThan(0.05);
  expect(Math.abs(pose[1] - g.lat)).toBeLessThan(0.05);
}

test("the window at the top of the world leads out into open space, and clicking the ball goes back in", async ({ page }) => {
  await open(page);
  expect(await found(page, "projects-outside")).toBe(false);
  await climb(page);
  expect(await found(page, "projects-outside")).toBe(true);
  const ball = await page.evaluate(() => window.__projects!.ball());
  expect(ball.front).toBe(true);
  expect(ball.r).toBeGreaterThan(40);
  await page.mouse.click(ball.x, ball.y);
  await expect(canvas(page)).toHaveAttribute("data-out", "false", { timeout: 20_000 });
  await expect(canvas(page)).toHaveAttribute("data-loops", "0");
  await settle(page);
  await climb(page);
  for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -150);
  await expect(canvas(page)).toHaveAttribute("data-out", "false", { timeout: 20_000 });
  expect(await found(page, "projects-strange-loop")).toBe(false);
});

test("far enough out the ball sits in the gap of the first sky, you can fall back into it, and it keeps going", async ({ page }) => {
  test.setTimeout(120_000);
  await open(page);
  await climb(page);
  await outward(page, 1);
  expect(await found(page, "projects-strange-loop")).toBe(true);
  await facingGap(page);

  const ball = await page.evaluate(() => window.__projects!.ball());
  expect(ball.front).toBe(true);
  await page.mouse.click(ball.x, ball.y);
  await expect(canvas(page)).toHaveAttribute("data-out", "true", { timeout: 20_000 });
  await expect(canvas(page)).toHaveAttribute("data-out", "false", { timeout: 20_000 });
  await settle(page);
  expect(await found(page, "projects-inside-a-project")).toBe(true);
  expect(await found(page, "projects-keeps-going")).toBe(false);

  await climb(page);
  await outward(page, 2);
  expect(await found(page, "projects-keeps-going")).toBe(true);
  await facingGap(page);
});

test("with reduced motion the way out jumps instead of flying", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await climb(page);
  expect(await found(page, "projects-outside")).toBe(true);
  await outward(page, 1);
  expect(await found(page, "projects-strange-loop")).toBe(true);
});
