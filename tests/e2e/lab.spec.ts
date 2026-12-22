import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { audioReleased, markWorldBus } from "../support/audio";

type Probe = {
  screen(id: string): { x: number; y: number; visible: boolean };
  moved(id: string): number;
  face(id: string, lift?: number): void;
  jug(id: string): { fill: number; tipped: boolean; spilling: boolean; mass: number; capped: boolean } | null;
  stand(x: number, z: number): void;
  facePoint(x: number, y: number, z: number): void;
  grab(id: string): void;
  look(dx: number, dy: number): void;
  position(id: string): number[] | null;
  colors(): number;
  view(): { eye: number[]; dir: number[]; aim: number[] };
  facePoint(x: number, y: number, z: number): void;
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
// West of the hidden seesaw (x 3.6 to 4.2, z -1.2 to 2), whose plank lifts a player stood on it for several frames.
const ROCK_SPOT = [3.0, -0.9] as const;
const steps = (from: readonly number[], to: readonly number[], n: number) => Array.from({ length: n }, (_, i) => from.map((v, k) => v + ((to[k] - v) * (i + 1)) / n));
const TO_JUG = [...steps(ROCK_SPOT, [3.0, 2.6], 6), ...steps([3.0, 2.6], [3.9, 4.7], 4)];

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
  await page.mouse.move(640, 400);
  await page.goto("/lab");
  await expect(lab(page)).toHaveAttribute("data-ready", "1");
  await page.waitForFunction(() => Number(document.querySelector<HTMLElement>("[data-testid=lab]")!.dataset.frame) > 5);
}

const frame = (page: Page) => page.evaluate(() => Number(document.querySelector<HTMLElement>("[data-testid=lab]")!.dataset.frame));

async function frames(page: Page, n: number) {
  const from = await frame(page);
  await expect.poll(() => frame(page)).toBeGreaterThanOrEqual(from + n);
}

async function still(page: Page, ids: string[]) {
  const sample = async () => ({ frame: await frame(page), at: await page.evaluate((list) => list.flatMap((i) => window.__lab.position(i)!), ids) });
  let last = await sample();
  await expect
    .poll(
      async () => {
        const now = await sample();
        if (now.frame < last.frame + 12) return Infinity;
        const moved = Math.max(...now.at.map((v, i) => Math.abs(v - last.at[i])));
        last = now;
        return moved;
      },
      { timeout: 20_000 },
    )
    .toBeLessThan(0.002);
}

async function centre(page: Page) {
  await page.mouse.move(641, 400);
  await page.mouse.move(640, 400);
}

async function grab(page: Page, id: string, x: number, z: number) {
  await page.evaluate(([i, sx, sz]) => {
    window.__lab.stand(sx as number, sz as number);
    window.__lab.face(i as string);
  }, [id, x, z] as const);
  await centre(page);
  await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", id);
  await page.mouse.down();
  await page.mouse.up();
  await expect(lab(page)).toHaveAttribute("data-held", id);
}

test("the lab paints a room, holds still under a free mouse, and turns 1:1 once a click captures it", { tag: "@draw" }, async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => window.__lab.colors())).toBeGreaterThan(12);
  const yaw = async () => Number(await lab(page).getAttribute("data-yaw"));
  const before = await yaw();
  await page.mouse.move(645, 400);
  await page.mouse.move(685, 400);
  await frames(page, 3);
  expect(await yaw()).toBe(before);
  await page.mouse.click(640, 400);
  await expect.poll(() => page.evaluate(() => window.__look?.locked)).toBe(true);
  const held = await yaw();
  await page.evaluate(() => window.__lab.look(100, 0));
  await expect.poll(yaw).toBeCloseTo(held - 0.22, 2);
  await expect(page.getByTestId("lab-hint")).toHaveCount(0);
});

test("the Station door's name sits under the pointer and fully on screen at three window sizes", async ({ page }) => {
  await page.addInitScript(() => {
    Element.prototype.requestPointerLock = () => Promise.reject(new Error("the mouse stays free in this test"));
  });
  await open(page);
  const tag = page.getByTestId("interact-label");
  for (const [width, height] of [[1920, 1080], [1024, 768], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => {
      window.__lab.stand(3.9, 6.6);
      window.__lab.facePoint(4.15, 1.2, 7.9);
    });
    await page.mouse.move(width / 2 + 1, height / 2);
    await page.mouse.move(width / 2, height / 2);
    await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "station-door");
    await expect(tag).toHaveText("Station");
    await expect(tag).toHaveCSS("opacity", "1");
    await expect.poll(async () => {
      const b = (await tag.boundingBox())!;
      return Math.max(Math.abs(b.x + b.width / 2 - width / 2), Math.abs(b.y - (height / 2 + 18)));
    }, { message: `${width}x${height} under the pointer` }).toBeLessThan(2);
    const box = (await tag.boundingBox())!;
    expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, `${width}x${height} on screen`).toBe(true);
    await page.screenshot({ path: test.info().outputPath(`lab-station-${width}x${height}.png`) });
  }
});

