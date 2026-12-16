import type { CDPSession, Page } from "@playwright/test";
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
  pedestal(twin: boolean): V;
  tribarEye(): V;
  tribarLook(): V;
  landing(): V;
  plate(i: number): V;
  plateColor(i: number): string;
  cardColor(): string;
  maskHandle(): V;
  maskRoom(): V;
  putJug(name: string, x: number, y: number, z: number, tilt?: number): void;
  disc(): V;
  gateSpot(): V;
  bore(which: "real" | "decoy"): { at: V; tilt: number };
  portholeDoor(): V;
  whiteSpot(): V;
  whiteDoor(): V;
  whiteHandle(): V;
  whiteShades(): { wall: string; door: string[]; outlined: boolean };
  sill(): V;
  abandon(steps: number): Record<"before" | "during" | "after", Record<string, number>>;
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

async function open(page: Page, phone = false) {
  await page.addInitScript(() => {
    Element.prototype.requestPointerLock = () => Promise.reject(new Error("the mouse stays free in this test"));
  });
  if (!phone) await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  if (!phone) await page.mouse.move(640, 400);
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

test("standing on the loft trap with the scattered pieces lined up into a jug drops you into the model shop", { tag: "@draw" }, async ({ page }) => {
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
  for (let i = 1; i <= 7; i++) await page.mouse.move(640 + i * 40, 400);
  await page.mouse.up();
  await expect(root(page)).toHaveAttribute("data-il-door", "1");
});

test("the mirror shows a jug on the empty pedestal, and the jug is really in the room behind the glass", async ({ page }) => {
  await open(page);
  await run(page, (p, il) => {
    p.stand(...il.toWorld(3.4, -3.98, -9.4));
    p.facePoint(...il.toWorld(3.4, -2.6, -14.6));
  });
  await withinFrames(page, 60, "il-twin", "1");
  const [empty, full, jug] = await run(page, (_, il) => [il.pedestal(false), il.pedestal(true), il.jug("jug-mirror").at]);
  expect(Math.hypot(jug[0] - full[0], jug[2] - full[2])).toBeLessThan(0.3);
  expect(Math.hypot(jug[0] - empty[0], jug[2] - empty[2])).toBeGreaterThan(3);
  await run(page, (p) => p.press("KeyW", true));
  await frames(page, 120);
  await run(page, (p) => p.press("KeyW", false));
  const glass = await run(page, (_, il) => il.toWorld(0, 0, -14.6)[2]);
  expect((await run(page, (p) => p.feet()))[2]).toBeGreaterThan(glass);
});

test("walking the corridor that narrows, its far door turns out to be just your size", async ({ page }) => {
  await open(page);
  await run(page, (p, il) => {
    p.stand(...il.toWorld(-1.2, -3.98, -8.2));
    p.facePoint(...il.toWorld(-20, -2.4, -8.2));
    p.press("KeyW", true);
  });
  await withinFrames(page, 60, "il-area", "corridor");
  const passage = await run(page, (_, il) => il.toWorld(-10.3, 0, 0)[0]);
  await inFrames(page, 600, "through the small door", async () => (await run(page, (p) => p.feet()))[0] < passage);
  await run(page, (p) => p.press("KeyW", false));
});

test("the triangle only closes from one spot on the perch, and from there you walk down into the glass case", async ({ page }) => {
  await open(page);
  await run(page, (p, il) => {
    const e = il.tribarEye();
    p.stand(e[0] + 0.8, e[1] - 1.62, e[2] - 1.2);
    p.facePoint(...il.tribarLook());
  });
  await frames(page, 60);
  expect(await attr(page, "il-bridge")).toBe("0");
  await run(page, (p, il) => {
    const e = il.tribarEye();
    p.stand(e[0], e[1] - 1.62, e[2]);
    p.facePoint(...il.tribarLook());
  });
  await withinFrames(page, 240, "il-bridge", "1");
  const landing = await run(page, (_, il) => il.landing());
  await run(page, (p) => {
    const f = p.feet();
    p.facePoint(f[0] + 0.926 * 10, f[1] - 3, f[2] - 0.377 * 10);
    p.press("KeyW", true);
  });
  const eye = await run(page, (_, il) => il.tribarEye());
  await inFrames(page, 300, "at the perch edge", async () => {
    const f = await run(page, (p) => p.feet());
    return Math.hypot(f[0] - eye[0], f[2] - eye[2]) > 1.1;
  });
  await run(page, (p) => p.press("Space", true));
  await frames(page, 3);
  await run(page, (p) => p.press("Space", false));
  await inFrames(page, 900, "on the landing", async () => {
    const f = await run(page, (p) => p.feet());
    return Math.abs(f[1] - landing[1]) < 0.15 && Math.abs(f[0] - landing[0]) < 1.2;
  });
  await run(page, (p) => p.press("KeyW", false));
});

test("two tiles that look nothing alike are the same shade, and weighing both opens the lock", async ({ page }) => {
  await open(page);
  const colors = await run(page, (_, il) => [0, 1, 2, 3].map((i) => il.plateColor(i)).concat(il.cardColor()));
  expect(colors[0]).toBe(colors[1]);
  expect(colors[4]).toBe(colors[0]);
  expect(colors[2]).not.toBe(colors[0]);
  expect(colors[3]).not.toBe(colors[0]);
  await run(page, (p, il) => {
    const a = il.plate(0);
    il.putJug("jug-mirror", a[0], a[1] + 0.05, a[2]);
    p.stand(...il.plate(2));
  });
  await withinFrames(page, 120, "il-plates", "1010");
  await frames(page, 20);
  expect(await attr(page, "il-lock")).toBe("0");
  await run(page, (p, il) => p.stand(...il.plate(1)));
  await withinFrames(page, 120, "il-lock", "1");
});

test("the hollow face's mouth is a way out that only opens from inside", async ({ page }) => {
  await open(page);
  await aimAt(page, (il) => {
    const h = il.maskHandle();
    return [h[0] - 0.3, -3.98, h[2] + 1.3] as V;
  }, (il) => il.maskHandle(), "mask-door");
  await page.mouse.down();
  for (let i = 1; i <= 7; i++) await page.mouse.move(640 + i * 40, 400);
  await page.mouse.up();
  expect(await attr(page, "il-mask")).toBe("0");
  await aimAt(page, (il) => il.maskRoom(), (il) => il.maskHandle(), "mask-door");
  await page.mouse.down();
  await expect(hover(page)).toHaveAttribute("data-grip", "1");
  for (let i = 1; i <= 7; i++) await page.mouse.move(640 + i * 40, 400);
  await page.mouse.up();
  await expect(root(page)).toHaveAttribute("data-il-mask", "1");
});

test("the snake wheel only turns while you look away from it, and its turning lifts the gate", async ({ page }) => {
  await open(page);
  await run(page, (p, il) => {
    const d = il.disc();
    p.stand(d[0] - 3.8, il.gateSpot()[1], d[2]);
    p.facePoint(...d);
  });
  await withinFrames(page, 60, "il-seen", "1");
  await frames(page, 240);
  expect(await attr(page, "il-drift")).toBe("0.00");
  await run(page, (p, il) => {
    const d = il.disc();
    p.facePoint(d[0], d[1], d[2] + 1.8);
  });
  await withinFrames(page, 60, "il-seen", "2");
  await withinFrames(page, 1200, "il-gate", "1");
  await run(page, (p, il) => {
    const g = il.gateSpot();
    p.stand(g[0], g[1], g[2] + 1.5);
    p.facePoint(g[0], g[1] + 1.4, g[2] - 6);
    p.press("KeyW", true);
  });
  await withinFrames(page, 600, "il-area", "porthole");
  await run(page, (p) => p.press("KeyW", false));
});

test("of two holes the one that looks smaller is the one a jug fits through, and the jug it lets through opens the way on", async ({ page }) => {
  await open(page);
  await run(page, (p, il) => {
    const d = il.portholeDoor();
    p.stand(d[0] + 2, d[1], d[2] - 2);
    p.facePoint(d[0] - 1, d[1] + 1, d[2] - 3);
  });
  await frames(page, 30);
  await run(page, (_, il) => {
    const b = il.bore("decoy");
    il.putJug("jug-porthole", ...b.at, b.tilt);
  });
  await frames(page, 120);
  const stuck = await run(page, (_, il) => il.jug("jug-porthole").at);
  const back = await run(page, (_, il) => il.toWorld(5.6, 0, 0)[0]);
  expect(stuck[0]).toBeGreaterThan(back);
  expect(await attr(page, "il-plate")).toBe("0");
  await run(page, (_, il) => {
    const b = il.bore("real");
    il.putJug("jug-porthole", ...b.at, b.tilt);
  });
  await withinFrames(page, 300, "il-plate", "1");
  await withinFrames(page, 300, "il-portal", "1");
  await run(page, (p, il) => {
    const s = il.whiteSpot();
    const d = il.portholeDoor();
    p.stand(...s);
    p.facePoint(d[0], d[1] + 1.4, d[2]);
    p.press("KeyW", true);
  });
  await withinFrames(page, 600, "il-area", "porthole");
  await run(page, (p) => p.press("KeyW", false));
});

test("in the white room the way out is a door painted the same white as the walls, and it lets you out onto a sill high in the atrium", async ({ page }) => {
  await open(page);
  const shades = await run(page, (_, il) => il.whiteShades());
  expect(shades.outlined).toBe(false);
  for (const d of shades.door) expect(d).toBe(shades.wall);
  await aimAt(page, (il) => {
    const h = il.whiteHandle();
    return [h[0] + 1.2, il.whiteSpot()[1], h[2] + 0.4] as V;
  }, (il) => il.whiteHandle(), "white-door");
  await page.mouse.down();
  await expect(hover(page)).toHaveAttribute("data-grip", "1");
  for (let i = 1; i <= 12; i++) await page.mouse.move(640, 400 - i * 15);
  await page.mouse.up();
  await expect(root(page)).toHaveAttribute("data-il-white", "1");
  await run(page, (p, il) => {
    const s = il.whiteSpot();
    const d = il.whiteDoor();
    p.stand(...s);
    p.facePoint(d[0] - 3, d[1], d[2]);
    p.press("KeyW", true);
  });
  await withinFrames(page, 600, "il-area", "sill");
  await frames(page, 60);
  expect(await attr(page, "il-area")).toBe("sill");
  await run(page, (p) => p.press("KeyW", false));
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("a thumb pushed up the white door opens it onto the sill", async ({ page }) => {
    await open(page, true);
    const cdp: CDPSession = await page.context().newCDPSession(page);
    await run(page, (p, il) => {
      const h = il.whiteHandle();
      p.stand(h[0] + 1.2, il.whiteSpot()[1], h[2] + 0.4);
      p.facePoint(...h);
    });
    await frames(page, 30);
    await run(page, (p, il) => p.facePoint(...il.whiteHandle()));
    await frames(page, 2);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", y: number) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 195, y, id: 1 }] });
    await touch("touchStart", 422);
    for (let i = 1; i <= 14; i++) {
      await touch("touchMove", 422 - i * 18);
      await frames(page, 1);
    }
    await touch("touchEnd", 422 - 14 * 18);
    await expect(root(page)).toHaveAttribute("data-il-white", "1");
    await run(page, (p, il) => {
      const d = il.whiteDoor();
      p.stand(...il.whiteSpot());
      p.facePoint(d[0] - 3, d[1], d[2]);
      p.press("KeyW", true);
    });
    await withinFrames(page, 600, "il-area", "sill");
    await run(page, (p) => p.press("KeyW", false));
  });
});

test("walking away from the backlot halfway through building it leaves nothing behind", async ({ page }) => {
  await open(page);
  for (const steps of [5, 40, 90]) {
    const { before, during, after } = await run(page, (_, il, a) => il.abandon(a as number), steps);
    expect(during.scene).toBeGreaterThan(before.scene);
    expect(after).toEqual(before);
  }
});

test("leaving the drive-in for home takes the backlot down with it", async ({ page }) => {
  await open(page);
  await run(page, (p, il) => p.stand(...il.toWorld(6, 3.42, -6)));
  await withinFrames(page, 60, "il-area", "shop");
  await expect(root(page)).toHaveAttribute("data-area", "backlot");
  await page.getByTestId("drive-in-home").click();
  await expect(page).toHaveURL(/\/$/, { timeout: 8_000 });
  await expect(root(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.__illusions)).toBeUndefined();
});
