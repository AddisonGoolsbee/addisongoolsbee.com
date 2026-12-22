import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { audioReleased, markWorldBus } from "../support/audio";

type Probe = {
  stand(x: number, z: number, y?: number): void;
  facePoint(x: number, y: number, z: number): void;
  face(id: string, lift?: number): void;
  look(dx: number, dy: number): void;
  position(id: string): [number, number, number] | null;
  move(id: string, x: number, y: number, z: number): void;
  onPan(id: string): void;
  setFill(id: string, f: number): void;
  turnCrank(a: number): number | null;
  colors(): number;
  feet(): [number, number, number];
};

type PocketHook = { found(id: string): boolean; hold(id: string | null): void };

declare global {
  interface Window {
    __lost: Probe;
    __pocket: PocketHook;
    __lostFrames: number;
    __audio: AudioContext[];
    __lostCanvas: HTMLCanvasElement;
  }
}

const lost = (page: Page) => page.getByTestId("lost");
const END_Z = -24;
const TABLE = { x: -8, z: -3 };

async function open(page: Page, o: { lock?: boolean; pocket?: object } = {}) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript((seed) => {
    window.__lostFrames = 0;
    window.__audio = [];
    if (seed.pocket) localStorage.setItem("pocket", JSON.stringify(seed.pocket));
    if (!seed.lock) Element.prototype.requestPointerLock = () => Promise.reject(new Error("the mouse stays free in this test"));
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      if (new Error().stack?.includes("/worlds/lost/")) window.__lostFrames++;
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
  await page.goto("/lost");
  await expect(lost(page)).toHaveAttribute("data-ready", "1");
  await page.waitForFunction(() => Number(document.querySelector<HTMLElement>("[data-testid=lost]")!.dataset.frame) > 4);
}

async function aimAt(page: Page, x: number, y: number, face: () => Promise<void>) {
  await page.mouse.move(x + 1, y);
  await page.mouse.move(x, y);
  await face();
}

test("the lost and found paints and turns 1:1 with the mouse, with nothing explained", { tag: "@draw" }, async ({ page }) => {
  await open(page, { lock: true });
  expect(await page.evaluate(() => window.__lost.colors())).toBeGreaterThan(12);
  const yaw = async () => Number(await lost(page).getAttribute("data-yaw"));
  const before = await yaw();
  await page.evaluate(() => window.__lost.look(100, 0));
  await expect.poll(yaw).toBeCloseTo(before - 0.22, 2);
  await expect(page.getByText(/press|click|drag|WASD|crank it/i)).toHaveCount(0);
});

test("winding the crank brings the jug out from behind the booth on the turntable", { tag: "@realtime" }, async ({ page }) => {
  await open(page);
  expect((await page.evaluate(() => window.__lost.position("jug-full")))![0]).toBeLessThan(TABLE.x);
  await page.evaluate(() => window.__lost.stand(-4.1, 1.3));
  await page.waitForTimeout(500);
  const face = () => page.evaluate(() => window.__lost.face("crank"));
  await aimAt(page, 640, 400, face);
  await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "crank");
  await page.mouse.move(700, 400);
  await page.mouse.move(700, 401);
  await face();
  await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "crank");
  await page.mouse.down();
  await expect(page.getByTestId("interact")).toHaveAttribute("data-grip", "1");
  for (let y = 400; y <= 600; y += 10) await page.mouse.move(700, y);
  await page.mouse.up();
  await expect.poll(async () => Math.abs(Number(await lost(page).getAttribute("data-table")))).toBeGreaterThan(0.1);
  await aimAt(page, 640, 400, face);
  await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "crank");
  const sign = Math.sign(Number(await lost(page).getAttribute("data-table")));
  for (let i = 0; i < 30; i++) {
    await page.evaluate((s) => window.__lost.turnCrank(s * 0.35), sign);
    await page.waitForTimeout(60);
  }
  await expect.poll(async () => (await page.evaluate(() => window.__lost.position("jug-full")))![0], { timeout: 8_000 }).toBeGreaterThan(TABLE.x + 1);
});

test("a full jug outweighs an hour, but pour it down to about half and the case of lost time opens", async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.__lost.onPan("jug-full"));
  await expect.poll(async () => Number(await lost(page).getAttribute("data-tilt"))).toBeGreaterThan(0.1);
  await page.waitForTimeout(1800);
  await expect(lost(page)).toHaveAttribute("data-open", "false");
  await page.evaluate(() => window.__lost.setFill("jug-full", 0.53));
  await expect(lost(page)).toHaveAttribute("data-open", "true", { timeout: 6_000 });
  await page.evaluate(() => window.__lost.move("jug-full", 4, 0.3, -5));
  await page.evaluate(() => window.__lost.stand(6.5, -5.4));
  await page.waitForTimeout(1500);
  await aimAt(page, 640, 400, () => page.evaluate(() => window.__lost.face("time")));
  await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "time");
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /lost-time/);
});

