import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";

type V = [number, number, number];
type Rig = {
  press(code: string, down: boolean): void;
  stand(x: number, y: number, z: number): void;
  facePoint(x: number, y: number, z: number): void;
  feet(): V;
  colors(): number;
  screen(x: number, y: number, z: number): { x: number; y: number; visible: boolean };
};
type Il = Record<string, (...a: never[]) => unknown> & {
  toWorld(x: number, y: number, z: number): V;
  feet(): V;
  aimPoint(): V;
  peep(): V;
  vantage(w: "pit" | "hole"): V;
  toy(name: string): { at: V; scale: number };
  jug(name: string): { at: V; min: V; max: V };
  exitHandle(): V;
};

const root = (page: Page) => page.getByTestId("drive-in");
const hover = (page: Page) => page.getByTestId("interact");
const attr = (page: Page, name: string) => root(page).getAttribute(`data-${name}`);
const num = async (page: Page, name: string) => Number(await attr(page, name));

const run = <T>(page: Page, fn: (p: Rig, il: Il, arg: unknown) => T, arg?: unknown) =>
  page.evaluate(([f, a]) => new Function("p", "il", "a", `return (${f})(p, il, a)`)((window as unknown as { __drivein: Rig }).__drivein, window.__illusions, a) as T, [fn.toString(), arg] as const);

async function inFrames(page: Page, n: number, what: string, done: () => Promise<boolean>) {
  const start = await num(page, "frame");
  let outcome = "waiting";
  await expect
    .poll(
      async () => {
        const frame = await num(page, "frame");
        outcome = (await done()) ? "reached" : frame - start > n ? `not after ${frame - start} frames` : "waiting";
        return outcome;
      },
      { timeout: 120_000 },
    )
    .not.toBe("waiting");
  expect(outcome, what).toBe("reached");
}

async function frames(page: Page, n: number) {
  const start = await num(page, "frame");
  await expect.poll(() => num(page, "frame"), { timeout: 60_000 }).toBeGreaterThan(start + n);
}

const withinFrames = (page: Page, n: number, key: string, value: string) => inFrames(page, n, `data-${key} ${value}`, async () => (await attr(page, key)) === value);

