import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { audioReleased, markWorldBus } from "../support/audio";

type Probe = {
  stand(x: number, z: number, y?: number): void;
  facePoint(x: number, y: number, z: number): void;
  face(id: string, lift?: number): void;
  look(dx: number, dy: number): void;
  position(id: string): [number, number, number] | null;
  placeOnButton(id: string): boolean;
  park(u: number, v: number): void;
  move(id: string, x: number, y: number, z: number): void;
  shove(dx: number, dz: number): void;
  colors(): number;
  feet(): [number, number, number];
};

type PocketHook = { found(id: string): boolean; hold(id: string | null): void };

declare global {
  interface Window {
    __desk: Probe;
    __pocket: PocketHook;
    __deskFrames: number;
    __audio: AudioContext[];
    __deskCanvas: HTMLCanvasElement;
  }
}

const desk = (page: Page) => page.getByTestId("desk");
const cursor = async (page: Page) => (await desk(page).getAttribute("data-cursor"))!.split(",").map(Number);

async function open(page: Page, o: { lock?: boolean; pocket?: object } = {}) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript((seed) => {
    window.__deskFrames = 0;
    window.__audio = [];
    if (seed.pocket) localStorage.setItem("pocket", JSON.stringify(seed.pocket));
    if (!seed.lock) Element.prototype.requestPointerLock = () => Promise.reject(new Error("the mouse stays free in this test"));
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      if (new Error().stack?.includes("/worlds/desk/")) window.__deskFrames++;
      return raf(cb);
    };
    const Audio = window.AudioContext;
    window.AudioContext = class extends Audio {
      constructor(...args: ConstructorParameters<typeof AudioContext>) {
        super(...args);
        window.__audio.push(this);
      }
    };
  }, o);
  await page.mouse.move(640, 400);
  await page.goto("/desk");
  await expect(desk(page)).toHaveAttribute("data-ready", "1");
  await page.waitForFunction(() => Number(document.querySelector<HTMLElement>("[data-testid=desk]")!.dataset.frame) > 4);
}

const drawn = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((done) => {
        const el = document.querySelector<HTMLElement>("[data-testid=desk]")!;
        const seen = Number(el.dataset.frame);
        const wait = () => (Number(el.dataset.frame) > seen ? done() : requestAnimationFrame(wait));
        requestAnimationFrame(wait);
      }),
  );

async function aimAt(page: Page, x: number, y: number, face: () => Promise<void>) {
  await page.mouse.move(x + 1, y);
  await page.mouse.move(x, y);
  await face();
  await drawn(page);
}

test("the desk paints and turns 1:1 with the mouse, with nothing explained", { tag: "@draw" }, async ({ page }) => {
  await open(page, { lock: true });
  expect(await page.evaluate(() => window.__desk.colors())).toBeGreaterThan(12);
  const yaw = async () => Number(await desk(page).getAttribute("data-yaw"));
  const before = await yaw();
  await page.evaluate(() => window.__desk.look(100, 0));
  await expect.poll(yaw).toBeCloseTo(before - 0.22, 2);
  await expect(page.getByText(/press|click|walk|WASD|gravity slider/i)).toHaveCount(0);
});

test("shoving the giant's mouse moves the cursor on the giant's screen", async ({ page }) => {
  await open(page);
  const [u0] = await cursor(page);
  await page.evaluate(() => window.__desk.shove(-14, 0));
  await expect.poll(async () => (await cursor(page))[0], { timeout: 5_000 }).toBeLessThan(u0 - 0.1);
});

test("a full jug holds the left button down so the mouse can drag gravity down", async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.__desk.park(0.8, 0.4));
  await expect.poll(() => cursor(page)).toEqual([0.8, 0.4]);
  await page.evaluate(() => window.__desk.placeOnButton("jug-empty"));
  await page.waitForTimeout(800);
  await expect(desk(page)).toHaveAttribute("data-button", "false");
  await page.evaluate(() => window.__desk.move("jug-empty", 13, 1, 22));
  await page.evaluate(() => window.__desk.placeOnButton("jug-full"));
  await expect(desk(page)).toHaveAttribute("data-button", "true");
  await page.evaluate(() => {
    const [x] = window.__desk.position("mouse")!;
    window.__desk.stand(x + 4.6, 5.9, 0.3);
    window.__desk.facePoint(x - 10, 1.4, 5.9);
  });
  await page.keyboard.down("KeyW");
  await expect.poll(async () => Number(await desk(page).getAttribute("data-g")), { timeout: 12_000 }).toBeLessThan(6);
  await page.keyboard.up("KeyW");
  expect(await page.evaluate(() => window.__pocket.found("desk-edit"))).toBe(true);
});

