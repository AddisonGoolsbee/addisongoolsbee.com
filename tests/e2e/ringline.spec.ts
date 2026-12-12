import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";

type V = [number, number, number];
type Probe = {
  look(dx: number, dy: number): void;
  press(code: string, down: boolean): void;
  stand(x: number, y: number, z: number, ux?: number, uy?: number, uz?: number): void;
  facePoint(x: number, y: number, z: number): void;
  feet(): V;
  colors(): number;
  stations(): { lon: number; up: V; center: V }[];
  station(i: number, x: number, y: number, z: number): V;
  train(): { theta: number; speed: number; tank: number; dir: number };
  car(name: string, x: number, y: number, z: number): V;
  carUp(name: string): V;
  knob(): V;
  handle(): V;
  seat(): V;
  putJug(name: string, x: number, y: number, z: number): void;
  jug(name: string): { at: V; fill: number } | null;
  fill(v: number): void;
  throttle(v: number): void;
  dial(i: number): V;
  setDial(i: number, glyph: string): void;
  ticket(): V;
  turnstile(): V;
};

declare global {
  interface Window {
    __pocket: { found(id: string): boolean; items(): string[] };
  }
}

const root = (page: Page) => page.getByTestId("ringline");
const hover = (page: Page) => page.getByTestId("interact");
const num = async (page: Page, name: string) => Number(await root(page).getAttribute(`data-${name}`));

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
  await page.goto("/ringline");
  await expect(root(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  await page.waitForFunction(() => Number(document.querySelector<HTMLElement>("[data-testid=ringline]")!.dataset.frame) > 3);
}

const probe = <T>(page: Page, fn: (p: Probe, arg: unknown) => T, arg?: unknown) => page.evaluate(([f, a]) => new Function("p", "a", `return (${f})(p, a)`)((window as unknown as { __ringline: Probe }).__ringline, a) as T, [fn.toString(), arg] as const);

async function aim(page: Page, stand: (p: Probe) => void, target: (p: Probe) => V, id: string) {
  await page.mouse.move(640, 400);
  await probe(page, stand);
  await page.waitForTimeout(200);
  const at = await probe(page, target);
  await probe(page, (p, a) => p.facePoint(...(a as V)), at);
  await page.mouse.move(641, 400);
  await page.mouse.move(640, 400);
  await expect(hover(page)).toHaveAttribute("data-hover", id);
}

async function drag(page: Page, dx: number, dy: number, steps = 16) {
  await page.mouse.down();
  await expect(hover(page)).toHaveAttribute("data-grip", "1");
  for (let i = 1; i <= steps; i++) await page.mouse.move(640 + (dx * i) / steps, 400 + (dy * i) / steps);
  await page.mouse.up();
}

async function strokes(page: Page, stand: (p: Probe) => void, target: (p: Probe) => V, id: string, dx: number, dy: number, done: () => Promise<boolean>) {
  for (let i = 0; i < 5 && !(await done()); i++) {
    await aim(page, stand, target, id);
    await drag(page, dx, dy, 20);
    await page.waitForTimeout(150);
  }
  expect(await done()).toBe(true);
}

const intoCab = (p: Probe) => {
  const at = p.car("loco", -0.2, 0.15, -1.05);
  p.stand(...at, ...p.carUp("loco"));
};

test("arrives on the water platform beside a dry train, paints, and turns 1:1", async ({ page }) => {
  await open(page);
  await expect(root(page)).toHaveAttribute("data-area", "station-0");
  await expect(root(page)).toHaveAttribute("data-tank", "0");
  expect(await probe(page, (p) => p.colors())).toBeGreaterThan(10);
  const yaw = async () => Number(await root(page).getAttribute("data-yaw"));
  const before = await yaw();
  await probe(page, (p) => p.look(100, 0));
  await expect.poll(yaw).toBeCloseTo(before - 0.22, 2);
  await expect(page.getByText(/press|click|drag|turn the/i)).toHaveCount(0);
});

test("a jug set in the tender's cradle and tipped by its handle fills the tank", async ({ page }) => {
  await open(page);
  await probe(page, (p) => {
    const s = p.seat();
    const up = p.carUp("tender");
    p.putJug("jug-0", s[0] + up[0] * 0.3, s[1] + up[1] * 0.3, s[2] + up[2] * 0.3);
  });
  await page.waitForTimeout(800);
  await strokes(
    page,
    (p) => {
      const s = p.station(0, 0.35, 0.17, 0.5);
      p.stand(...s, ...p.stations()[0].up);
    },
    (p) => p.handle(),
    "tip-handle",
    0,
    -300,
    async () => (await num(page, "tip")) > 1.5,
  );
  await expect.poll(() => num(page, "tank"), { timeout: 15_000 }).toBeGreaterThan(0.4);
  expect((await probe(page, (p) => p.jug("jug-0")))!.fill).toBeLessThan(0.6);
});

test("the regulator does nothing while the tender is dry", async ({ page }) => {
  await open(page);
  await strokes(page, intoCab, (p) => p.knob(), "throttle", 0, -340, async () => (await num(page, "throttle")) > 0.5);
  await page.waitForTimeout(1200);
  expect(await num(page, "speed")).toBe(0);
});

test("with water aboard the regulator drives the train round the rock and you ride along", async ({ page }) => {
  await open(page);
  await probe(page, (p) => p.fill(1.5));
  await strokes(page, intoCab, (p) => p.knob(), "throttle", 0, -340, async () => (await num(page, "throttle")) > 0.5);
  await expect.poll(() => num(page, "speed"), { timeout: 8_000 }).toBeGreaterThan(2);
  await expect(root(page)).toHaveAttribute("data-cab", "1");
  await expect(root(page)).toHaveAttribute("data-on", "1");
  await expect.poll(() => num(page, "angle"), { timeout: 10_000 }).toBeGreaterThan(40);
  await expect(root(page)).toHaveAttribute("data-cab", "1");
});

test("the suitcase dials open on comet, jug, moon and hold a loop ticket", async ({ page }) => {
  await open(page);
  await probe(page, (p) => {
    p.setDial(0, "comet");
    p.setDial(1, "jug");
    p.setDial(2, "moon");
  });
  await aim(
    page,
    (p) => {
      const s = p.station(1, 0.75, 0.17, 1.3);
      p.stand(...s, ...p.stations()[1].up);
    },
    (p) => p.dial(2),
    "dial-2",
  );
  await drag(page, 0, 6, 3);
  await expect.poll(() => num(page, "lid"), { timeout: 5_000 }).toBeGreaterThan(0.9);
  await aim(
    page,
    (p) => {
      const s = p.station(1, 0.6, 0.17, 1.3);
      p.stand(...s, ...p.stations()[1].up);
    },
    (p) => p.ticket(),
    "loop-ticket",
  );
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /ringline-ticket/);
});