async function open(page: Page) {
  await page.addInitScript(() => {
    Element.prototype.requestPointerLock = () => Promise.reject(new Error("the mouse stays free in this test"));
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.mouse.move(640, 400);
  await page.goto("/drive-in");
  await expect(root(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  await inFrames(page, 600, "running", async () => (await num(page, "frame")) > 3);
}

async function aimAt(page: Page, stand: (il: Il) => V, target: (il: Il) => V, id: string) {
  await page.mouse.move(640, 400);
  await run(page, (p, il, a) => {
    const [s, t] = a as [string, string];
    p.stand(...(new Function("il", `return (${s})(il)`)(il) as V));
    p.facePoint(...(new Function("il", `return (${t})(il)`)(il) as V));
  }, [stand.toString(), target.toString()]);
  await frames(page, 30);
  await run(page, (p, il, a) => p.facePoint(...(new Function("il", `return (${a})(il)`)(il) as V)), target.toString());
  await page.mouse.move(641, 400);
  await page.mouse.move(640, 400);
  await expect(hover(page)).toHaveAttribute("data-hover", id);
}

test("standing on the loft trap with the scattered pieces lined up into a jug drops you into the model shop", async ({ page }) => {
  await open(page);
  await run(page, (p, il) => {
    const f = il.feet();
    p.stand(f[0] - 3, f[1] + 0.02, f[2] - 1);
    p.facePoint(...il.aimPoint());
  });
  await withinFrames(page, 60, "il-area", "loft");
  expect(await run(page, (p) => p.colors())).toBeGreaterThan(12);
  expect(await num(page, "il-align")).toBeLessThan(30);
  expect(await attr(page, "il-trap")).toBe("0");
  await run(page, (p, il) => {
    const f = il.feet();
    p.stand(f[0], f[1] + 0.02, f[2]);
    p.facePoint(...il.aimPoint());
  });
  await withinFrames(page, 90, "il-trap", "1");
  await withinFrames(page, 240, "il-area", "shop");
});

test("a toy block picked up and let go keeps its size on screen, so looking far away makes it huge", async ({ page }) => {
  await open(page);
  const bench = (il: Il) => {
    const t = il.toy("block-berry").at;
    return [t[0] + 1.1, t[1] - 0.95, t[2] + 0.4] as V;
  };
  await aimAt(page, bench, (il) => il.toy("block-berry").at, "block-berry");
  await page.mouse.down();
  await page.mouse.up();
  await expect(root(page)).toHaveAttribute("data-held", "block-berry");
  const small = await run(page, (_, il) => il.toy("block-berry").scale);
  await run(page, (p, il) => p.facePoint(...il.toWorld(-1.4, 5.4, -6)));
  await frames(page, 20);
  await page.mouse.down();
  await page.mouse.up();
  await expect(root(page)).toHaveAttribute("data-held", "");
  await inFrames(page, 20, "grew", async () => (await run(page, (_, il) => il.toy("block-berry").scale)) > 4 * small);
});

test("through the peephole the jug in one corner is a giant and the same jug in the other is tiny", async ({ page }) => {
  await open(page);
  await run(page, (p, il) => {
    const e = il.peep();
    p.stand(e[0], e[1] - 1.62, e[2]);
    p.facePoint(...il.toWorld(-8, 7.4, -7.2));
  });
  await frames(page, 30);
  const sizes = await run(page, (p, il) =>
    ["jug-ames-giant", "jug-ames-tiny"].map((n) => {
      const j = il.jug(n);
      const c = [(j.min[0] + j.max[0]) / 2, (j.min[2] + j.max[2]) / 2];
      return p.screen(c[0], j.min[1], c[1]).y - p.screen(c[0], j.max[1], c[1]).y;
    }),
  );
  expect(sizes[0] / sizes[1]).toBeGreaterThan(1.5);
});

test("the painted pit holds you up, the floor past it is a hole into the cellar, and the painted door opens from inside", async ({ page }) => {
  await open(page);
  await run(page, (p, il) => {
    const v = il.vantage("pit");
    p.stand(v[0] + 3, 0.02, v[2]);
    p.facePoint(v[0] + 30, 1.6, v[2]);
    p.press("KeyW", true);
  });
  const painted = await run(page, (_, il) => il.toWorld(-2.6, 0, -3.3));
  await inFrames(page, 400, "walked over the painted pit", async () => (await run(page, (p) => p.feet()))[0] > painted[0]);
  expect((await run(page, (p) => p.feet()))[1]).toBeGreaterThan(-0.1);
  await withinFrames(page, 400, "il-area", "cellar");
  await run(page, (p) => p.press("KeyW", false));

  await aimAt(page, (il) => {
    const h = il.exitHandle();
    return [h[0] - 0.4, 0.02, h[2] - 1.2] as V;
  }, (il) => il.exitHandle(), "painted-door");
  await page.mouse.down();
  await expect(hover(page)).toHaveAttribute("data-grip", "1");
  for (let i = 1; i <= 20; i++) await page.mouse.move(640 + i * 14, 400);
  await page.mouse.up();
  await expect(root(page)).toHaveAttribute("data-il-door", "1");
});

test("leaving the drive-in for home takes the backlot down with it", async ({ page }) => {
  await open(page);
  await run(page, (p, il) => p.stand(...il.toWorld(6, 3.42, -6)));
  await withinFrames(page, 60, "il-area", "shop");
  await page.getByTestId("drive-in-home").click();
  await expect(page).toHaveURL(/\/$/, { timeout: 8_000 });
  await expect(root(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.__illusions)).toBeUndefined();
});
