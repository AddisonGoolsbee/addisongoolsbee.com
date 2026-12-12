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
  lampAim(yaw: number, pitch: number): void;
  shutter(open: boolean): void;
  bridge(): { bearing: number; centers: V[] };
  lastRock(): V;
  lens(): V;
  knob(): V;
  door(): V;
  pebble(): V;
  shelf(): V;
  eye(): V;
  answer(): V;
  putJug(name: string, x: number, y: number, z: number): void;
};

declare global {
  interface Window {
    __pocket: { found(id: string): boolean; items(): string[] };
  }
}

const root = (page: Page) => page.getByTestId("lighthouse");
const hover = (page: Page) => page.getByTestId("interact");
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
  await page.goto("/lighthouse");
  await expect(root(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  await page.waitForFunction(() => Number(document.querySelector<HTMLElement>("[data-testid=lighthouse]")!.dataset.frame) > 3);
}

const probe = <T>(page: Page, fn: (p: Probe, arg: unknown) => T, arg?: unknown) => page.evaluate(([f, a]) => new Function("p", "a", `return (${f})(p, a)`)((window as unknown as { __lighthouse: Probe }).__lighthouse, a) as T, [fn.toString(), arg] as const);

async function aimAt(page: Page, stand: V, at: V, id: string) {
  await page.mouse.move(640, 400);
  await probe(page, (p, a) => {
    const [s, t] = a as [V, V];
    p.stand(...s);
    p.facePoint(...t);
  }, [stand, at]);
  await page.waitForTimeout(150);
  await probe(page, (p, a) => p.facePoint(...(a as V)), at);
  await page.mouse.move(641, 400);
  await page.mouse.move(640, 400);
  await expect(hover(page)).toHaveAttribute("data-hover", id);
}

async function drag(page: Page, dx: number, dy: number) {
  await page.mouse.down();
  await expect(hover(page)).toHaveAttribute("data-grip", "1");
  for (let i = 1; i <= 16; i++) await page.mouse.move(640 + (dx * i) / 16, 400 + (dy * i) / 16);
  await page.mouse.up();
}

const lampStand = (angle: number, r = 1.75): V => [Math.sin(angle * DEG) * r, 4.65, Math.cos(angle * DEG) * r];

test("arrives on the jetty facing a dark lighthouse, paints, and turns 1:1", async ({ page }) => {
  await open(page);
  await expect(root(page)).toHaveAttribute("data-area", "jetty");
  await expect(root(page)).toHaveAttribute("data-light", "dark");
  expect(await probe(page, (p) => p.colors())).toBeGreaterThan(10);
  const yaw = async () => Number(await root(page).getAttribute("data-yaw"));
  const before = await yaw();
  await probe(page, (p) => p.look(100, 0));
  await expect.poll(yaw).toBeCloseTo(before - 0.22, 2);
  await expect(page.getByText(/press|click|walk up/i)).toHaveCount(0);
});

test("pulling the shutter lever down lights the beam, and the brass ring swings it round and coasts", async ({ page }) => {
  await open(page);
  const knob = await probe(page, (p) => p.knob());
  await aimAt(page, lampStand(150, 1.7), knob, "shutter-lever");
  await drag(page, 0, 260);
  await expect(root(page)).toHaveAttribute("data-shutter", "1");
  await expect(root(page)).toHaveAttribute("data-light", "white");

  const ring: V = [Math.sin(100 * DEG) * 0.72, 5.56, Math.cos(100 * DEG) * 0.72];
  await aimAt(page, lampStand(100, 1.6), ring, "lamp-ring");
  const yaw0 = Number(await root(page).getAttribute("data-lamp-yaw"));
  await drag(page, 360, 0);
  const yaw1 = Number(await root(page).getAttribute("data-lamp-yaw"));
  expect(Math.abs(yaw1 - yaw0)).toBeGreaterThan(0.2);
});

test("the stepping stones exist only inside the beam: stand on one, swing the lamp away, and fall", async ({ page }) => {
  await open(page);
  await probe(page, (p) => {
    p.shutter(true);
    p.lampAim(150, -22);
  });
  await expect(root(page)).toHaveAttribute("data-solid", "9");
  const stone = (await probe(page, (p) => p.bridge().centers[4])) as V;
  await probe(page, (p, s) => p.stand((s as V)[0], (s as V)[1] + 0.2, (s as V)[2]), stone);
  await expect(root(page)).toHaveAttribute("data-grounded", "true");
  await page.waitForTimeout(300);
  expect((await probe(page, (p) => p.feet()))[1]).toBeGreaterThan(stone[1]);
  await probe(page, (p) => p.lampAim(40, -22));
  await expect(root(page)).toHaveAttribute("data-solid", "0");
  await expect.poll(async () => (await probe(page, (p) => p.feet()))[1]).toBeLessThan(stone[1] - 2);
});

test("the pebble on the last rock goes in the pocket", async ({ page }) => {
  await open(page);
  const pebble = await probe(page, (p) => p.pebble());
  await aimAt(page, [pebble[0] - 1.1, pebble[1] + 0.05, pebble[2] + 0.4], pebble, "edge-pebble");
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /lighthouse-edge/);
});