test("the Station door swings open as you pull it, and the view holds still while you do", async ({ page }) => {
  await page.addInitScript(() => {
    Element.prototype.requestPointerLock = () => Promise.reject(new Error("the mouse stays free in this test"));
  });
  await open(page);
  await page.evaluate(() => {
    window.__lab.stand(3.9, 6.6);
    window.__lab.facePoint(4.15, 1.2, 7.9);
  });
  await centre(page);
  await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "station-door");
  await expect(page.getByTestId("interact-label")).toHaveText("Station");
  const frame = Number(await lab(page).getAttribute("data-frame"));
  await expect.poll(async () => Number(await lab(page).getAttribute("data-frame"))).toBeGreaterThan(frame + 1);
  const yaw = await lab(page).getAttribute("data-yaw");
  await page.mouse.down();
  await expect(page.getByTestId("interact")).toHaveAttribute("data-grip", "1");
  for (let y = 410; y <= 700; y += 10) await page.mouse.move(640, y);
  await expect.poll(async () => Number(await lab(page).getAttribute("data-door"))).toBeGreaterThan(0.3);
  expect(await lab(page).getAttribute("data-yaw")).toBe(yaw);
  await page.mouse.up();
  await expect(page.getByTestId("interact")).toHaveAttribute("data-grip", "");
  await expect(page).toHaveURL(/\/lab$/);
});

test("walking through the Station door's tube arrives in the station hub", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    window.__lab.stand(3.6, 8.8);
    window.__lab.facePoint(3.6, 1.6, 14);
  });
  await page.keyboard.down("KeyW");
  await expect(page).toHaveURL(/\/station$/, { timeout: 10_000 });
  await page.keyboard.up("KeyW");
  const station = page.getByTestId("station");
  await expect(station).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  await expect(station).toHaveAttribute("data-mode", "play");
  await expect(station).toHaveAttribute("data-area", "hub");
  await expect(page.getByTestId("handoff-overlay")).toHaveCount(0, { timeout: 5_000 });
});

test("a grabbed rock thrown at the crates knocks them", async ({ page }) => {
  test.slow();
  await open(page);
  await grab(page, "rock-1", ...ROCK_SPOT);
  await page.evaluate(() => {
    window.__lab.stand(2.9, 0.3);
    window.__lab.facePoint(4.0, 1.2, -0.4);
  });
  await still(page, ["rock-1"]);
  await page.evaluate(() => window.__lab.face("crate-6"));
  await still(page, ["rock-1", ...CRATES]);
  await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "crate-6");
  const settled = await page.evaluate((ids) => ids.map((i) => window.__lab.moved(i)), CRATES);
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
  await page.evaluate(() => document.exitPointerLock());
  await markWorldBus(page, "__audio");
  await page.getByTestId("lab-home").click();
  await expect(page).toHaveURL(/\/$/);
  const frames = await page.evaluate(() => window.__labFrames);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__labFrames)).toBe(frames);
  expect(await page.evaluate(() => window.__audio.length)).toBeGreaterThan(0);
  await expect.poll(() => audioReleased(page, "__audio")).toBe(true);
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

test("a rock thrown into the open jug on the shelf tips it and the water pours out", async ({ page }) => {
  test.slow();
  await open(page);
  const before = (await page.evaluate(() => window.__lab.jug("jug-open")))!;
  expect(before.capped).toBe(false);
  expect(before.tipped).toBe(false);
  await grab(page, "rock-1", ...ROCK_SPOT);
  for (const at of TO_JUG) {
    await page.evaluate(([x, z]) => {
      window.__lab.stand(x, z);
      window.__lab.face("jug-open", 0.3);
    }, at);
    await frames(page, 3);
  }
  await expect(lab(page)).toHaveAttribute("data-held", "rock-1");
  await still(page, ["rock-1"]);
  await page.evaluate(() => {
    const { eye, aim } = window.__lab.view();
    const r = window.__lab.position("rock-1")!;
    const along = r.reduce((t, x, i) => t + (x - eye[i]) * aim[i], 0);
    const jug = window.__lab.position("jug-open")!;
    const off = r.map((x, i) => x - eye[i] - aim[i] * along);
    window.__lab.facePoint(jug[0] - off[0], jug[1] + 0.3 - off[1], jug[2] - off[2]);
  });
  await still(page, ["rock-1"]);
  await page.mouse.down();
  await page.mouse.up();
  await expect(lab(page)).toHaveAttribute("data-throws", "1");
  await expect.poll(() => page.evaluate(() => window.__lab.jug("jug-open")!.tipped)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__lab.jug("jug-open")!.fill)).toBeLessThan(before.fill - 0.01);
  expect((await page.evaluate(() => window.__lab.jug("jug-open")))!.mass).toBeLessThan(before.mass);
});