test("scrolling the wheel finds the lamp, a click turns it off, and the fly on the desk lights up and can be caught", async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.__desk.stand(25.4, 5.9, 3.7));
  await page.waitForTimeout(800);
  const face = () => page.evaluate(() => window.__desk.face("wheel", 0.4));
  for (let i = 0; i < 2; i++) {
    await aimAt(page, 640, 400, face);
    await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "wheel");
    await page.mouse.down();
    await expect(page.getByTestId("interact")).toHaveAttribute("data-grip", "1");
    for (let y = 410; y <= 550; y += 10) await page.mouse.move(640, y);
    await page.mouse.up();
  }
  await drawn(page);
  await expect.poll(async () => Number(await desk(page).getAttribute("data-scroll"))).toBeGreaterThan(0.4);
  const scroll = Number(await desk(page).getAttribute("data-scroll"));
  await page.evaluate((v) => window.__desk.park(0.2, v), 1.18 - scroll);
  await page.evaluate(() => window.__desk.placeOnButton("jug-full"));
  await expect(desk(page)).toHaveAttribute("data-button", "true");
  await page.evaluate(() => window.__desk.move("jug-full", 13, 1, 22));
  await expect(desk(page)).toHaveAttribute("data-lamp", "false");
  await expect(desk(page)).toHaveAttribute("data-fly", "awake", { timeout: 6_000 });
  await page.mouse.move(641, 400);
  await page.mouse.move(640, 400);
  await expect
    .poll(
      async () => {
        await page.evaluate(() => {
          const [x, y, z] = window.__desk.position("fly-now")!;
          if (y < 3) window.__desk.stand(x, z + 1.4);
          window.__desk.face("fly");
        });
        await drawn(page);
        if ((await page.getByTestId("interact").getAttribute("data-hover")) !== "fly") return false;
        await page.mouse.down();
        await page.mouse.up();
        return true;
      },
      { timeout: 20_000, intervals: [150] },
    )
    .toBe(true);
  await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /desk-firefly/);
});

test("the firefly used on the desk with the scrap of night carried becomes a star", async ({ page }) => {
  await open(page, { pocket: { v: 1, items: ["desk-firefly", "sky-night"], found: ["desk-firefly", "sky-night"], held: "desk-firefly" } });
  await expect.poll(() => page.evaluate(() => (window as unknown as { __pocket: { use(): boolean } }).__pocket.use()), { timeout: 10_000 }).toBe(true);
  await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /desk-star/);
});

async function outOfTheHole(page: Page) {
  await page.waitForURL(/\/$/, { timeout: 10_000 });
  await expect(page.getByTestId("backstage-corner")).toHaveAttribute("data-state", "back", { timeout: 45_000 });
  await expect(page.getByTestId("backstage-mouse-hole")).toBeVisible();
  await expect(page.locator(".bs-doorwall")).toHaveAttribute("data-door", "shut");
  await expect(page.getByTestId("handoff-overlay")).toHaveCount(0);
  await expect(page.getByTestId("mouse-hole-iris")).toBeHidden({ timeout: 45_000 });
  expect(await page.evaluate(() => (history.state as { handoff?: unknown } | null)?.handoff ?? null)).toBeNull();
}

test("stepping off the edge of the desk drops you back out of the mouse hole backstage", async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.__desk.stand(43.5, 18));
  await outOfTheHole(page);
});

test("the mouse hole at the foot of the stage door wall comes out over the front edge of the desk, and the edge is the way back", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => {
    Element.prototype.requestPointerLock = () => Promise.reject(new Error("the mouse stays free in this test"));
  });
  await page.goto("/");
  await page.getByTestId("backstage-corner").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("backstage-corner")).toHaveAttribute("data-state", "back", { timeout: 45_000 });
  await page.getByTestId("backstage-mouse-hole").click();
  await expect(page.getByTestId("mouse-hole-iris")).toBeVisible();
  await page.waitForURL("**/desk", { timeout: 10_000 });
  await expect(desk(page)).toHaveAttribute("data-ready", "1");
  const start = await page.evaluate(() => window.__desk.feet());
  expect(start[1]).toBeLessThan(-1);
  expect(start[2]).toBeGreaterThan(23);
  await expect.poll(async () => (await page.evaluate(() => window.__desk.feet()))[2], { timeout: 6_000 }).toBeLessThan(22.5);
  await page.waitForTimeout(500);
  const on = await page.evaluate(() => window.__desk.feet());
  expect(on[1]).toBeGreaterThan(-0.1);
  expect(on[1]).toBeLessThan(0.3);
  await expect(desk(page)).toHaveAttribute("data-phase", "play");
  await page.evaluate(() => window.__desk.stand(18, 22.6));
  await page.evaluate(() => window.__desk.facePoint(18, 1.6, 40));
  await page.keyboard.down("KeyW");
  await outOfTheHole(page);
  await page.keyboard.up("KeyW");
});

test("leaving the desk stops its frames and frees the GPU and audio", async ({ page }) => {
  await open(page);
  await page.mouse.down();
  await page.mouse.up();
  await page.evaluate(() => (window.__deskCanvas = document.querySelector<HTMLCanvasElement>("[data-testid=desk-canvas]")!));
  await markWorldBus(page, "__audio");
  await page.getByTestId("desk-home").click();
  await expect(page).toHaveURL(/\/$/);
  const frames = await page.evaluate(() => window.__deskFrames);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__deskFrames)).toBe(frames);
  expect(await page.evaluate(() => window.__audio.length)).toBeGreaterThan(0);
  await expect.poll(() => audioReleased(page, "__audio")).toBe(true);
  expect(await page.evaluate(() => window.__deskCanvas.getContext("webgl2")!.isContextLost())).toBe(true);
  expect(await page.evaluate(() => "__desk" in window)).toBe(false);
});
