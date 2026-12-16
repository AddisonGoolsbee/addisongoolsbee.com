import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { audioReleased, markWorldBus } from "../support/audio";

type Probe = {
  stand(phi: number, z: number, r?: number): void;
  facePoint(x: number, y: number, z: number): void;
  face(id: string): void;
  look(dx: number, dy: number): void;
  turnCap(a: number): number | null;
  colors(): number;
  feet(): { r: number; phi: number; z: number; grounded: boolean };
};

declare global {
  interface Window {
    __inside: Probe;
    __insideFrames: number;
    __audio: AudioContext[];
    __insideCanvas: HTMLCanvasElement;
  }
}

const inside = (page: Page) => page.getByTestId("inside");

async function open(page: Page, o: { lock?: boolean; pocket?: object } = {}) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript((seed) => {
    window.__insideFrames = 0;
    window.__audio = [];
    if (seed.pocket) localStorage.setItem("pocket", JSON.stringify(seed.pocket));
    if (!seed.lock) Element.prototype.requestPointerLock = () => Promise.reject(new Error("the mouse stays free in this test"));
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      if (new Error().stack?.includes("/worlds/inside/")) window.__insideFrames++;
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
  await page.goto("/inside");
  await expect(inside(page)).toHaveAttribute("data-ready", "1");
  await page.waitForFunction(() => Number(document.querySelector<HTMLElement>("[data-testid=inside]")!.dataset.frame) > 4);
}

async function aimAt(page: Page, x: number, y: number, face: () => Promise<void>) {
  await page.mouse.move(x + 1, y);
  await page.mouse.move(x, y);
  await face();
}

test("the jug paints a drum of water and turns 1:1 with the mouse, with nothing explained", { tag: "@draw" }, async ({ page }) => {
  await open(page, { lock: true });
  expect(await page.evaluate(() => window.__inside.colors())).toBeGreaterThan(12);
  const yaw = async () => Number(await inside(page).getAttribute("data-yaw"));
  const before = await yaw();
  await page.evaluate(() => window.__inside.look(100, 0));
  await expect.poll(yaw).toBeCloseTo(before - 0.22, 2);
  expect(await page.evaluate(() => window.__inside.feet().r)).toBeCloseTo(11, 0);
  await expect(page.getByText(/press|click|walk up|WASD/i)).toHaveCount(0);
});

test("a full jug in your arms breaks the surface and sinks you; letting go floats you back up", async ({ page }) => {
  await open(page);
  await aimAt(page, 640, 400, () =>
    page.evaluate(() => {
      window.__inside.stand(-0.04, 5.9);
      window.__inside.face("jug-full");
    }),
  );
  await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "jug-full");
  await page.mouse.down();
  await page.mouse.up();
  await expect(inside(page)).toHaveAttribute("data-held", "jug-full");
  await expect(inside(page)).toHaveAttribute("data-under", "true");
  await expect.poll(() => page.evaluate(() => window.__inside.feet().r), { timeout: 10_000 }).toBeGreaterThan(13);
  await page.keyboard.press("KeyE");
  await expect(inside(page)).toHaveAttribute("data-held", "");
  await expect(inside(page)).toHaveAttribute("data-under", "false", { timeout: 12_000 });
  await expect.poll(() => page.evaluate(() => window.__inside.feet().r), { timeout: 8_000 }).toBeLessThan(11.3);
});

test("the cap only gives the way its mirrored arrow points, then the air blows you out of the mouth beside the station jug", async ({ page }) => {
  await open(page);
  const face = () =>
    page.evaluate(() => {
      window.__inside.stand(0, 29.3, 3.5);
      window.__inside.facePoint(0, 0, 31);
    });
  await aimAt(page, 560, 400, face);
  await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "cap");
  await page.mouse.down();
  await expect(page.getByTestId("interact")).toHaveAttribute("data-grip", "1");
  for (let y = 410; y <= 560; y += 10) await page.mouse.move(560, y);
  await page.mouse.up();
  await expect(inside(page)).toHaveAttribute("data-seal", "true");
  await expect(inside(page)).toHaveAttribute("data-cap", "0");
  await aimAt(page, 560, 400, face);
  await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "cap");
  await page.mouse.down();
  await expect(page.getByTestId("interact")).toHaveAttribute("data-grip", "1");
  for (let y = 390; y >= 200; y -= 10) await page.mouse.move(560, y);
  await page.mouse.up();
  await expect(inside(page)).toHaveAttribute("data-seal", "false");
  await aimAt(page, 560, 400, face);
  await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "cap");
  await page.mouse.down();
  await expect(page.getByTestId("interact")).toHaveAttribute("data-grip", "1");
  for (let y = 390; y >= 200; y -= 10) await page.mouse.move(560, y);
  await page.mouse.up();
  await expect.poll(async () => Number(await inside(page).getAttribute("data-cap"))).toBeGreaterThan(0.2);
  await aimAt(page, 640, 400, face);
  await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "cap");
  await page.evaluate(() => {
    for (let i = 0; i < 40; i++) window.__inside.turnCap(0.4);
  });
  await expect(inside(page)).toHaveAttribute("data-open", "true");
  await besideTheJug(page);
});

