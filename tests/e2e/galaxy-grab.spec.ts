import { test, expect } from "../support/fixtures";
import type { Page } from "@playwright/test";

type P = number[];
type Probe = { start(planet: string): unknown; where(p: P): { distance: number; ahead: number; right: number; above: number }; screen(p: P): number[]; bodies(name: string): P[] };
type LookHook = { move(dx: number, dy: number): void; pitch: number };

const world = (page: Page) => page.getByTestId("galaxy-world");
const probe = <T,>(page: Page, fn: (g: Probe, arg: P) => T, arg: P = []) =>
  page.evaluate(([f, a]) => new Function("g", "a", `return (${f})(g, a)`)((window as unknown as { __galaxy: Probe }).__galaxy, a), [fn.toString(), arg] as const) as Promise<T>;
const where = (page: Page, p: P) => probe(page, (g, a) => g.where(a), p);
const turn = (page: Page, dx: number, dy: number) => page.evaluate(([x, y]) => (window as unknown as { __look: LookHook }).__look.move(x, y), [dx, dy]);
const pitch = (page: Page) => page.evaluate(() => (window as unknown as { __look: LookHook }).__look.pitch);
const label = (page: Page) => page.getByTestId("interact-label");

async function face(page: Page, p: P) {
  for (let i = 0; i < 8; i++) {
    const w = await where(page, p);
    const yaw = Math.atan2(w.right, w.ahead);
    if (Math.abs(yaw) < 0.03) return;
    await turn(page, yaw / 0.0022, 0);
    await page.waitForTimeout(60);
  }
}

async function walkTo(page: Page, p: P, within: number) {
  for (let i = 0; i < 300; i++) {
    const w = await where(page, p);
    if (Math.hypot(w.ahead, w.right) < within) break;
    await face(page, p);
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(60);
    await page.keyboard.up("KeyW");
  }
}

async function centreOn(page: Page, p: P) {
  for (let i = 0; i < 12; i++) {
    const [x, y] = await probe(page, (g, a) => g.screen(a), p);
    const [w, h] = await page.evaluate(() => [innerWidth, innerHeight]);
    const f = h / 2 / Math.tan(((w < h ? 78 : 62) * Math.PI) / 360);
    const dx = x - w / 2;
    const dy = y - h / 2;
    if (Math.hypot(dx, dy) < 4) return;
    await turn(page, Math.atan(dx / f) / 0.0022, Math.atan(dy / f) / 0.0022);
    await page.waitForTimeout(80);
  }
}

async function backOff(page: Page, p: P, within: number) {
  for (let i = 0; i < 60; i++) {
    const w = await where(page, p);
    if (Math.hypot(w.ahead, w.right) >= within) return;
    await face(page, p);
    await page.keyboard.down("KeyS");
    await page.waitForTimeout(40);
    await page.keyboard.up("KeyS");
    await page.waitForTimeout(120);
  }
}

async function lookAt(page: Page, p: P) {
  await face(page, p);
  for (let i = 0; i < 8; i++) {
    const w = await where(page, p);
    const want = Math.atan2(w.above - 1.62, Math.hypot(w.ahead, w.right));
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

test("a visitor picks up a tiny planet on Tick with a click, throws it with the next click, and drops another with Q", async ({ page }) => {
  test.setTimeout(120_000);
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
  const T = (await page.evaluate(async () => {
    const m = await import(/* @vite-ignore */ "/src/worlds/galaxy/planets/tick.ts");
    const s = m.TOWER.tiny[1];
    return { ball: s.at.clone().addScaledVector(s.up, 0.32).toArray(), on: m.TOWER.frame.spot(0.87, 0).at.toArray() };
  })) as { ball: P; on: P };

  const pickUp = async () => {
    await expect(async () => {
      await walkTo(page, T.ball, 1.8);
      await lookAt(page, T.ball);
      await expect(label(page)).toHaveText("Tiny planet", { timeout: 1500 });
      await expect(label(page)).toHaveCSS("opacity", "1", { timeout: 1500 });
    }).toPass({ timeout: 30_000 });
    await click(page);
    await expect(world(page)).toHaveAttribute("data-held", "tiny-planet");
  };

  await walkTo(page, T.on, 1.2);
  await pickUp();
  await turn(page, 0, -(0.35 - (await pitch(page))) / 0.0022);
  await click(page);
  await expect(world(page)).toHaveAttribute("data-held", "");
  await page.waitForTimeout(1500);
  await lookAt(page, T.ball);
  await expect(label(page)).toHaveCSS("opacity", "0");

  await probe(page, (g) => g.start("tick"));
  await page.waitForTimeout(800);
  await walkTo(page, T.on, 1.2);
  await pickUp();
  await page.keyboard.press("KeyQ");
  await expect(world(page)).toHaveAttribute("data-held", "");
});

test("the gnome turns see-through over a tiny planet he hides, and a click through him picks it up", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 800 });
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
  const T = (await page.evaluate(async () => {
    const m = await import(/* @vite-ignore */ "/src/worlds/galaxy/planets/tick.ts");
    return { on: m.TOWER.frame.spot(0.87, 0).at.toArray() };
  })) as { on: P };
  const gnome = async () => Number(await world(page).getAttribute("data-gnome"));
  const ball = async () => (await page.evaluate(() => (window as unknown as { __galaxy: Probe }).__galaxy.bodies("tiny-planet")))[1];

  const aimed = async () => {
    await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", /^tick:Tiny planet-/, { timeout: 1500 });
    await expect(label(page)).toHaveText("Tiny planet");
    await expect(label(page)).toHaveCSS("opacity", "1");
  };

  await walkTo(page, T.on, 1.2);
  await expect(async () => {
    await walkTo(page, await ball(), 1.5);
    await backOff(page, await ball(), 1.1);
    await face(page, await ball());
    await turn(page, 0, (await pitch(page)) / 0.0022);
    await expect.poll(gnome).toBe(1);
    await centreOn(page, await ball());
    await aimed();
  }).toPass({ timeout: 40_000 });
  await expect.poll(gnome).toBeLessThan(0.5);
  await page.waitForTimeout(300);
  await page.screenshot({ path: test.info().outputPath("gnome-fade-1280.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(gnome).toBeLessThan(0.5);
  await aimed();
  await page.waitForTimeout(300);
  await page.screenshot({ path: test.info().outputPath("gnome-fade-390.png") });
  await click(page);
  await expect(world(page)).toHaveAttribute("data-held", "tiny-planet");
});
