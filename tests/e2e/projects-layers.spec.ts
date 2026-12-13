import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import data from "../../src/worlds/projects/data/projects.json";

declare global {
  interface Window {
    __projects?: {
      flyTo(yaw: number, pitch: number): void;
      tile(repo: number): { x: number; y: number; size: number; front: boolean };
      port(): { x: number; y: number; front: boolean };
      gap(): { lon: number; lat: number };
      draw(): void;
    };
    __pocket: { found(id: string): boolean };
  }
}

const root = (page: Page) => page.getByTestId("projects");
const canvas = (page: Page) => page.getByTestId("projects-canvas");
const found = (page: Page, id: string) => page.evaluate((x) => window.__pocket.found(x), id);
const home = data.repos.findIndex((r) => r.name === "addisongoolsbee.com");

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

async function outward(page: Page, depth: number) {
  for (let i = 0; i < 14; i++) await page.mouse.wheel(0, 150);
  await expect(canvas(page)).toHaveAttribute("data-out", "false", { timeout: 20_000 });
  await expect(canvas(page)).toHaveAttribute("data-depth", String(depth));
  await settle(page);
}

async function centred(page: Page, point: { x: number; y: number }) {
  const box = (await canvas(page).boundingBox())!;
  return Math.hypot(point.x - box.width / 2, point.y - box.height / 2) < box.height * 0.1;
}

test("the window at the top of the world leads out, and back in again", async ({ page }) => {
  await open(page);
  expect(await found(page, "projects-outside")).toBe(false);
  await climb(page);
  expect(await found(page, "projects-outside")).toBe(true);
  const t = await page.evaluate(() => window.__projects!.tile(0));
  await page.mouse.click(t.x, t.y);
  await expect(root(page)).toHaveAttribute("data-selected", "");
  for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -150);
  await expect(canvas(page)).toHaveAttribute("data-out", "false", { timeout: 20_000 });
  await expect(canvas(page)).toHaveAttribute("data-depth", "0");
  expect(await found(page, "projects-inside-a-project")).toBe(false);
});

test("outside the sky is a bigger sky, then a bigger one, until it comes back round to the gap in the first", async ({ page }) => {
  test.setTimeout(150_000);
  await open(page);
  await climb(page);
  await outward(page, 1);
  expect(await found(page, "projects-inside-a-project")).toBe(true);
  expect(await centred(page, await page.evaluate((i) => window.__projects!.tile(i), home))).toBe(true);

  await climb(page);
  await outward(page, 2);
  expect(await found(page, "projects-keeps-going")).toBe(true);

  await climb(page);
  await outward(page, 3);
  expect(await found(page, "projects-strange-loop")).toBe(false);

  await climb(page);
  await outward(page, 0);
  expect(await found(page, "projects-strange-loop")).toBe(true);
  const pose = (await canvas(page).getAttribute("data-pose"))!.split(" ").map(Number);
  const g = await page.evaluate(() => window.__projects!.gap());
  expect(Math.abs(((pose[0] - g.lon + 3 * Math.PI) % (2 * Math.PI)) - Math.PI)).toBeLessThan(0.05);
  expect(Math.abs(pose[1] - g.lat)).toBeLessThan(0.05);
});

test("with reduced motion the way out jumps instead of flying", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await climb(page);
  expect(await found(page, "projects-outside")).toBe(true);
  await outward(page, 1);
  expect(await found(page, "projects-inside-a-project")).toBe(true);
});