test("throwing a sock past the end of the universe sends it back down the chute", { tag: "@realtime" }, async ({ page }) => {
  await open(page);
  await page.evaluate((z) => {
    window.__lost.stand(0, z + 1.4);
    window.__lost.move("sock", 0, 0.12, z + 2.4);
  }, END_Z);
  await page.waitForTimeout(600);
  await aimAt(page, 640, 400, () => page.evaluate(() => window.__lost.face("sock")));
  await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "sock");
  await page.mouse.down();
  await page.mouse.up();
  await expect(lost(page)).toHaveAttribute("data-held", "sock");
  await page.evaluate((z) => window.__lost.facePoint(0, 3, z - 20), END_Z);
  await page.waitForTimeout(200);
  await page.mouse.down();
  await page.mouse.up();
  await expect(lost(page)).toHaveAttribute("data-held", "");
  await expect(lost(page)).toHaveAttribute("data-returned", "1", { timeout: 10_000 });
  expect(await page.evaluate(() => window.__pocket.found("lost-returned"))).toBe(true);
  await expect.poll(async () => (await page.evaluate(() => window.__lost.position("sock")))![1], { timeout: 6_000 }).toBeLessThan(1);
  const [x, , z] = (await page.evaluate(() => window.__lost.position("sock")))!;
  expect(Math.hypot(x - 9.5, z - 7.5)).toBeLessThan(1.2);
});

for (const c of [
  { item: "desk-star", unlock: "lost-bigger", what: "a homemade star hung past the end pushes the end back" },
  { item: "inside-rainbow", unlock: "lost-arc", what: "a pocket rainbow let go past the end stands over the void" },
]) {
  test(c.what, async ({ page }) => {
    await open(page, { pocket: { v: 1, items: [c.item], found: [c.item], held: c.item } });
    await page.evaluate((z) => {
      window.__lost.stand(2, z + 1.5);
      window.__lost.facePoint(2, 3, z - 20);
    }, END_Z);
    await expect(lost(page)).toHaveAttribute("data-edge", "true");
    await page.evaluate((id) => window.__pocket.hold(id), c.item);
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(() => page.evaluate((id) => window.__pocket.found(id), c.unlock), { timeout: 6_000 }).toBe(true);
    if (c.unlock === "lost-bigger") await expect.poll(async () => Number(await lost(page).getAttribute("data-void"))).toBeLessThan(-300);
  });
}

async function returnedTo(page: Page, path: string) {
  await page.waitForURL((u) => u.pathname === path, { timeout: 10_000 });
  await expect(page.getByTestId("not-found")).toBeVisible();
  await expect(page.getByTestId("not-found").locator("code")).toHaveText(path);
  await expect(page.getByTestId("not-found-tag")).toBeVisible();
  await expect(page.getByTestId("handoff-overlay")).toHaveCount(0);
  expect(await page.evaluate(() => (history.state as { handoff?: unknown } | null)?.handoff ?? null)).toBeNull();
}

test("stepping off the end of the universe with no sender returns you to the unclaimed shelf of space", async ({ page }) => {
  await open(page);
  await page.evaluate((z) => window.__lost.stand(0, z - 0.8, 0.4), END_Z);
  await returnedTo(page, "/unclaimed");
});

test("the claim tag on a 404 sends you down the JUST IN chute, and falling off the depot returns you to the page you lost", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => {
    Element.prototype.requestPointerLock = () => Promise.reject(new Error("the mouse stays free in this test"));
  });
  await page.goto("/nope");
  await page.getByTestId("not-found-tag").click();
  await page.waitForURL("**/lost", { timeout: 10_000 });
  await expect(lost(page)).toHaveAttribute("data-ready", "1");
  const start = await page.evaluate(() => window.__lost.feet());
  expect(start[1]).toBeGreaterThan(3);
  expect(Math.hypot(start[0] - 9.5, start[2] - 7.5)).toBeLessThan(0.3);
  await expect.poll(async () => (await page.evaluate(() => window.__lost.feet()))[1], { timeout: 6_000 }).toBeLessThan(0.1);
  const binned = await page.evaluate(() => window.__lost.feet());
  expect(Math.abs(binned[0] - 9.5)).toBeLessThan(0.85);
  expect(Math.abs(binned[2] - 7.5)).toBeLessThan(0.85);
  await page.evaluate(() => window.__lost.stand(12.6, 7.5));
  await page.evaluate(() => window.__lost.facePoint(20, 1.6, 7.5));
  await page.keyboard.down("KeyW");
  await returnedTo(page, "/nope");
  await page.keyboard.up("KeyW");
});

test("leaving the lost and found stops its frames and frees the GPU and audio", async ({ page }) => {
  await open(page);
  await page.mouse.down();
  await page.mouse.up();
  await page.evaluate(() => (window.__lostCanvas = document.querySelector<HTMLCanvasElement>("[data-testid=lost-canvas]")!));
  await markWorldBus(page, "__audio");
  await page.getByTestId("lost-home").click();
  await expect(page).toHaveURL(/\/$/);
  const frames = await page.evaluate(() => window.__lostFrames);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__lostFrames)).toBe(frames);
  expect(await page.evaluate(() => window.__audio.length)).toBeGreaterThan(0);
  await expect.poll(() => audioReleased(page, "__audio")).toBe(true);
  expect(await page.evaluate(() => window.__lostCanvas.getContext("webgl2")!.isContextLost())).toBe(true);
  expect(await page.evaluate(() => "__lost" in window)).toBe(false);
});
