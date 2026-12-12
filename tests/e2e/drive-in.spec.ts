import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";

type V = [number, number, number];
type Probe = {
  look(dx: number, dy: number): void;
  press(code: string, down: boolean): void;
  stand(x: number, y: number, z: number): void;
  facePoint(x: number, y: number, z: number): void;
  feet(): V;
  colors(): number;
  ghost(): V | null;
  setDelay(d: number): void;
  time(): number;
  phase(): number;
  vent(i: number): V;
  crank(): V;
  crankCenter(): V;
  screen(x: number, y: number, z: number): { x: number; y: number };
  wheel(): V;
  reel(): V;
  screenCenter(): V;
  putJug(name: string, x: number, y: number, z: number): void;
  jug(name: string): { at: V; fill: number } | null;
};

type PocketHook = { combine(a: string, b: string): unknown; found(id: string): boolean; hold(id: string | null): void };

declare global {
  interface Window {
    __pocket: PocketHook;
  }
}

const root = (page: Page) => page.getByTestId("drive-in");
const hover = (page: Page) => page.getByTestId("interact");
const num = async (page: Page, name: string) => Number(await root(page).getAttribute(`data-${name}`));
const DEG = Math.PI / 180;

async function open(page: Page, pocket?: { items: string[]; found: string[]; held: string | null }) {
  await page.addInitScript(() => {
    Element.prototype.requestPointerLock = () => Promise.reject(new Error("the mouse stays free in this test"));
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await page.evaluate((p) => {
    localStorage.clear();
    if (p) localStorage.setItem("pocket", JSON.stringify({ v: 1, ...p }));
  }, pocket);
  await page.mouse.move(640, 400);
  await page.goto("/drive-in");
  await expect(root(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  await page.waitForFunction(() => Number(document.querySelector<HTMLElement>("[data-testid=drive-in]")!.dataset.frame) > 3);
}

const probe = <T>(page: Page, fn: (p: Probe, arg: unknown) => T, arg?: unknown) => page.evaluate(([f, a]) => new Function("p", "a", `return (${f})(p, a)`)((window as unknown as { __drivein: Probe }).__drivein, a) as T, [fn.toString(), arg] as const);

async function aim(page: Page, stand: V, target: (p: Probe) => V, id: string) {
  await page.mouse.move(640, 400);
  await probe(page, (p, s) => p.stand(...(s as V)), stand);
  await page.waitForTimeout(200);
  const at = await probe(page, target);
  await probe(page, (p, a) => p.facePoint(...(a as V)), at);
  await page.mouse.move(641, 400);
  await page.mouse.move(640, 400);
  await expect(hover(page)).toHaveAttribute("data-hover", id);
}

async function drag(page: Page, dx: number, dy: number, steps = 20) {
  await page.mouse.down();
  await expect(hover(page)).toHaveAttribute("data-grip", "1");
  for (let i = 1; i <= steps; i++) await page.mouse.move(640 + (dx * i) / steps, 400 + (dy * i) / steps);
  await page.mouse.up();
}

const near = (a: V | null, b: V, r: number) => !!a && Math.hypot(a[0] - b[0], a[2] - b[2]) < r;

async function waitForVent(page: Page, i: number) {
  await expect.poll(async () => (await root(page).getAttribute("data-vents"))!.split(",")[i], { timeout: 9_000, intervals: [50] }).toBe("1");
}

test("arrives at the back of a drive-in on a comet, paints, and turns 1:1", async ({ page }) => {
  await open(page);
  await expect(root(page)).toHaveAttribute("data-area", "lot");
  expect(await probe(page, (p) => p.colors())).toBeGreaterThan(10);
  const yaw = async () => Number(await root(page).getAttribute("data-yaw"));
  const before = await yaw();
  await probe(page, (p) => p.look(100, 0));
  await expect.poll(yaw).toBeCloseTo(before - 0.22, 2);
  await expect(page.getByText(/press|click|drag|crank the/i)).toHaveCount(0);
});

test("the screen shows you where you were four seconds ago", async ({ page }) => {
  await open(page);
  const a: V = [6, 0.02, 0];
  const b: V = [-6, 0.02, 2];
  await probe(page, (p, s) => p.stand(...(s as V)), a);
  await expect.poll(() => probe(page, (p) => p.ghost()), { timeout: 8_000 }).not.toBeNull();
  await expect.poll(async () => near(await probe(page, (p) => p.ghost()), a, 0.5), { timeout: 8_000 }).toBe(true);
  await probe(page, (p, s) => p.stand(...(s as V)), b);
  await page.waitForTimeout(1500);
  expect(near(await probe(page, (p) => p.ghost()), a, 0.5)).toBe(true);
  await expect.poll(async () => near(await probe(page, (p) => p.ghost()), b, 0.5), { timeout: 6_000 }).toBe(true);
});

test("winding the projector crank back past your arrival shows who was here before you", async ({ page }) => {
  await open(page);
  for (let i = 0; i < 8 && (await root(page).getAttribute("data-film")) !== "before"; i++) {
    await aim(page, [0.75, 0.02, 11.3], (p) => p.crank(), "reel-crank");
    const c = await probe(page, (p) => p.screen(...p.crankCenter()));
    const a0 = Math.atan2(400 - c.y, 640 - c.x);
    const r = Math.hypot(400 - c.y, 640 - c.x);
    await page.mouse.down();
    for (let k = 1; k <= 24; k++) {
      const a = a0 + (k / 24) * Math.PI * 0.9;
      await page.mouse.move(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r);
    }
    await page.mouse.up();
  }
  await expect(root(page)).toHaveAttribute("data-film", "before");
  expect(await num(page, "delay")).toBeGreaterThan(10);
  await expect.poll(() => page.evaluate(() => window.__pocket.found("drivein-before"))).toBe(true);
});

test("the near vent blows an empty jug away, and a full one plugs it", async ({ page }) => {
  await open(page);
  const vent = await probe(page, (p) => p.vent(0));
  await probe(page, (p, v) => p.putJug("jug-vent", (v as V)[0], 0.3, (v as V)[2]), vent);
  await waitForVent(page, 0);
  await expect.poll(async () => (await probe(page, (p) => p.jug("jug-vent")))!.at[1], { timeout: 4_000 }).toBeGreaterThan(1.2);
  await probe(page, (p, v) => p.putJug("jug-snack-0", (v as V)[0], 0.3, (v as V)[2]), vent);
  await expect(root(page)).toHaveAttribute("data-plugged", "1", { timeout: 4_000 });
  await page.waitForTimeout(7_500);
  await expect(root(page)).toHaveAttribute("data-plugged", "1");
});

test("with the near vent plugged, the far vent throws you onto the catwalk above the screen", async ({ page }) => {
  await open(page);
  await probe(page, (p) => {
    const v = p.vent(0);
    p.putJug("jug-snack-0", v[0], 0.3, v[2]);
  });
  await expect(root(page)).toHaveAttribute("data-plugged", "1", { timeout: 4_000 });
  const far = await probe(page, (p) => p.vent(1));
  await probe(page, (p, v) => p.stand((v as V)[0], 0.05, (v as V)[2]), far);
  await expect(root(page)).toHaveAttribute("data-area", "catwalk", { timeout: 12_000 });
  await page.waitForTimeout(1500);
  await expect(root(page)).toHaveAttribute("data-area", "catwalk");
});

test("the Last Reel on the catwalk goes in the pocket", async ({ page }) => {
  await open(page);
  const reel = await probe(page, (p) => p.reel());
  await aim(page, [reel[0] - 1.2, reel[1], reel[2] + 0.1], (p) => p.reel(), "last-reel");
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /drivein-reel/);
});

test("winding up the gate grille lets you drive out home, and nothing keeps running", async ({ page }) => {
  await open(page);
  for (let i = 0; i < 10 && (await num(page, "lift")) < 2.2; i++) {
    const w = await probe(page, (p) => p.wheel());
    await aim(page, [w[0] - 0.4, 0.02, w[2] - 1.3], (p) => p.wheel(), "gate-wheel");
    await drag(page, 300, 0);
  }
  expect(await num(page, "lift")).toBeGreaterThan(2.1);
  await probe(page, (p) => {
    p.stand(0, 0.02, 14.2);
    p.facePoint(0, 1.6, 20);
  });
  await probe(page, (p) => p.press("KeyW", true));
  await expect(page).toHaveURL(/\/$/, { timeout: 8_000 });
  await expect(root(page)).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __drivein?: unknown }).__drivein)).toBeUndefined();
});

