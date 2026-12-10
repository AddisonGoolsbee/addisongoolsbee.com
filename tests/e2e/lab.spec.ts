import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";

type Probe = {
  screen(id: string): { x: number; y: number; visible: boolean };
  moved(id: string): number;
  face(id: string): void;
  stand(x: number, z: number): void;
  grab(id: string): void;
  position(id: string): number[] | null;
  colors(): number;
};

declare global {
  interface Window {
    __lab: Probe;
    __labFrames: number;
    __audio: AudioContext[];
    __labCanvas: HTMLCanvasElement;
  }
}

const lab = (page: Page) => page.getByTestId("lab");
const CRATES = ["crate-0", "crate-1", "crate-2", "crate-3", "crate-4", "crate-5", "crate-6"];
let mouse = { x: 640, y: 400 };

async function open(page: Page) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => {
    window.__labFrames = 0;
    window.__audio = [];
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      if (new Error().stack?.includes("/worlds/lab/")) window.__labFrames++;
      return raf(cb);
    };
    const Audio = window.AudioContext;
    window.AudioContext = class extends Audio {
      constructor(...args: ConstructorParameters<typeof AudioContext>) {
        super(...args);
        window.__audio.push(this);
      }
    };
  });
  await page.goto("/lab");
  await expect(lab(page)).toHaveAttribute("data-ready", "1");
  await page.waitForFunction(() => Number(document.querySelector<HTMLElement>("[data-testid=lab]")!.dataset.frame) > 5);
  mouse = { x: 640, y: 400 };
  await page.mouse.move(mouse.x, mouse.y);
}

async function steer(page: Page, id: string, done: () => Promise<boolean>) {
  for (let k = 0; k < 14; k++) {
    const s = await page.evaluate((i) => window.__lab.screen(i), id);
    if (await done()) return;
    mouse = { x: mouse.x + (s.x - mouse.x) * 0.4, y: mouse.y + (s.y - mouse.y) * 0.4 };
    await page.mouse.move(mouse.x, mouse.y, { steps: 2 });
    await page.waitForTimeout(120);
  }
  expect(await done()).toBe(true);
}

const hoverOn = (page: Page, id: string) => steer(page, id, async () => (await page.getByTestId("interact").getAttribute("data-hover")) === id);

async function grab(page: Page, id: string, x: number, z: number) {
  await page.evaluate(([i, sx, sz]) => {
    window.__lab.stand(sx as number, sz as number);
    window.__lab.face(i as string);
  }, [id, x, z] as const);
  await page.waitForTimeout(300);
  await hoverOn(page, id);
  await page.mouse.down();
  await page.mouse.up();
  await expect(lab(page)).toHaveAttribute("data-held", id);
}

test("the lab paints a room and turns with the mouse alone", async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => window.__lab.colors())).toBeGreaterThan(12);
  const before = Number(await lab(page).getAttribute("data-yaw"));
  for (let i = 1; i <= 6; i++) await page.mouse.move(640 + i * 25, 400);
  await expect.poll(async () => Math.abs(Number(await lab(page).getAttribute("data-yaw")) - before)).toBeGreaterThan(0.1);
});

test("a grabbed rock thrown at the crates knocks them", async ({ page }) => {
  await open(page);
  await grab(page, "rock-1", 4.5, 3.5);
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__lab.face("crate-6"));
  await page.waitForTimeout(400);
  const settled = await page.evaluate((ids) => ids.map((i) => window.__lab.moved(i)), CRATES);
  await steer(page, "crate-6", async () => {
    const s = await page.evaluate(() => window.__lab.screen("crate-6"));
    return Math.hypot(s.x - mouse.x, s.y - mouse.y) < 8;
  });
  await page.mouse.down();
  await page.mouse.up();
  await expect(lab(page)).toHaveAttribute("data-throws", "1");
  await expect(lab(page)).toHaveAttribute("data-held", "");
  await expect
    .poll(async () => {
      const now = await page.evaluate((ids) => ids.map((i) => window.__lab.moved(i)), CRATES);
      return Math.max(...now.map((m, i) => m - settled[i]));
    })
    .toBeGreaterThan(0.2);
});

test("leaving the lab stops its frames and frees the GPU and audio", async ({ page }) => {
  await open(page);
  await page.mouse.down();
  await page.mouse.up();
  await page.evaluate(() => (window.__labCanvas = document.querySelector<HTMLCanvasElement>("[data-testid=lab-canvas]")!));
  await page.getByTestId("lab-home").click();
  await expect(page).toHaveURL(/\/$/);
  const frames = await page.evaluate(() => window.__labFrames);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__labFrames)).toBe(frames);
  expect(await page.evaluate(() => window.__audio.length)).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => window.__audio.every((a) => a.state === "closed"))).toBe(true);
  expect(await page.evaluate(() => window.__labCanvas.getContext("webgl2")!.isContextLost())).toBe(true);
  expect(await page.evaluate(() => "__lab" in window)).toBe(false);
});

test("catching the falling feather puts it in the pocket", async ({ page }) => {
  await open(page);
  await expect.poll(() => page.evaluate(() => window.__lab.position("feather")?.[1] ?? 0), { timeout: 10_000, intervals: [100] }).toBeGreaterThan(1.5);
  await page.evaluate(() => window.__lab.grab("feather"));
  await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /feather/);
  expect(await page.evaluate(() => window.__lab.position("feather"))).toBeNull();
  await expect(lab(page)).toHaveAttribute("data-held", "");
});