test("a full jug in front of the lens turns the light to sea, and the sea light finds an eye", async ({ page }) => {
  await open(page);
  await probe(page, (p) => {
    p.shutter(true);
    p.lampAim(0, -15);
  });
  await page.waitForTimeout(300);
  const shelf = await probe(page, (p) => p.shelf());
  await probe(page, (p, s) => p.putJug("jug-door-0", (s as V)[0], (s as V)[1] + 0.3, (s as V)[2]), shelf);
  await expect(root(page)).toHaveAttribute("data-light", "sea");
  await page.evaluate(() => {
    const p = window.__lighthouse!;
    let yaw = 0;
    let pitch = -15;
    const follow = () => {
      if (!window.__lighthouse) return;
      const e = p.eye();
      const l = p.lens();
      const d = [e[0] - l[0], e[1] - l[1], e[2] - l[2]];
      const ty = (Math.atan2(d[0], d[2]) * 180) / Math.PI;
      const tp = (Math.atan2(d[1], Math.hypot(d[0], d[2])) * 180) / Math.PI;
      const dy = ((((ty - yaw) % 360) + 540) % 360) - 180;
      yaw += Math.max(-2, Math.min(2, dy));
      pitch += Math.max(-1, Math.min(1, tp - pitch));
      p.lampAim(yaw, pitch);
      requestAnimationFrame(follow);
    };
    follow();
  });
  await expect.poll(() => page.evaluate(() => window.__pocket.found("lighthouse-leviathan")), { timeout: 25_000 }).toBe(true);
  await expect(root(page)).toHaveAttribute("data-light", "sea");
});

test("Bottled Lamplight held at the lamp turns the beam gold, and far out something answers", async ({ page }) => {
  await open(page, { items: ["lamplight"], found: ["lamplight"], held: "lamplight" });
  await probe(page, (p) => p.shutter(true));
  const ring: V = [Math.sin(100 * DEG) * 0.72, 5.56, Math.cos(100 * DEG) * 0.72];
  await aimAt(page, lampStand(100, 1.6), ring, "lamp-ring");
  await page.mouse.down();
  await page.mouse.up();
  await expect(root(page)).toHaveAttribute("data-light", "gold", { timeout: 5_000 });
  await probe(page, (p) => {
    const a = p.answer();
    const l = p.lens();
    p.lampAim((Math.atan2(a[0] - l[0], a[2] - l[2]) * 180) / Math.PI, 1);
  });
  await expect.poll(() => page.evaluate(() => window.__pocket.found("lighthouse-answer")), { timeout: 12_000 }).toBe(true);
});

test("the Last Reel at the lamp projects a film onto the dark", async ({ page }) => {
  await open(page, { items: ["drivein-reel"], found: ["drivein-reel"], held: "drivein-reel" });
  await probe(page, (p) => p.shutter(true));
  const ring: V = [Math.sin(100 * DEG) * 0.72, 5.56, Math.cos(100 * DEG) * 0.72];
  await aimAt(page, lampStand(100, 1.6), ring, "lamp-ring");
  await page.mouse.down();
  await page.mouse.up();
  await expect(root(page)).toHaveAttribute("data-film", "1", { timeout: 5_000 });
  expect(await page.evaluate(() => window.__pocket.found("lighthouse-cinema"))).toBe(true);
});

test("the little door on the back of the tower opens onto home, and nothing keeps running", async ({ page }) => {
  await open(page);
  const door = await probe(page, (p) => p.door());
  await aimAt(page, [door[0] - 0.5, 0.05, door[2] - 1.6], [door[0] - 0.3, 1.1, door[2]], "back-door");
  await page.mouse.down();
  for (let i = 1; i <= 24; i++) await page.mouse.move(640, 400 + i * 16);
  await page.mouse.up();
  await expect.poll(async () => Number(await root(page).getAttribute("data-door"))).toBeLessThan(-0.8);
  await probe(page, (p) => p.press("KeyW", true));
  await expect(page).toHaveURL(/\/$/, { timeout: 8_000 });
  await expect(root(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.__lighthouse)).toBeUndefined();
});