test("the Running Watch used in the cab sends the train backwards", async ({ page }) => {
  await open(page, { items: ["running-watch"], found: ["running-watch"], held: "running-watch" });
  await probe(page, intoCab);
  await probe(page, (p) => p.fill(2));
  await expect(root(page)).toHaveAttribute("data-cab", "1");
  await page.mouse.down();
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.__pocket.found("ringline-backwards")), { timeout: 5_000 }).toBe(true);
  expect((await probe(page, (p) => p.train())).dir).toBe(-1);
  const theta0 = (await probe(page, (p) => p.train())).theta;
  await probe(page, (p) => p.throttle(1));
  await expect.poll(async () => (await probe(page, (p) => p.train())).theta, { timeout: 8_000 }).toBeLessThan(theta0 - 0.3);
});

test("jumping off and beating the train across the rock to the next platform is a shortcut", async ({ page }) => {
  await open(page);
  await probe(page, intoCab);
  await probe(page, (p) => {
    p.fill(3);
    p.throttle(1);
  });
  await expect(root(page)).toHaveAttribute("data-on", "1");
  await expect.poll(() => num(page, "speed"), { timeout: 8_000 }).toBeGreaterThan(3.5);
  const theta0 = (await probe(page, (p) => p.train())).theta;
  await probe(page, (p) => {
    const s = p.station(1, 0.3, 0.17, 0);
    p.stand(...s, ...p.stations()[1].up);
  });
  await expect(root(page)).toHaveAttribute("data-on", "0");
  await expect.poll(async () => (await probe(page, (p) => p.train())).theta, { timeout: 10_000 }).toBeGreaterThan(theta0 + 1.75);
  await probe(page, intoCab);
  await expect.poll(() => page.evaluate(() => window.__pocket.found("ringline-shortcut")), { timeout: 5_000 }).toBe(true);
});

test("the Ticket to the Edge punched in the cab takes the train off the loop to the lighthouse", async ({ page }) => {
  await open(page, { items: ["ringline-edge-ticket"], found: ["ringline-edge-ticket"], held: "ringline-edge-ticket" });
  await probe(page, intoCab);
  await expect(root(page)).toHaveAttribute("data-cab", "1");
  await page.mouse.down();
  await page.mouse.up();
  await expect(root(page)).toHaveAttribute("data-leaving", "1", { timeout: 4_000 });
  await expect(page).toHaveURL(/\/lighthouse$/, { timeout: 10_000 });
  expect(await page.evaluate(() => window.__pocket.found("ringline-last-stop"))).toBe(true);
});

test("pushing through the turnstile goes home, and nothing keeps running", async ({ page }) => {
  await open(page);
  await aim(
    page,
    (p) => {
      const s = p.station(0, 0.05, 0.17, -1.0);
      p.stand(...s, ...p.stations()[0].up);
    },
    (p) => p.turnstile(),
    "turnstile",
  );
  await drag(page, 0, -330, 24);
  await expect(page).toHaveURL(/\/$/, { timeout: 8_000 });
  await expect(root(page)).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __ringline?: unknown }).__ringline)).toBeUndefined();
});
