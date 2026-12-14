import { test, expect, ALL_KEYS } from "../support/fixtures";
import type { Page } from "@playwright/test";

type Point = [number, number, number];
type Finds = { open: boolean; angle: number; rattles: number; leaf: Point; star: Point; tag: Point };
interface Probe {
  face(p: Point): void;
  stand(p: Point, toward: Point): void;
  loose(kind: "rock" | "jug", i: number): Point;
  loft(): { arrive: Point; end: Point; up: Point };
  finds(): Finds;
  moonlet(): Point;
}

const world = (page: Page) => page.getByTestId("moon-world");
const stat = (page: Page, key: string) => world(page).getAttribute(`data-${key}`);
const probe = <T>(page: Page, fn: (m: Probe, arg: T) => unknown, arg?: T) =>
  page.evaluate(([src, a]) => new Function("m", "a", `return (${src})(m, a)`)((window as unknown as { __moon: Probe }).__moon, a), [fn.toString(), arg] as const);
const found = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("pocket") ?? "{}").found ?? []) as string[]);
const items = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("pocket") ?? "{}").items ?? []) as string[]);
const centre = (page: Page) => [page.viewportSize()!.width / 2, page.viewportSize()!.height / 2] as const;
const add = (p: Point, q: number[], k = 1) => p.map((c, i) => c + q[i] * k) as Point;
const unit = (p: number[]) => {
  const n = Math.hypot(...p);
  return p.map((c) => c / n) as Point;
};

async function ready(page: Page) {
  await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  await page.waitForFunction(() => !!(window as unknown as { __moon?: unknown }).__moon);
  await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
}

async function arriveLoft(page: Page) {
  await page.goto("/");
  await page.evaluate(() => {
    const h = { edge: "stage-door", offset: [0, 0, 0], yaw: 0, pitch: 0, velocity: [0, 0, 0] };
    history.pushState({ handoff: h }, "", "/moon");
    dispatchEvent(new PopStateEvent("popstate", { state: { handoff: h } }));
  });
  await ready(page);
  await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
}

async function loftFromMoon(page: Page) {
  await arriveLoft(page);
  const { arrive } = (await probe(page, (m) => m.loft())) as { arrive: Point };
  await page.evaluate((p) => sessionStorage.setItem("moon:here", JSON.stringify([...p, 0, 0, 1, -0.3, 0])), arrive);
  await page.goto("/moon");
  await ready(page);
  await expect(world(page)).toHaveAttribute("data-place", "loft");
  await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
}

async function capture(page: Page) {
  if (await page.evaluate(() => !!document.pointerLockElement)) return;
  await page.mouse.click(...centre(page));
  await page.waitForFunction(() => (window as unknown as { __look: { locked: boolean } }).__look.locked);
}

async function aimAt(page: Page, p: Point, hover: string) {
  await capture(page);
  await probe(page, (m, q: Point) => m.face(q), p);
  await page.mouse.move(...centre(page));
  await expect(world(page)).toHaveAttribute("data-hover", hover);
  await expect(page.getByTestId("interact-label")).toHaveCSS("opacity", "0");
}

const seed = (page: Page, pocket: string[], moon?: object) =>
  page.addInitScript(
    ([keys, pocket, moon]) => {
      if (sessionStorage.getItem("__seeded")) return;
      sessionStorage.setItem("__seeded", "1");
      localStorage.setItem("keys", JSON.stringify({ v: 1, keys }));
      localStorage.setItem("pocket", JSON.stringify({ v: 1, items: pocket, found: pocket, held: null }));
      if (moon) localStorage.setItem("moon:v1", JSON.stringify(moon));
    },
    [ALL_KEYS.filter((k: string) => k !== "backstage"), pocket, moon ?? null] as const,
  );

