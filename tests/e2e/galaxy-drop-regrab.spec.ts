import { test, expect } from "../support/fixtures";
import type { Page } from "@playwright/test";

type P = number[];
type Probe = { start(planet: string): unknown; bodies(name: string): P[]; where(p: P): { distance: number; ahead: number; right: number; above: number } };
type LookHook = { move(dx: number, dy: number): void; pitch: number };

const world = (page: Page) => page.getByTestId("galaxy-world");
const probe = <T,>(page: Page, fn: (g: Probe, arg: P) => T, arg: P = []) =>
  page.evaluate(([f, a]) => new Function("g", "a", `return (${f})(g, a)`)((window as unknown as { __galaxy: Probe }).__galaxy, a), [fn.toString(), arg] as const) as Promise<T>;
const where = (page: Page, p: P) => probe(page, (g, a) => g.where(a), p);
const turn = (page: Page, dx: number, dy: number) => page.evaluate(([x, y]) => (window as unknown as { __look: LookHook }).__look.move(x, y), [dx, dy]);
const pitch = (page: Page) => page.evaluate(() => (window as unknown as { __look: LookHook }).__look.pitch);
const label = (page: Page) => page.getByTestId("interact-label");
const flat = (w: { ahead: number; right: number }) => Math.hypot(w.ahead, w.right);

async function face(page: Page, p: P) {
  for (let i = 0; i < 8; i++) {
    const w = await where(page, p);
    const yaw = Math.atan2(w.right, w.ahead);
    if (Math.abs(yaw) < 0.03) return;
    await turn(page, yaw / 0.0022, 0);
    await page.waitForTimeout(60);
  }
}

async function step(page: Page, key: string, ms: number) {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
}

async function walkTo(page: Page, p: P, within: number) {
  for (let i = 0; i < 300; i++) {
    if (flat(await where(page, p)) < within) break;
    await face(page, p);
    await step(page, "KeyW", 60);
  }
}

async function lookAt(page: Page, p: P) {
  await face(page, p);
  for (let i = 0; i < 8; i++) {
    const w = await where(page, p);
    const want = Math.atan2(w.above - 1.62, flat(w));
    const now = await pitch(page);
    if (Math.abs(now - want) < 0.01) return;
    await turn(page, 0, (now - want) / 0.0022);
    await page.waitForTimeout(60);
  }
}

async function click(page: Page) {
  await page.mouse.down();
  await page.waitForTimeout(60);
  await page.mouse.up();
}

const shown = async (page: Page) => (await label(page).textContent()) === "Tiny planet" && (await label(page).evaluate((e) => getComputedStyle(e).opacity)) === "1";

async function nearest(page: Page) {
  let best: { at: P; d: number } | null = null;
  for (const at of await probe(page, (g) => g.bodies("tiny-planet"))) {
    const d = (await where(page, at)).distance;
    if (!best || d < best.d) best = { at, d };
  }
  return best!.at;
}

test("a tiny planet dropped with Q picks up again with a click once its name shows", async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.removeItem("galaxy:v1");
    sessionStorage.removeItem("galaxy:here");
  });
  await page.goto("/galaxy");
  await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
  await page.mouse.move(640, 400);
  await page.keyboard.press("KeyS");
  await page.waitForFunction(() => !!document.pointerLockElement);
  await probe(page, (g) => g.start("tick"));
  await page.waitForTimeout(800);
  const home = (await page.evaluate(async () => {
    const m = await import(/* @vite-ignore */ "/src/worlds/galaxy/planets/tick.ts");
    const s = m.TOWER.tiny[2];
    return s.at.clone().addScaledVector(s.up, 0.32).toArray();
  })) as P;

  await expect(async () => {
    await walkTo(page, home, 2);
    await lookAt(page, home);
    expect(await shown(page)).toBe(true);
  }).toPass({ timeout: 30_000 });
  await click(page);
  await expect(world(page)).toHaveAttribute("data-held", "tiny-planet");
  await page.waitForTimeout(300);
  await page.keyboard.press("KeyQ");
  await expect(world(page)).toHaveAttribute("data-held", "");
  await page.waitForTimeout(2500);

  const ball = await nearest(page);
  for (let i = 0; i < 60 && flat(await where(page, ball)) < 3.8; i++) {
    await face(page, ball);
    await step(page, "KeyS", 60);
  }
  await page.waitForTimeout(500);
  let named = false;
  for (let i = 0; i < 80 && !named; i++) {
    const at = await nearest(page);
    await lookAt(page, at);
    await page.waitForTimeout(150);
    named = await shown(page);
    if (!named) await step(page, "KeyW", 40);
  }
  expect(named).toBe(true);
  await click(page);
  await expect(world(page)).toHaveAttribute("data-held", "tiny-planet");
});
