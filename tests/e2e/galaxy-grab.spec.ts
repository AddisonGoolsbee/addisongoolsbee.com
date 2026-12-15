import { test, expect } from "../support/fixtures";
import type { Page } from "@playwright/test";

type P = number[];
type Probe = { start(planet: string): unknown; where(p: P): { distance: number; ahead: number; right: number; above: number }; screen(p: P): number[]; bodies(name: string): P[] };
type LookHook = { move(dx: number, dy: number): void; pitch: number };

const world = (page: Page) => page.getByTestId("galaxy-world");
const probe = <T,>(page: Page, fn: (g: Probe, arg: P) => T, arg: P = []) =>
  page.evaluate(([f, a]) => new Function("g", "a", `return (${f})(g, a)`)((window as unknown as { __galaxy: Probe }).__galaxy, a), [fn.toString(), arg] as const) as Promise<T>;
const turn = (page: Page, dx: number, dy: number) => page.evaluate(([x, y]) => (window as unknown as { __look: LookHook }).__look.move(x, y), [dx, dy]);
const pitch = (page: Page) => page.evaluate(() => (window as unknown as { __look: LookHook }).__look.pitch);
const label = (page: Page) => page.getByTestId("interact-label");

const until = (page: Page, key: "t" | "frame", by: number) =>
  page.evaluate(
    ([key, by]) =>
      new Promise<void>((done) => {
        const d = document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset;
        const end = Number(d[key]) + by;
        const step = () => (Number(d[key]) < end ? requestAnimationFrame(step) : done());
        requestAnimationFrame(step);
      }),
    [key, by] as const,
  );
const frame = (page: Page) => until(page, "frame", 1);
const wait = (page: Page, seconds: number) => until(page, "t", seconds);

const walk = (page: Page, p: P, within: number, code: "KeyW" | "KeyS") =>
  page.evaluate(
    ([p, within, code]) =>
      new Promise<void>((done) => {
        const w = window as unknown as { __galaxy: Probe; __look: LookHook };
        const press = (type: string) => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
        let down = false;
        const step = () => {
          const at = w.__galaxy.where(p);
          const flat = Math.hypot(at.ahead, at.right);
          if (code === "KeyW" ? flat < within : flat >= within) {
            if (down) press("keyup");
            return done();
          }
          const yaw = Math.atan2(at.right, at.ahead);
          if (Math.abs(yaw) >= 0.03) w.__look.move(yaw / 0.0022, 0);
          if (down !== Math.abs(yaw) < 0.3) press((down = !down) ? "keydown" : "keyup");
          requestAnimationFrame(step);
        };
        step();
      }),
    [p, within, code] as const,
  );

const steer = (page: Page, fn: (g: Probe, look: LookHook, a: P) => boolean, arg: P, steps: number) =>
  page.evaluate(
    ([f, a, steps]) =>
      new Promise<void>((done) => {
        const w = window as unknown as { __galaxy: Probe; __look: LookHook };
        const at = new Function("g", "l", "a", `return (${f})(g, l, a)`) as (g: Probe, l: LookHook, a: P) => boolean;
        let n = 0;
        const step = () => (at(w.__galaxy, w.__look, a) || ++n > steps ? done() : requestAnimationFrame(step));
        step();
      }),
    [fn.toString(), arg, steps] as const,
  );

const face = (page: Page, p: P) =>
  steer(
    page,
    (g, l, a) => {
      const w = g.where(a);
      const yaw = Math.atan2(w.right, w.ahead);
      if (Math.abs(yaw) < 0.03) return true;
      l.move(yaw / 0.0022, 0);
      return false;
    },
    p,
    8,
  );

const walkTo = (page: Page, p: P, within: number) => walk(page, p, within, "KeyW");

const centreOn = (page: Page, p: P) =>
  steer(
    page,
    (g, l, a) => {
      const [x, y] = g.screen(a);
      const f = innerHeight / 2 / Math.tan(((innerWidth < innerHeight ? 78 : 62) * Math.PI) / 360);
      const dx = x - innerWidth / 2;
      const dy = y - innerHeight / 2;
      if (Math.hypot(dx, dy) < 4) return true;
      l.move(Math.atan(dx / f) / 0.0022, Math.atan(dy / f) / 0.0022);
      return false;
    },
    p,
    12,
  );

const backOff = (page: Page, p: P, within: number) => walk(page, p, within, "KeyS");

const lookAt = (page: Page, p: P) =>
  steer(
    page,
    (g, l, a) => {
      const w = g.where(a);
      const yaw = Math.atan2(w.right, w.ahead);
      if (Math.abs(yaw) >= 0.03) {
        l.move(yaw / 0.0022, 0);
        return false;
      }
      const want = Math.atan2(w.above - 1.62, Math.hypot(w.ahead, w.right));
      if (Math.abs(l.pitch - want) < 0.01) return true;
      l.move(0, (l.pitch - want) / 0.0022);
      return false;
    },
    p,
    16,
  );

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
  await wait(page, 0.8);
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
  await frame(page);
  await click(page);
  await expect(world(page)).toHaveAttribute("data-held", "");
  await wait(page, 1.5);
  await lookAt(page, T.ball);
  await expect(label(page)).toHaveCSS("opacity", "0");

  await probe(page, (g) => g.start("tick"));
  await wait(page, 0.8);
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
  await wait(page, 0.8);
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
  await wait(page, 0.3);
  await page.screenshot({ path: test.info().outputPath("gnome-fade-1280.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(gnome).toBeLessThan(0.5);
  await aimed();
  await wait(page, 0.3);
  await page.screenshot({ path: test.info().outputPath("gnome-fade-390.png") });
  await click(page);
  await expect(world(page)).toHaveAttribute("data-held", "tiny-planet");
});