const JUG_MOUTH = [2.75, 0.508, -24.45];

async function besideTheJug(page: Page) {
  await page.waitForURL("**/station", { timeout: 10_000 });
  const station = page.getByTestId("station");
  await expect(station).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  await expect(station).toHaveAttribute("data-mode", "play");
  await expect(station).toHaveAttribute("data-area", "hub");
  await expect(page.getByTestId("handoff-overlay")).toHaveCount(0);
  await expect(station).toHaveAttribute("data-grounded", "true");
  const view = await page.evaluate(() => (window as unknown as { __station: { view(): { yaw: number; pitch: number } } }).__station.view());
  expect(view.pitch).toBeLessThan(-0.7);
  expect(await page.evaluate(() => (history.state as { handoff?: unknown } | null)?.handoff ?? null)).toBeNull();
}

test("leaning into the open station jug drops you down its neck, and walking back out of the mouth stands you beside it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => {
    Element.prototype.requestPointerLock = () => Promise.reject(new Error("the mouse stays free in this test"));
  });
  await page.goto("/station");
  const station = page.getByTestId("station");
  await expect(station).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  type Hook = { __station: { skipIntro(): void; place(p: number[], yaw: number, pitch: number): void; face(at: number[]): void } };
  await page.evaluate(() => (window as unknown as Hook).__station.skipIntro());
  await expect(station).toHaveAttribute("data-mode", "play");
  await page.mouse.move(640, 400);
  await page.evaluate((m) => {
    const s = (window as unknown as Hook).__station;
    s.place([m[0] + 0.5, 0, m[2]], 0, 0);
    s.face(m);
  }, JUG_MOUTH);
  await page.waitForTimeout(150);
  await page.evaluate((m) => (window as unknown as Hook).__station.face(m), JUG_MOUTH);
  await page.keyboard.down("KeyW");
  await page.waitForURL("**/inside", { timeout: 10_000 });
  await page.keyboard.up("KeyW");
  await expect(inside(page)).toHaveAttribute("data-ready", "1");
  await expect(inside(page)).toHaveAttribute("data-open", "true");
  await expect(page.getByTestId("handoff-overlay")).toHaveCount(0);
  const first = await page.evaluate(() => window.__inside.feet());
  expect(first.z).toBeGreaterThan(24);
  expect(first.r).toBeLessThan(3.5);
  await expect.poll(() => page.evaluate(() => window.__inside.feet().grounded), { timeout: 10_000 }).toBe(true);
  const landed = await page.evaluate(() => window.__inside.feet());
  expect(landed.r).toBeGreaterThan(3.4);
  expect(landed.z).toBeLessThan(first.z);
  await page.evaluate(() => {
    window.__inside.stand(0, 30.6, 3.5);
    window.__inside.facePoint(0, -3, 40);
  });
  await page.keyboard.down("KeyW");
  await besideTheJug(page);
  await page.keyboard.up("KeyW");
});

test("the drop floating on the axis goes in the pocket", async ({ page }) => {
  await open(page);
  await aimAt(page, 640, 400, () =>
    page.evaluate(() => {
      window.__inside.stand(0.42, -3.7, 1.6);
      window.__inside.face("drop");
    }),
  );
  await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "drop");
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /inside-drop/);
});

test("the drop used in the jug with the bottled lamplight carried makes a pocket rainbow", async ({ page }) => {
  await open(page, { pocket: { v: 1, items: ["inside-drop", "lamplight"], found: ["inside-drop", "lamplight"], held: "inside-drop" } });
  await expect.poll(() => page.evaluate(() => (window as unknown as { __pocket: { use(): boolean } }).__pocket.use()), { timeout: 10_000 }).toBe(true);
  await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /inside-rainbow/);
  await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /lamplight/);
});

test("leaving the jug stops its frames and frees the GPU and audio", async ({ page }) => {
  await open(page);
  await page.mouse.down();
  await page.mouse.up();
  await page.evaluate(() => (window.__insideCanvas = document.querySelector<HTMLCanvasElement>("[data-testid=inside-canvas]")!));
  await markWorldBus(page, "__audio");
  await page.getByTestId("inside-home").click();
  await expect(page).toHaveURL(/\/$/);
  const frames = await page.evaluate(() => window.__insideFrames);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__insideFrames)).toBe(frames);
  expect(await page.evaluate(() => window.__audio.length)).toBeGreaterThan(0);
  await expect.poll(() => audioReleased(page, "__audio")).toBe(true);
  expect(await page.evaluate(() => window.__insideCanvas.getContext("webgl2")!.isContextLost())).toBe(true);
  expect(await page.evaluate(() => "__inside" in window)).toBe(false);
});
