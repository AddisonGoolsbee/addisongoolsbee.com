import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";

type V3 = [number, number, number];
interface PlantState {
  id: number;
  g: { sp: string };
  growth: number;
  dead: number;
}
const station = (page: Page) => page.getByTestId("station");
const call = <T>(page: Page, fn: string, ...args: unknown[]) => page.evaluate(([f, a]) => (window.__station as unknown as Record<string, (...x: unknown[]) => T>)[f as string](...(a as unknown[])), [fn, args] as const);
const garden = <T>(page: Page, fn: string, ...args: unknown[]) => page.evaluate(([f, a]) => ((window.__station as unknown as { garden: Record<string, (...x: unknown[]) => T> }).garden[f as string](...(a as unknown[]))), [fn, args] as const);

async function open(page: Page, store: Record<string, string> = {}) {
  await page.goto("/");
  await page.evaluate((s) => {
    localStorage.clear();
    localStorage.setItem("station:v1", JSON.stringify({ airlock: true, pried: false, bay: false, on: ["lights"], spot: null, loose: {}, seen: true }));
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
  }, store);
  await page.goto("/station");
  await expect(station(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  await page.evaluate(() => window.__station!.skipIntro());
  await expect(station(page)).toHaveAttribute("data-mode", "play");
}

async function frames(page: Page, n: number) {
  const start = Number(await station(page).getAttribute("data-frame"));
  await expect.poll(async () => Number(await station(page).getAttribute("data-frame"))).toBeGreaterThanOrEqual(start + n);
}

async function stand(page: Page, local: V3, face: V3) {
  const at = await garden<V3>(page, "hostOf", local);
  await call(page, "place", at, 0, 0);
  await call(page, "face", await garden<V3>(page, "hostOf", face));
}

test.describe("garden", () => {
  test("a tap swings the green door on the spine open onto a greenhouse", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await open(page);
    const door = await garden<V3>(page, "hostOf", [0.25, 1.1, -0.45]);
    await call(page, "place", [door[0] - 1.6, 0, door[2]], 0, 0);
    const v = page.viewportSize()!;
    await page.mouse.move(v.width / 2, v.height / 2);
    await call(page, "face", door);
    await expect(station(page)).toHaveAttribute("data-hover", "garden-door");
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(() => garden<number>(page, "door")).toBeGreaterThan(0.3);
    await stand(page, [2.6, 0.2, -9.2], [0, 1, -20]);
    await frames(page, 10);
    expect(await garden<boolean>(page, "present")).toBe(true);
    expect(await garden<boolean>(page, "shown")).toBe(true);
    const shot = await page.getByTestId("station-canvas").screenshot();
    expect(shot.byteLength).toBeGreaterThan(20_000);
    expect(errors).toEqual([]);
  });

  test("a jug tipped over a dry bed wets the soil it lands on", async ({ page }) => {
    await open(page);
    await stand(page, [-2.2, 0.2, -10.6], [-5, 0.4, -12.4]);
    const before = await garden<number>(page, "water", -4.75, -12.25);
    expect(before).toBeLessThan(0.2);
    await garden(page, "tip", 0, [-4.75, 1.3, -12.25]);
    await expect.poll(() => garden<number>(page, "water", -4.75, -12.25), { timeout: 20_000 }).toBeGreaterThan(before + 0.05);
    expect((await garden<{ fill: number }[]>(page, "jugs"))[0].fill).toBeLessThan(1);
  });

  test("the garden keeps growing while you are away and remembers itself", async ({ page }) => {
    await open(page);
    await stand(page, [-3.0, 0.2, -21.0], [-4.2, 0.3, -23.6]);
    const first = await garden<{ born: number; plants: PlantState[] }>(page, "state");
    const fern = first.plants.find((p) => p.g.sp === "fern" && p.growth < 0.03)!;
    expect(fern).toBeTruthy();
    await garden(page, "skip", 6 * 3600_000);
    await frames(page, 20);
    const later = await garden<{ plants: PlantState[] }>(page, "state");
    expect(later.plants.find((p) => p.id === fern.id)!.growth).toBeGreaterThan(fern.growth + 0.2);
    await garden(page, "skip", 21 * 24 * 3600_000);
    await frames(page, 20);
    const weeks = await garden<{ plants: PlantState[] }>(page, "state");
    expect(weeks.plants.map((p) => `${p.id}:${p.dead}`).join()).not.toEqual(later.plants.map((p) => `${p.id}:${p.dead}`).join());
    await page.getByTestId("station-home").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(station(page)).toHaveCount(0);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("garden:v1") ?? "null"));
    expect(saved.born).toBe(first.born);
    await page.goto("/station");
    await expect(station(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    const again = await garden<{ born: number; plants: PlantState[] }>(page, "state");
    expect(again.born).toBe(first.born);
    expect(again.plants.length).toBe(weeks.plants.length);
  });
});

test("standing on the pergola roof and on the glass each leave a mark in the pocket", async ({ page }) => {
  await open(page);
  const found = () => page.evaluate(() => (window as unknown as { __pocket: { discovered(): string[] } }).__pocket.discovered());
  await stand(page, [-3.7, 2.7, -21.7], [-2.9, 2.6, -22.0]);
  await expect.poll(found).toContain("garden-nest");
  expect(await found()).not.toContain("garden-roof");
  await stand(page, [0, 8.7, -24.0], [0, 8.6, -12]);
  await expect.poll(found).toContain("garden-roof");
  const moss = (await garden<{ loose: { g: { sp: string }; y: number }[] }>(page, "state")).loose.find((l) => l.g.sp === "moss");
  expect(moss?.y).toBeGreaterThan(8);
});

test("a seed picked off the soil rides in the pocket and goes back into a bed", async ({ page }) => {
  await open(page);
  type Loose = { id: number; g: { sp: string }; x: number; y: number; z: number };
  const loose = async () => (await garden<{ loose: Loose[] }>(page, "state")).loose;
  const seed = (await loose()).find((l) => l.g.sp === "bell" && l.x < 0)!;
  const v = page.viewportSize()!;
  await stand(page, [seed.x + 1.6, 0, seed.z + 0.4], [seed.x, seed.y + 0.03, seed.z]);
  await page.mouse.move(v.width / 2, v.height / 2);
  await call(page, "face", await garden<V3>(page, "hostOf", [seed.x, seed.y + 0.03, seed.z]));
  await expect(station(page)).toHaveAttribute("data-hover", `garden-loose-${seed.id}`);
  await page.mouse.down();
  await page.mouse.up();
  const pocket = () => page.evaluate(() => (window as unknown as { __pocket: { has(id: string): boolean } }).__pocket.has("garden-seed"));
  await expect.poll(pocket).toBe(true);
  expect((await loose()).some((l) => l.id === seed.id)).toBe(false);
  const known = new Set((await loose()).map((l) => l.id));
  await page.evaluate(() => (window as unknown as { __pocket: { hold(id: string): void } }).__pocket.hold("garden-seed"));
  await call(page, "face", await garden<V3>(page, "hostOf", [-3.4, 0.42, -11.6]));
  await expect(station(page)).toHaveAttribute("data-hover", "garden-soil");
  await page.mouse.down();
  await page.mouse.up();
  await expect.poll(pocket).toBe(false);
  const planted = (await loose()).find((l) => !known.has(l.id))!;
  expect(planted.g.sp).toBe("bell");
  expect(Math.hypot(planted.x + 3.4, planted.z + 11.6)).toBeLessThan(0.3);
});

test("pulling a cane shoot snaps off a cutting", async ({ page }) => {
  await open(page);
  type P = { id: number; g: { sp: string }; shoots: number; cuts: number };
  const cane = () => garden<{ plants: P[] }>(page, "state").then((s) => s.plants.find((p) => p.g.sp === "cane")!);
  const before = await cane();
  expect(before.shoots).toBeGreaterThan(1);
  await frames(page, 5);
  const v = page.viewportSize()!;
  await page.mouse.move(v.width / 2, v.height / 2);
  let grip = -1;
  for (let i = 0; i < before.shoots && grip < 0; i++) {
    const at = (await garden<V3 | null>(page, "shoot", before.id, i))!;
    const local = await page.evaluate((p) => (window.__station as unknown as { garden: { localOf(p: V3): V3 } }).garden.localOf(p), at);
    await stand(page, [2.1, 0, local[2]], local);
    await frames(page, 3);
    await call(page, "face", at);
    await frames(page, 2);
    if ((await station(page).getAttribute("data-hover")) === `garden-shoot-${before.id}-${i}`) grip = i;
  }
  expect(grip).toBeGreaterThanOrEqual(0);
  await page.mouse.down();
  await page.evaluate(async () => {
    let y = innerHeight / 2;
    for (let i = 0; i < 16; i++) {
      y -= 14;
      dispatchEvent(new PointerEvent("pointermove", { pointerId: 1, pointerType: "mouse", isPrimary: true, clientX: innerWidth / 2, clientY: y, movementX: 0, movementY: -14 }));
      await new Promise((r) => requestAnimationFrame(r));
    }
  });
  await page.mouse.up();
  await expect.poll(async () => (await cane()).cuts).toBeGreaterThan(before.cuts + 0.9);
  expect((await cane()).shoots).toBe(before.shoots - 1);
  const cuttings = (await garden<{ loose: { kind: string }[] }>(page, "state")).loose.filter((l) => l.kind === "cutting");
  expect(cuttings.length).toBe(1);
});

test.describe("garden on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("paints the greenhouse in portrait", async ({ page }) => {
    await open(page);
    await stand(page, [2.6, 0.2, -9.2], [0, 1, -20]);
    await frames(page, 10);
    expect(await garden<boolean>(page, "present")).toBe(true);
    const shot = await page.getByTestId("station-canvas").screenshot();
    expect(shot.byteLength).toBeGreaterThan(15_000);
  });
});