test.describe("moon finds", () => {
  test.use({ access: "none" });

  test("the stage door stays shut without a key and with the brass key only carried, the brass key in hand opens it, and the star inside goes in the pocket", async ({ page }) => {
    await seed(page, []);
    await loftFromMoon(page);
    const f = (await probe(page, (m) => m.finds())) as Finds;
    expect(f.open).toBe(false);
    await aimAt(page, f.leaf, "stage-door");
    await page.mouse.click(...centre(page));
    await expect.poll(async () => ((await probe(page, (m) => m.finds())) as Finds).rattles, { timeout: 2_000 }).toBe(1);
    await expect.poll(() => page.evaluate(() => (window as unknown as { __sfx: { fired: string[] } }).__sfx.fired)).toContain("locked.rattle");
    await page.waitForTimeout(1200);
    expect(((await probe(page, (m) => m.finds())) as Finds).open).toBe(false);
    await page.evaluate(() => (window as unknown as { __pocket: { give(id: string): void } }).__pocket.give("moon-key"));
    await page.mouse.click(...centre(page));
    await page.waitForTimeout(1200);
    expect(((await probe(page, (m) => m.finds())) as Finds).open).toBe(false);
    await page.evaluate(() => (window as unknown as { __pocket: { hold(id: string): void } }).__pocket.hold("moon-key"));
    await page.mouse.click(...centre(page));
    await expect.poll(async () => ((await probe(page, (m) => m.finds())) as Finds).open, { timeout: 4_000 }).toBe(true);
    expect(await items(page)).not.toContain("moon-key");
    expect(await found(page)).toContain("moon-stage-door");
    const { up } = (await probe(page, (m) => m.loft())) as { up: Point };
    const inside = add(add(f.leaf, f.star.map((c, i) => c - f.leaf[i]), 0.3), up, -1.2);
    await probe(page, (m, a: { p: Point; t: Point }) => m.stand(a.p, a.t), { p: inside, t: f.star });
    await page.waitForTimeout(300);
    await aimAt(page, f.star, "top-billing");
    await page.mouse.click(...centre(page));
    await expect.poll(() => items(page)).toContain("moon-top-billing");
    expect(page.url()).toMatch(/\/moon$/);
  });

  test("arriving from backstage you can walk back out and the padlock stays shut; from the moon side the backstage key alone does not take you through", async ({ page }) => {
    await page.addInitScript((keys) => {
      if (sessionStorage.getItem("__seeded")) return;
      sessionStorage.setItem("__seeded", "1");
      localStorage.setItem("keys", JSON.stringify({ v: 1, keys }));
    }, ALL_KEYS);
    await arriveLoft(page);
    await page.keyboard.down("KeyS");
    await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });
    await page.keyboard.up("KeyS");
    expect(await found(page)).not.toContain("moon-stage-door");
    await loftFromMoon(page);
    expect(((await probe(page, (m) => m.finds())) as Finds).open).toBe(false);
    await page.keyboard.down("KeyS");
    await page.waitForTimeout(4000);
    await page.keyboard.up("KeyS");
    expect(page.url()).toMatch(/\/moon$/);
    expect(((await probe(page, (m) => m.finds())) as Finds).open).toBe(false);
  });

  test("the back of the sign holds you up, and the price tag on it goes in the pocket", async ({ page }) => {
    await seed(page, []);
    await arriveLoft(page);
    const { tag } = (await probe(page, (m) => m.finds())) as Finds;
    const { arrive, end, up } = (await probe(page, (m) => m.loft())) as { arrive: Point; end: Point; up: Point };
    const along = unit(end.map((c, i) => c - arrive[i]));
    await probe(page, (m, a: { p: Point; t: Point }) => m.stand(a.p, a.t), { p: add(add(tag, along, -1.3), up, 0.1), t: tag });
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 5_000 });
    await page.waitForTimeout(400);
    await expect(world(page)).toHaveAttribute("data-place", "loft");
    await expect(world(page)).toHaveAttribute("data-grounded", "true");
    await aimAt(page, tag, "price-tag");
    await page.mouse.click(...centre(page));
    await expect.poll(() => items(page)).toContain("moon-price-tag");
  });

  test("landing on the little moon that goes round counts, and a flag planted on it rides along", async ({ page }) => {
    await seed(page, []);
    await page.goto("/moon");
    await ready(page);
    await page.keyboard.press("KeyA");
    await page.waitForFunction(() => (window as unknown as { __look: { locked: boolean } }).__look.locked);
    await probe(page, (m) => {
      const [x, y, z, vx, vy, vz] = m.moonlet() as unknown as number[];
      const n = Math.hypot(x, y, z);
      const top: Point = [x + (x / n) * 1.17 + vx / 30, y + (y / n) * 1.17 + vy / 30, z + (z / n) * 1.17 + vz / 30];
      m.stand(top, [top[0] + vx, top[1] + vy, top[2] + vz]);
    });
    await expect(world(page)).toHaveAttribute("data-riding", "true", { timeout: 3_000 });
    expect(await found(page)).toContain("moon-orbit-tag");
    await page.mouse.click(...centre(page));
    await expect(world(page)).toHaveAttribute("data-flag", "moonlet");
    expect(await found(page)).toContain("moon-claimed");
  });

  test("knocking a jug once every tower has rung puts a brass key in the pocket", async ({ page }) => {
    await seed(page, [], { prints: [], flag: null, pod: null, found: ["jugs"], seen: [], best: 0 });
    await page.goto("/moon");
    await ready(page);
    await page.keyboard.press("KeyA");
    const jug = (await probe(page, (m) => m.loose("jug", 5))) as Point;
    const up = unit(jug);
    const side = unit([up[1], -up[0], 0]);
    await probe(page, (m, a: { p: Point; t: Point }) => m.stand(a.p, a.t), { p: add(add(jug, side, 3), up, -0.4), t: jug });
    await page.keyboard.down("ShiftLeft");
    await page.keyboard.down("KeyW");
    await expect.poll(() => items(page), { timeout: 6_000 }).toContain("moon-key");
    await page.keyboard.up("KeyW");
    await page.keyboard.up("ShiftLeft");
    const text = await page.evaluate(() => [...(window as unknown as { __probe: { canvasText: Set<string> } }).__probe.canvasText]);
    expect(text).toContain("Jugs");
    expect(text).not.toContain("Untitled (Jugs)");
  });
});