test("letting the Comet go here sends it home to the big one", async ({ page }) => {
  await open(page, { items: ["comet"], found: ["comet"], held: "comet" });
  await page.mouse.down();
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.__pocket.found("drivein-homecoming")), { timeout: 6_000 }).toBe(true);
});

test("standing in the far lighthouse's beam and pushing up it carries you onto the lamp gallery", async ({ page }) => {
  test.setTimeout(60_000);
  await open(page);
  const dir = [Math.sin(80 * DEG) * Math.cos(6 * DEG), Math.sin(6 * DEG), Math.cos(80 * DEG) * Math.cos(6 * DEG)];
  await probe(page, (p, a) => {
    const d = a as V;
    p.stand(14, 0.02, 9.5);
    p.facePoint(14 + d[0] * 60, 1.065 + d[1] * 60, 9.5 + d[2] * 60);
    p.press("KeyW", true);
  }, dir);
  await expect(root(page)).toHaveAttribute("data-riding", "1", { timeout: 3_000 });
  await expect(page).toHaveURL(/\/lighthouse$/, { timeout: 15_000 });
  const lamp = page.getByTestId("lighthouse");
  await expect(lamp).toHaveAttribute("data-via", "comet", { timeout: 20_000 });
  await expect(lamp).toHaveAttribute("data-shutter", "1");
  await expect(lamp).toHaveAttribute("data-riding", "", { timeout: 12_000 });
  await expect(lamp).toHaveAttribute("data-area", "lamp");
  const feet = await page.evaluate(() => (window as unknown as { __lighthouse: { feet(): V } }).__lighthouse.feet());
  expect(feet[1]).toBeGreaterThan(4.4);
  expect(Math.hypot(feet[0], feet[2])).toBeGreaterThan(2.7);
});

