import { test, expect } from "../support/fixtures";
import { DEFAULT_NAME, nameEl } from "../support/site";
import { linePeak, watchLine } from "../support/lines";
import { LONG, RIDE_FRAMES, STREAM_FRAMES, until, within } from "../support/realm";
import type { Page } from "@playwright/test";

type Point = [number, number, number];

interface MoonProbe {
  face(p: Point): void;
  stand(p: Point, toward: Point): void;
  loose(kind: "rock" | "jug", i: number): Point;
  wheel(): Point;
  turned(): number;
  depth(): number;
  mast(): number[];
  screen(p: Point): [number, number];
  loft(): { arrive: Point; grip: Point; foot: Point; end: Point; up: Point };
  shaft(h: object): void;
  pod(h: object): void;
  drop(kind: "rock" | "jug", i: number, p: Point): void;
}

declare global {
  interface Window {
    __moon?: MoonProbe;
  }
}

const world = (page: Page) => page.getByTestId("moon-world");
const stat = (page: Page, key: string) => world(page).getAttribute(`data-${key}`);
const num = async (page: Page, key: string) => Number(await stat(page, key));
const position = async (page: Page) => (await stat(page, "pos"))!.split(" ").map(Number);

type Spot = "pad" | "dust" | "dust-far" | "landing";

async function moonReady(page: Page) {
  await page.waitForFunction(() => !!window.__realm);
  await until(page, "the moon builds", (s) => s.ready.includes("moon"), STREAM_FRAMES);
  await expect(world(page)).toHaveAttribute("data-ready", "1");
  await page.waitForFunction(() => !!window.__moon);
}

async function openMoon(page: Page, path = "/moon") {
  await page.goto(path);
  await moonReady(page);
}

const STAGE_DOOR = { edge: "stage-door", offset: [0, 0, 0], yaw: 0, pitch: 0, velocity: [0, 0, 0] };
const RUNGS_UP = { edge: "shaft", phase: "climb", offset: [0.3, -3, 0], yaw: -Math.PI / 2, pitch: 0.5, velocity: [0, 0.6, 0] };

async function recordHandoffs(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __pushed: unknown[] };
    w.__pushed = [];
    const push = history.pushState.bind(history);
    history.pushState = (state, ...rest) => {
      w.__pushed.push(structuredClone(state));
      return push(state, ...rest);
    };
  });
}

type Sent = { edge: string; phase?: string; offset: number[]; velocity: number[]; yaw: number; pitch: number };
const lastHandoff = (page: Page) =>
  page.evaluate(() => (window as unknown as { __pushed: { handoff?: Sent }[] }).__pushed.map((s) => s?.handoff).filter(Boolean).pop() ?? null) as Promise<Sent | null>;

async function arriveBy(page: Page, handoff: object) {
  await page.goto("/");
  await page.evaluate((h) => {
    history.pushState({ handoff: h }, "", "/moon");
    dispatchEvent(new PopStateEvent("popstate", { state: { handoff: h } }));
  }, handoff);
  await moonReady(page);
}

async function onRungs(page: Page, h: object) {
  await openMoon(page);
  await page.evaluate((x) => {
    (window as unknown as { __sameDocument: boolean }).__sameDocument = true;
    window.__moon!.shaft(x);
  }, h);
}

const sameDocument = (page: Page) => page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument === true);

const seconds = (s: number) => Math.round(s * 60);

async function frames(page: Page, n: number) {
  const start = await num(page, "frame");
  while ((await num(page, "frame")) < start + n) await page.waitForTimeout(50);
}

async function inFrames(page: Page, n: number, what: string, done: () => Promise<boolean>) {
  const start = await num(page, "frame");
  while (!(await done())) {
    expect((await num(page, "frame")) - start, `${what} within ${n} frames`).toBeLessThanOrEqual(n);
    await page.waitForTimeout(50);
  }
}

async function still(page: Page, what: string) {
  let last = "";
  let since = await num(page, "frame");
  await inFrames(page, seconds(5), what, async () => {
    const now = `${await stat(page, "pos")} ${await stat(page, "look")} ${await stat(page, "hover")}`;
    const frame = await num(page, "frame");
    if (now !== last) [last, since] = [now, frame];
    return frame - since >= 20;
  });
}

const moonletClear = (page: Page) =>
  page.evaluate(() => {
    const ds = document.querySelector<HTMLElement>("[data-testid=moon-world]")!.dataset;
    const feet = ds.pos!.split(" ").map(Number);
    const look = ds.look!.split(" ").map(Number);
    const r = Math.hypot(...feet);
    const eye = feet.map((c) => c + (c / r) * 1.6);
    const m = (window.__moon as unknown as { moonlet(): number[] }).moonlet();
    return [0, 1].every((t) => {
      const to = [0, 1, 2].map((i) => m[i] + m[i + 3] * t - eye[i]);
      const along = to[0] * look[0] + to[1] * look[1] + to[2] * look[2];
      return along <= 0 || Math.hypot(...to.map((c, i) => c - look[i] * along)) > 6;
    });
  });

const ticks = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __ticks?: number };
    if (w.__ticks === undefined) {
      w.__ticks = 0;
      const step = () => {
        w.__ticks!++;
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    return w.__ticks;
  });

async function inTicks(page: Page, n: number, what: string, done: () => Promise<boolean>) {
  const start = await ticks(page);
  while (!(await done())) {
    expect((await ticks(page)) - start, `${what} within ${n} frames`).toBeLessThanOrEqual(n);
    await page.waitForTimeout(50);
  }
}

const withinFrames = (page: Page, n: number, key: string, value: string) =>
  inFrames(page, n, `data-${key} ${value}`, async () => (await stat(page, key)) === value);

async function walkToRail(page: Page, end: Point) {
  await probe(page, (m, p: Point) => m.face(p), end);
  await page.keyboard.down("KeyW");
  await inFrames(page, 200, "at the rail", async () => Math.hypot(...(await position(page)).map((c, i) => c - end[i])) < 0.7);
  await page.keyboard.up("KeyW");
}

async function rideLine(page: Page) {
  await expect(world(page)).toHaveAttribute("data-mode", "line");
  await withinFrames(page, 1200, "mode", "play");
}

async function jump(page: Page) {
  const before = await num(page, "jumps");
  await page.keyboard.down("Space");
  await inFrames(page, seconds(15), "the jump registers", async () => (await num(page, "jumps")) > before);
  await page.keyboard.up("Space");
}

async function play(page: Page) {
  await openMoon(page);
  await page.keyboard.press("KeyA");
  await withinFrames(page, 120, "mode", "play");
  await withinFrames(page, 60, "grounded", "true");
  await inFrames(page, 60, "pointer lock", () => page.evaluate(() => window.__look!.locked));
}

async function standAt(page: Page, spot: Spot) {
  await page.goto("/");
  await page.evaluate(async (spot) => {
    const [t, v] = await Promise.all(["/src/worlds/moon/terrain.ts", "/src/worlds/moon/vec.ts"].map((path) => import(path)));
    const R = t.RADIUS;
    const face = (from: number[], to: number[], pitch: number) =>
      sessionStorage.setItem("moon:here", JSON.stringify([...v.scale(from, R), ...v.headingTowards(from, to), pitch, 0]));
    if (spot === "pad") {
      const pad = v.normalize(t.PAD);
      face(v.surfacePoint(pad, v.headingTowards(pad, t.SPAWN), 0.3 / R), t.SPAWN, 0);
    } else if (spot === "dust") {
      const dust = v.normalize(t.DUST);
      face(v.surfacePoint(dust, v.headingTowards(dust, t.SPAWN), 1.5 / R), dust, -0.9);
    } else if (spot === "dust-far") {
      const dust = v.normalize(t.DUST);
      face(v.surfacePoint(dust, v.headingTowards(dust, t.SPAWN), 2.1 / R), dust, -0.6);
    } else face(t.SPAWN, v.surfacePoint(t.SPAWN, t.SPAWN_HEADING, 0.1), 0);
  }, spot);
  await openMoon(page);
  await expect(world(page)).toHaveAttribute("data-mode", "play");
  await page.keyboard.press("KeyA");
}

const probe = <T>(page: Page, fn: (m: MoonProbe, arg: T) => unknown, arg?: T) =>
  page.evaluate(([src, a]) => new Function("m", "a", `return (${src})(m, a)`)(window.__moon, a), [fn.toString(), arg] as const);

async function padSpot(page: Page) {
  return page.evaluate(async (paths) => {
    const [t, v] = await Promise.all(paths.map((path) => import(path)));
    const up = v.normalize(t.PAD);
    const side = v.normalize(v.tangent([0, 0, 1], up));
    const at = v.normalize(v.addScaled(up, side, 0.8 / t.RADIUS));
    return { drop: v.scale(at, t.surfaceRadius(at) + 0.3) as Point, up: up as Point, base: t.surfaceRadius(up) as number };
  }, ["/src/worlds/moon/terrain.ts", "/src/worlds/moon/vec.ts"]);
}

async function rockRise(page: Page, spot: { up: Point; base: number }) {
  const r = await page.evaluate(() => window.__moon!.loose("rock", 0));
  return r.reduce((sum, c, i) => sum + c * spot.up[i], 0) - spot.base;
}

const freeMouse = (page: Page) => page.evaluate(() => document.exitPointerLock());

async function turnView(page: Page, dx: number, dy: number) {
  await page.evaluate(([dx, dy]) => window.__look!.move(dx, dy), [dx, dy]);
}

const rim = (page: Page) =>
  probe(page, (m) => {
    const w = m.wheel();
    const n = Math.hypot(...w);
    const up = w.map((x) => x / n);
    const t0 = [up[1], -up[0], 0];
    const l = Math.hypot(...t0);
    const t = t0.map((x) => x / l);
    const s = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]];
    return { w, up, t, s };
  }) as Promise<{ w: Point; up: Point; t: Point; s: Point }>;

async function turnWheel(page: Page, moves = 160) {
  const r = await rim(page);
  let [x, y] = centre(page);
  const from = (await probe(page, (m) => m.turned())) as number;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let k = 0; k < moves && (await stat(page, "hatch")) === "closed"; k++) {
    const [dx, dy] = (await probe(
      page,
      (m, a: { w: Point; up: Point; t: Point; s: Point; from: number }) => {
        const at = (angle: number) =>
          m.screen(a.w.map((x, i) => x + (a.s[i] * Math.cos(angle) + a.t[i] * Math.sin(angle)) * 0.45 + a.up[i] * 0.03) as Point);
        const here = a.from - m.turned();
        const [p, q] = [at(here), at(here + 0.25)];
        return [q[0] - p[0], q[1] - p[1]];
      },
      { ...r, from },
    )) as [number, number];
    x += dx;
    y += dy;
    await page.mouse.move(x, y);
  }
  await page.mouse.up();
}

const centre = (page: Page) => {
  const v = page.viewportSize()!;
  return [v.width / 2, v.height / 2] as const;
};
const aimCentre = (page: Page) => page.mouse.move(...centre(page));
const clickCentre = (page: Page) => page.mouse.click(...centre(page));

function distinctColors(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) =>
        requestAnimationFrame(() => {
          const source = document.querySelector<HTMLCanvasElement>("[data-testid=moon-canvas]")!;
          const sample = document.createElement("canvas");
          sample.width = 64;
          sample.height = 40;
          const ctx = sample.getContext("2d")!;
          ctx.drawImage(source, 0, 0, 64, 40);
          const data = ctx.getImageData(0, 0, 64, 40).data;
          const seen = new Set<number>();
          for (let i = 0; i < data.length; i += 4) seen.add(((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4));
          resolve(seen.size);
        }),
      ),
  );
}

const touch = (page: Page, type: "pointerdown" | "pointermove" | "pointerup", x: number, y: number) =>
  page.evaluate(
    ([type, x, y]) => {
      const event = new PointerEvent(type as string, { pointerId: 7, pointerType: "touch", clientX: x as number, clientY: y as number, bubbles: true });
      (type === "pointermove" ? window : document.elementFromPoint(x as number, y as number)!).dispatchEvent(event);
    },
    [type, x, y],
  );

const touchControlsUp = (page: Page) => inFrames(page, seconds(5), "the touch controls are up", () => page.evaluate(() => document.documentElement.hasAttribute("data-touch-hud")));

async function nearBeacon(page: Page, back = 2.6) {
  await page.evaluate(async (k) => {
    const [t, v] = await Promise.all(["/src/worlds/moon/terrain.ts", "/src/worlds/moon/vec.ts"].map((path) => import(path)));
    const up = v.normalize(t.HENGE);
    const base = v.scale(up, t.surfaceRadius(up));
    const side = v.normalize(v.tangent([0.3, 0.2, 1], up));
    window.__moon!.stand(v.addScaled(base, side, k), base);
    window.__moon!.face(v.addScaled(base, up, 1.5));
  }, back);
}

test.describe("the moon", () => {
  test.describe.configure({ timeout: LONG });

  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    test(`loads and draws the moon at ${viewport.width}px with nothing on screen but Home, sound and the pocket`, { tag: "@draw" }, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openMoon(page);
      await expect(page.getByTestId("moon-home")).toBeVisible();
      await inFrames(page, seconds(15), "the moon draws", async () => (await distinctColors(page)) > 12);
      await withinFrames(page, seconds(20), "mode", "play");
      await inFrames(page, seconds(7), "the moon still draws in play", async () => (await distinctColors(page)) > 12);
      await expect(page).toHaveTitle(/moon/i);
      for (const id of ["moon-help-toggle", "moon-help", "moon-compass", "moon-log", "moon-prompt", "moon-act", "moon-toast"]) await expect(page.getByTestId(id)).toHaveCount(0);
      await expect(page.getByTestId("interact-label")).toHaveCSS("opacity", "0");
    });
  }

  test("walking moves you across the surface and leaves footprints", async ({ page }) => {
    await play(page);
    await page.keyboard.down("KeyW");
    await inFrames(page, 120, "walked 2 m", async () => (await num(page, "walked")) > 2);
    await page.keyboard.up("KeyW");
    expect(await num(page, "prints")).toBeGreaterThan(0);
    await withinFrames(page, 120, "grounded", "true");
  });

  test("space jumps in low gravity and lands again", async ({ page }) => {
    await play(page);
    await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>("[data-testid=moon-world]")!;
      const w = window as unknown as { __took: Promise<number> };
      w.__took = new Promise((done) => {
        const onKey = (e: KeyboardEvent) => {
          if (e.code !== "Space") return;
          removeEventListener("keydown", onKey, true);
          const pressed = Number(el.dataset.frame);
          const air = new MutationObserver(() => {
            if (el.dataset.grounded !== "false") return;
            air.disconnect();
            done(Number(el.dataset.frame) - pressed);
          });
          air.observe(el, { attributes: true, attributeFilter: ["data-grounded"] });
        };
        addEventListener("keydown", onKey, true);
      });
    });
    await page.keyboard.down("Space");
    expect(await page.evaluate(() => (window as unknown as { __took: Promise<number> }).__took)).toBeLessThanOrEqual(10);
    expect(await num(page, "jumps")).toBe(1);
    await page.keyboard.up("Space");
    await withinFrames(page, 300, "grounded", "true");
  });

  test("look turns through the crosshair, and clicking at the sky plants the flag in front of you without turning the view", async ({ page }) => {
    await play(page);
    await expect(page.getByTestId("crosshair")).toHaveCSS("opacity", "1");
    await turnView(page, 0, -300);
    await frames(page, 1);
    const before = await stat(page, "look");
    await turnView(page, 200, 0);
    await frames(page, 1);
    const settled = await stat(page, "look");
    expect(settled).not.toBe(before);
    await page.mouse.down();
    await page.mouse.up();
    await frames(page, 10);
    expect(await stat(page, "look")).toBe(settled);
    await expect(world(page)).toHaveAttribute("data-flag", "planted");
    await expect(world(page)).toHaveAttribute("data-held", "");
  });

  test("the click that captures the mouse does nothing else, even on the flag", async ({ page }) => {
    await play(page);
    await turnView(page, 0, 360);
    await frames(page, 12);
    await clickCentre(page);
    await expect(world(page)).toHaveAttribute("data-flag", "planted");
    await withinFrames(page, seconds(5), "hover", "flag");
    await freeMouse(page);
    await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(false);
    await clickCentre(page);
    await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(true);
    await frames(page, 10);
    await expect(world(page)).toHaveAttribute("data-flag", "planted");
  });

  test("looking roughly at a rock in reach picks it up, not the flag", async ({ page }) => {
    await play(page);
    const rock = (await probe(page, (m) => m.loose("rock", 0))) as Point;
    const up = rock.map((x) => x / Math.hypot(...rock));
    await probe(page, (m, r: Point) => m.stand([r[0] + 2.2, r[1], r[2]], r), rock);
    await frames(page, 36);
    const side = [up[1], -up[0], 0].map((x) => x / Math.hypot(up[0], up[1]));
    await probe(page, (m, p: Point) => m.face(p), rock.map((x, i) => x + side[i] * 0.6 + up[i] * 0.3) as Point);
    await aimCentre(page);
    await expect(world(page)).toHaveAttribute("data-hover", "rock-0");
    await clickCentre(page);
    await expect(world(page)).toHaveAttribute("data-held", "rock");
    await expect(world(page)).toHaveAttribute("data-flag", "held");
  });

  test("Esc frees the mouse, the cursor aims again, and moving it no longer turns the view", async ({ page }) => {
    await play(page);
    await freeMouse(page);
    const view = () => page.evaluate(() => [window.__look!.yaw, window.__look!.pitch]);
    const before = await view();
    await page.mouse.move(700, 450);
    await page.mouse.move(760, 420);
    await expect(world(page)).toHaveAttribute("data-aim", "cursor");
    await expect(page.getByTestId("crosshair")).toHaveCSS("opacity", "0");
    await frames(page, 6);
    expect(await view()).toEqual(before);
  });

  test("after clicking the site speaker, Space still jumps", async ({ page }) => {
    await play(page);
    const mute = page.getByTestId("sound-toggle");
    await freeMouse(page);
    await mute.click();
    await expect(mute).toHaveAttribute("aria-pressed", "true");
    await jump(page);
    await inFrames(page, seconds(7), "one jump", async () => (await num(page, "jumps")) === 1);
  });

  test("clicking the ground in reach plants the flag there, and clicking the flag pulls it up", async ({ page }) => {
    await play(page);
    await turnView(page, 0, 360);
    await frames(page, 3);
    await clickCentre(page);
    await expect(world(page)).toHaveAttribute("data-flag", "planted");
    await expect(world(page)).toHaveAttribute("data-found", /flag/);
    await withinFrames(page, seconds(5), "hover", "flag");
    await expect(page.getByTestId("interact-label")).toHaveCSS("opacity", "0");
    await clickCentre(page);
    await expect(world(page)).toHaveAttribute("data-flag", "held");
  });

  test("E with nothing under the crosshair plants the flag on the ground in reach, and E on the flag pulls it up", async ({ page }) => {
    await play(page);
    await turnView(page, 0, 360);
    await frames(page, 3);
    await page.keyboard.press("KeyE");
    await expect(world(page)).toHaveAttribute("data-flag", "planted");
    await expect(world(page)).toHaveAttribute("data-found", /flag/);
    await withinFrames(page, seconds(5), "hover", "flag");
    await page.keyboard.press("KeyE");
    await expect(world(page)).toHaveAttribute("data-flag", "held");
  });

  test("a rock under the crosshair shows its name, picks up on a click and flies on the next", async ({ page }) => {
    await play(page);
    const rock = (await probe(page, (m) => m.loose("rock", 0))) as Point;
    await probe(page, (m, r: Point) => m.stand([r[0] + 2.2, r[1], r[2]], r), rock);
    await frames(page, 36);
    await probe(page, (m, r: Point) => m.face(r), rock);
    await aimCentre(page);
    await expect(world(page)).toHaveAttribute("data-hover", "rock-0");
    await expect(page.getByTestId("interact-label")).toHaveText("Rock");
    await clickCentre(page);
    await expect(world(page)).toHaveAttribute("data-held", "rock");
    await turnView(page, 0, -150);
    await frames(page, 30);
    const hand = (await probe(page, (m) => m.loose("rock", 0))) as Point;
    await clickCentre(page);
    await expect(world(page)).toHaveAttribute("data-held", "");
    await inFrames(page, seconds(10), "the rock flies over 3 m", async () => {
      const now = (await probe(page, (m) => m.loose("rock", 0))) as Point;
      return Math.hypot(now[0] - hand[0], now[1] - hand[1], now[2] - hand[2]) > 3;
    });
  });

  test("walking up to a rock, its name shows only once a click picks it up", async ({ page }) => {
    await play(page);
    const rock = (await probe(page, (m) => m.loose("rock", 0))) as Point;
    let named = 0;
    for (let d = 3.6; d > 1.4 && !named; d -= 0.1) {
      await probe(page, (m, a: [Point, number]) => m.stand([a[0][0] + a[1], a[0][1], a[0][2]], a[0]), [rock, d]);
      await frames(page, 3);
      await probe(page, (m, r: Point) => m.face(r), rock);
      await aimCentre(page);
      await frames(page, 3);
      if ((await stat(page, "hover")) === "rock-0") named = d;
    }
    expect(named).toBeGreaterThan(0);
    await expect(page.getByTestId("interact-label")).toHaveText("Rock");
    await clickCentre(page);
    await expect(world(page)).toHaveAttribute("data-held", "rock");
  });

  test("the far side dust mound goes into the pocket when you click it", async ({ page }) => {
    await standAt(page, "dust");
    await page.evaluate(async () => {
      const [t, v] = await Promise.all(["/src/worlds/moon/terrain.ts", "/src/worlds/moon/vec.ts"].map((path) => import(path)));
      const dust = v.normalize(t.DUST);
      window.__moon!.face(v.scale(dust, t.surfaceRadius(dust) + 0.04));
    });
    await aimCentre(page);
    await expect(world(page)).toHaveAttribute("data-hover", "dust");
    await expect(page.getByTestId("interact-label")).toHaveCSS("opacity", "0");
    await clickCentre(page);
    await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /moon-dust/);
    await expect(world(page)).not.toHaveAttribute("data-found", /dust/);
  });

  test("from two metres off, a look that passes beside the dust mound picks it out", async ({ page }) => {
    await standAt(page, "dust-far");
    await page.evaluate(async () => {
      const [t, v] = await Promise.all(["/src/worlds/moon/terrain.ts", "/src/worlds/moon/vec.ts"].map((path) => import(path)));
      const dust = v.normalize(t.DUST);
      const side = v.normalize(v.cross(dust, v.headingTowards(dust, t.SPAWN)));
      const off = v.normalize(v.addScaled(dust, side, 0.3 / t.RADIUS));
      window.__moon!.face(v.scale(off, t.surfaceRadius(off) + 0.04));
    });
    await aimCentre(page);
    await expect(world(page)).toHaveAttribute("data-hover", "dust");
  });

  test("running into a stack of jugs knocks it over and lights it", async ({ page }) => {
    await play(page);
    const jug = (await probe(page, (m) => m.loose("jug", 5))) as Point;
    await probe(page, (m, j: Point) => {
      const n = Math.hypot(...j);
      const up = j.map((x) => x / n);
      const side = [up[1], -up[0], 0];
      const l = Math.hypot(...side);
      m.stand(j.map((x, i) => x + (side[i] / l) * 3 - up[i] * 0.4) as Point, j);
    }, jug);
    await expect(world(page)).toHaveAttribute("data-place", "henge");
    await page.keyboard.down("ShiftLeft");
    await page.keyboard.down("KeyW");
    await inFrames(page, seconds(5), "a lamp lights", async () => (await num(page, "lit")) > 0);
    await page.keyboard.up("KeyW");
    await page.keyboard.up("ShiftLeft");
    const after = (await probe(page, (m) => m.loose("jug", 5))) as Point;
    expect(Math.hypot(after[0] - jug[0], after[1] - jug[1], after[2] - jug[2])).toBeGreaterThan(0.3);
  });

  test("walking into the foot of the henge beacon with a level look floats you up it to the lighthouse", async ({ page }) => {
    await play(page);
    await nearBeacon(page);
    await expect(world(page)).toHaveAttribute("data-place", "henge");
    await expect(world(page)).toHaveAttribute("data-beacon", "1");
    await page.keyboard.down("KeyW");
    await inTicks(page, seconds(25), "you float up to the lighthouse", async () => /\/lighthouse$/.test(page.url()));
    await expect(page).toHaveURL(/\/lighthouse$/);
    await page.keyboard.up("KeyW");
  });

  test("standing on the launch pad does nothing until you jump on it, and then it lifts you straight up into the galaxy without a cut", { tag: "@realtime" }, async ({ page }) => {
    test.setTimeout(LONG);
    await recordHandoffs(page);
    await watchLine(page, "every lamp went out");
    await standAt(page, "pad");
    await expect(world(page)).toHaveAttribute("data-armed", "1");
    await until(page, "the galaxy streams in", (s) => s.ready.includes("galaxy"), STREAM_FRAMES);
    await page.evaluate(() => ((window as unknown as { __sameDocument: boolean }).__sameDocument = true));
    await frames(page, 30);
    await expect(page).toHaveURL(/\/moon$/);
    await expect(world(page)).not.toHaveAttribute("data-found", /pad/);
    await page.evaluate(() => {
      const w = window as unknown as { __arrived?: string; __moonModes: string[] };
      const moon = document.querySelector<HTMLElement>("[data-testid=moon-world]")!;
      w.__moonModes = [moon.dataset.mode!];
      new MutationObserver(() => {
        if (moon.dataset.mode !== w.__moonModes.at(-1)) w.__moonModes.push(moon.dataset.mode!);
      }).observe(moon, { attributes: true, attributeFilter: ["data-mode"] });
      const seen = new MutationObserver(() => {
        const g = document.querySelector<HTMLElement>("[data-testid=galaxy-world]");
        if (g?.dataset.mode !== "arrive" || !g.dataset.pos) return;
        w.__arrived = g.dataset.pos;
        seen.disconnect();
      });
      seen.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-mode", "data-pos"] });
    });
    await page.keyboard.down("Space");
    await expect(world(page)).toHaveAttribute("data-found", /pad/);
    await page.keyboard.up("Space");
    await within(page, "the lift crosses into the galaxy", async () => /\/galaxy$/.test(page.url()), seconds(30));
    await expect(page).toHaveURL(/\/galaxy$/);
    expect(await page.evaluate(() => (window as unknown as { __moonModes: string[] }).__moonModes), "the pad lifts you in launch, straight from play").toEqual(["play", "launch"]);
    const galaxy = page.getByTestId("galaxy-world");
    await expect(galaxy).toHaveAttribute("data-mode", "arrive");
    const feet = (await page.evaluate(() => (window as unknown as { __arrived: string }).__arrived)).split(" ").map(Number);
    const pad = await page.evaluate(async (path) => (await import(path)).frameOf("moon-pad", "galaxy"), "/src/engine/portals.ts");
    const rel = feet.map((c, i) => c - pad.origin[i]);
    const up = rel.reduce((sum, c, i) => sum + c * pad.up[i], 0);
    const aside = Math.hypot(...rel.map((c, i) => c - up * pad.up[i]));
    expect(up).toBeGreaterThan(55);
    expect(aside).toBeLessThan(4);
    expect(await sameDocument(page)).toBe(true);
    expect(await page.evaluate(() => window.__realm!.stats().crossings)).toBe(1);
    expect(await lastHandoff(page)).toBeNull();
    expect(await page.getByTestId("handoff-overlay").count()).toBe(0);
    await expect(page.getByTestId("galaxy-canvas")).toBeVisible();
    await expect(page.getByText("every lamp went out")).toBeVisible();
    await within(page, "the galaxy line fades in", async () => (await linePeak(page, "every lamp went out")) > 0.5, seconds(5));
    await expect(page.getByRole("heading", { name: "the shoal" })).toHaveCount(0);
    await within(page, "you land on Wick and play", async () => (await galaxy.getAttribute("data-mode")) === "play", RIDE_FRAMES);
    await expect(galaxy).toHaveAttribute("data-planet", "wick");
  });

  test("the open pad flings a rock dropped on it, winds up and bounces you while you stand, and a jump in the bounce launches you", { tag: "@realtime" }, async ({ page }) => {
    await standAt(page, "pad");
    await expect(world(page)).toHaveAttribute("data-armed", "1");
    await expect(world(page)).toHaveAttribute("data-ring", "whole");
    const spot = await padSpot(page);
    await page.evaluate((p) => window.__moon!.drop("rock", 0, p), spot.drop);
    await inFrames(page, seconds(10), "the pad flings the rock over 3 m", async () => (await rockRise(page, spot)) > 3);
    await until(page, "the galaxy streams in", (s) => s.ready.includes("galaxy"), STREAM_FRAMES);
    await inFrames(page, seconds(20), "the pad bounces you", async () => (await num(page, "hops")) > 0);
    await expect(page).toHaveURL(/\/moon$/);
    await expect(world(page)).not.toHaveAttribute("data-found", /pad/);
    await withinFrames(page, seconds(20), "grounded", "false");
    await page.evaluate(() => {
      const moon = document.querySelector<HTMLElement>("[data-testid=moon-world]")!;
      const w = window as unknown as { __launch?: { hops: number; sputters: number } };
      const seen = new MutationObserver(() => {
        if (moon.dataset.mode !== "launch") return;
        w.__launch = { hops: Number(moon.dataset.hops), sputters: Number(moon.dataset.sputters) };
        seen.disconnect();
      });
      seen.observe(moon, { attributes: true, attributeFilter: ["data-mode"] });
    });
    const launch = () => page.evaluate(() => (window as unknown as { __launch?: { hops: number; sputters: number } }).__launch ?? null);
    await page.keyboard.down("Space");
    await within(page, "the jump launches you", async () => !!(await launch()), seconds(7));
    await page.keyboard.up("Space");
    const at = (await launch())!;
    expect(at.hops).toBeGreaterThan(0);
    expect(at.sputters).toBe(0);
  });

  test("the escape pod from the station drops onto the pod site, opens, and stays there on the next visit", async ({ page }) => {
    await openMoon(page);
    await page.evaluate(() => window.__moon!.pod({ edge: "pod", phase: "ride", offset: [0, -369.2, 31.7], yaw: 0.2, pitch: -0.3, velocity: [0, -176.4, 6.7] }));
    await expect(world(page)).toHaveAttribute("data-mode", "pod");
    await withinFrames(page, seconds(20), "pod", "landed");
    await withinFrames(page, seconds(10), "mode", "play");
    await withinFrames(page, seconds(5), "grounded", "true");
    const site = await page.evaluate(async () => {
      const [t, v] = await Promise.all(["/src/worlds/moon/terrain.ts", "/src/worlds/moon/vec.ts"].map((path) => import(path)));
      return v.scale(v.normalize(t.POD_SITE), t.surfaceRadius(v.normalize(t.POD_SITE)));
    });
    const feet = await position(page);
    expect(Math.hypot(...feet.map((n, i) => n - site[i]))).toBeLessThan(4.6);
    await page.evaluate(() => sessionStorage.clear());
    await openMoon(page);
    await expect(world(page)).toHaveAttribute("data-pod", "landed");
  });

  test("coming down from the galaxy lands you on the launch pad", async ({ page }) => {
    await arriveBy(page, { edge: "moon-pad", offset: [0, 40, 0], yaw: 0, pitch: -0.4, velocity: [0, -20, 0] });
    await expect(world(page)).toHaveAttribute("data-mode", "descend");
    expect(await page.evaluate(() => history.state?.handoff ?? null)).toBeNull();
    await withinFrames(page, seconds(15), "mode", "play");
    await expect(world(page)).toHaveAttribute("data-place", "pad");
    await withinFrames(page, seconds(5), "grounded", "true");
  });

  test("Back returns you where you stood and the way you faced, without the arrival", async ({ page }) => {
    await play(page);
    await page.keyboard.down("KeyW");
    await inFrames(page, 200, "walked 4 m", async () => (await num(page, "walked")) > 4);
    await page.keyboard.up("KeyW");
    await frames(page, 16);
    await turnView(page, 700, 0);
    await frames(page, 10);
    const before = await position(page);
    const facing = (await stat(page, "look"))!.split(" ").map(Number);
    await freeMouse(page);
    await page.getByTestId("moon-home").click();
    await expect(page).toHaveURL(/\/$/);
    await page.goBack();
    await moonReady(page);
    await expect(world(page)).toHaveAttribute("data-mode", "play");
    const after = await position(page);
    expect(Math.hypot(...after.map((n, i) => n - before[i]))).toBeLessThan(0.5);
    const now = (await stat(page, "look"))!.split(" ").map(Number);
    expect(now.reduce((sum, n, i) => sum + n * facing[i], 0)).toBeGreaterThan(0.95);
  });

  test("the lamp post by the hatch shows no name and takes your flag on a click", async ({ page }) => {
    await play(page);
    const [x, y, z, ax, ay, az] = await probe(page, (m) => m.mast()) as number[];
    const base: Point = [x, y, z];
    const n = Math.hypot(x, y, z);
    const up = base.map((c) => c / n);
    await probe(page, (m, a: { base: Point; away: Point }) => m.stand(a.base.map((c, i) => c + a.away[i] * 1.6) as Point, a.base), { base, away: [ax, ay, az] as Point });
    await frames(page, 60);
    await probe(page, (m, p: Point) => m.face(p), base.map((c, i) => c + up[i] * 1.1) as Point);
    await aimCentre(page);
    await expect(world(page)).toHaveAttribute("data-hover", "mast");
    await expect(page.getByTestId("interact-label")).toHaveCSS("opacity", "0");
    await clickCentre(page);
    await expect(world(page)).toHaveAttribute("data-flag", "mast");
    await expect(world(page)).toHaveAttribute("data-found", /flag/);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("pocket")!).found)).toContain("moon-full-mast");
  });

  test("climbing up the rungs out of the shaft brings you out onto the rim, and the lid closes behind you", async ({ page }) => {
    await onRungs(page, RUNGS_UP);
    await expect(world(page)).toHaveAttribute("data-mode", "play");
    await expect(world(page)).toHaveAttribute("data-hatch", "open");
    await page.keyboard.down("KeyW");
    await expect(world(page)).toHaveAttribute("data-climb", "rungs");
    await withinFrames(page, 200, "climb", "mantle");
    await page.keyboard.up("KeyW");
    const highest = page.evaluate(async () => {
      const [t, v] = await Promise.all(["/src/worlds/moon/terrain.ts", "/src/worlds/moon/vec.ts"].map((path) => import(path)));
      const up = v.normalize(t.HATCH);
      const base = t.surfaceRadius(up);
      const el = document.querySelector<HTMLElement>("[data-testid=moon-world]")!;
      let top = -Infinity;
      const end = Number(el.dataset.frame) + 60;
      while (Number(el.dataset.frame) < end) {
        const feet = el.dataset.pos!.split(" ").map(Number);
        top = Math.max(top, v.dot(feet, up) - base);
        await new Promise(requestAnimationFrame);
      }
      return top;
    });
    await withinFrames(page, 120, "climb", "");
    expect(await highest).toBeLessThan(1.2);
    await withinFrames(page, 120, "grounded", "true");
    await expect(world(page)).toHaveAttribute("data-place", "hatch");
    await withinFrames(page, 120, "hatch", "closed");
  });

  test("looking down on the rungs, W climbs down the one shaft into the vault without a cut", async ({ page }) => {
    await onRungs(page, { ...RUNGS_UP, offset: [0.3, -1.2, 0], pitch: -0.9, velocity: [0, 0, 0] });
    await until(page, "the vault and the galaxy stream in", (s) => (["vault", "galaxy"] as const).every((id) => s.ready.includes(id)), STREAM_FRAMES);
    await page.keyboard.down("KeyW");
    await expect(world(page)).toHaveAttribute("data-climb", "rungs");
    await within(page, "you reach the vault", async () => /\/vault$/.test(page.url()), seconds(30));
    await expect(page).toHaveURL(/\/vault$/);
    const at = await page.evaluate(() => window.__vault!.where());
    await within(page, "you climb down into the vault", async () => (await page.evaluate(() => window.__vault!.where().y)) < at.y - 0.5, seconds(20));
    await page.keyboard.up("KeyW");
    expect(await sameDocument(page)).toBe(true);
    expect(await page.evaluate(() => window.__realm!.stats().crossings)).toBe(1);
    expect(await page.evaluate(() => window.__realm!.stats().loaded)).toContain("galaxy");
    expect(at.y).toBeGreaterThan(27 - 5);
    expect(at.y).toBeLessThan(27 - 2.9);
    expect(at.x).toBeGreaterThan(0.2);
    expect(await page.getByTestId("handoff-overlay").count()).toBe(0);
    await expect(page.getByTestId("vault-canvas")).toBeVisible();
  });

  test("the stage door opens onto the catwalk behind the card facing out, and walking back through it returns to the page", async ({ page }) => {
    await recordHandoffs(page);
    await arriveBy(page, STAGE_DOOR);
    await expect(world(page)).toHaveAttribute("data-mode", "play");
    await expect(world(page)).toHaveAttribute("data-place", "loft");
    await withinFrames(page, seconds(10), "grounded", "true");
    expect(await page.evaluate(() => history.state?.handoff ?? null)).toBeNull();
    const { arrive, end } = await probe(page, (m) => m.loft());
    const out = end.map((c, i) => c - arrive[i]);
    const n = Math.hypot(...out);
    const look = (await stat(page, "look"))!.split(" ").map(Number);
    expect(look.reduce((sum, c, i) => sum + (c * out[i]) / n, 0)).toBeGreaterThan(0.8);
    await frames(page, 60);
    await expect(world(page)).toHaveAttribute("data-place", "loft");
    await page.keyboard.down("KeyS");
    await inTicks(page, seconds(15), "you back out through the stage door", async () => new URL(page.url()).pathname === "/");
    await expect(page).toHaveURL(/\/$/);
    await page.keyboard.up("KeyS");
    expect(await lastHandoff(page)).toEqual(STAGE_DOOR);
    await inTicks(page, seconds(15), "the stage door shuts", async () => (await page.locator(".bs-doorwall").getAttribute("data-door")) === "shut");
    await page.goBack();
    await moonReady(page);
    await expect(world(page)).toHaveAttribute("data-place", "loft");
  });

  test("the fly line rides you down from the catwalk to the rope foot and back up again", async ({ page }) => {
    await arriveBy(page, STAGE_DOOR);
    await withinFrames(page, 120, "grounded", "true");
    const { grip, foot, end } = await probe(page, (m) => m.loft());
    await walkToRail(page, end);
    await probe(page, (m, p: Point) => m.face(p), grip);
    await aimCentre(page);
    await expect(world(page)).toHaveAttribute("data-hover", "line-top");
    await expect(page.getByTestId("interact-label")).toHaveCSS("opacity", "0");
    await clickCentre(page);
    await rideLine(page);
    await expect(world(page)).toHaveAttribute("data-place", "rope");
    await withinFrames(page, 120, "grounded", "true");
    await probe(page, (m, p: Point) => m.face(p), foot);
    await aimCentre(page);
    await expect(world(page)).toHaveAttribute("data-hover", "line-foot");
    await clickCentre(page);
    await rideLine(page);
    await expect(world(page)).toHaveAttribute("data-place", "loft");
    await withinFrames(page, 120, "grounded", "true");
  });

  test("under reduced motion the fly line fades you straight to the rope foot", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await arriveBy(page, STAGE_DOOR);
    await withinFrames(page, seconds(10), "grounded", "true");
    const { grip, end } = await probe(page, (m) => m.loft());
    await walkToRail(page, end);
    await probe(page, (m, p: Point) => m.face(p), grip);
    await aimCentre(page);
    await expect(world(page)).toHaveAttribute("data-hover", "line-top");
    await clickCentre(page);
    await withinFrames(page, seconds(3), "place", "rope");
    await expect(world(page)).toHaveAttribute("data-mode", "play");
  });

  test("the shaft holds you at the lip until the vault is ready, then crosses at its designed depth", async ({ page }) => {
    let release = () => {};
    const gate = new Promise<void>((done) => (release = done));
    await page.route(/\/src\/worlds\/vault\/engine\.ts/, async (route) => {
      await gate;
      await route.continue();
    });
    await openMoon(page);
    await page.evaluate(() => {
      const w = window as unknown as { __vaultTop?: number };
      const sample = () => {
        if (w.__vaultTop === undefined && window.__vault!) w.__vaultTop = window.__vault!.where().y;
        requestAnimationFrame(sample);
      };
      sample();
      window.__moon!.shaft({ edge: "shaft", phase: "fall", offset: [0.2, -1, -0.1], yaw: 0.4, pitch: -0.3, velocity: [0, -6, 0] });
    });
    await frames(page, 90);
    expect(await page.evaluate(() => window.__moon!.depth())).toBeCloseTo(3.1, 0);
    expect(page.url()).toMatch(/\/moon$/);
    expect(await page.evaluate(() => window.__realm!.stats().crossings)).toBe(0);
    release();
    await within(page, "you reach the vault", async () => /\/vault$/.test(page.url()), seconds(30));
    await expect(page).toHaveURL(/\/vault$/);
    await within(page, "the vault top is over 23", async () => ((await page.evaluate(() => (window as unknown as { __vaultTop?: number }).__vaultTop)) ?? 0) > 23, seconds(7));
  });

  test("turning the wheel by hand opens the hatch, falling in hands the fall to the vault, and Back returns to the open hatch", async ({ page }) => {
    await page.addInitScript(() => {
      Element.prototype.requestPointerLock = () => Promise.reject(new Error("the mouse stays free in this test"));
    });
    await page.goto("/");
    await page.evaluate(() => sessionStorage.setItem("vault:solved", "1"));
    await openMoon(page);
    await page.keyboard.press("KeyA");
    await withinFrames(page, seconds(20), "mode", "play");
    const { w, up, t, s } = await rim(page);
    await probe(page, (m, a: { w: Point; up: Point; t: Point }) => m.stand(a.w.map((x, i) => x + a.t[i] * 2.2 + a.up[i] * 0.3) as Point, a.w), { w, up, t });
    await frames(page, 72);
    await probe(page, (m, a: { w: Point; up: Point; s: Point }) => m.face(a.w.map((x, i) => x + a.s[i] * 0.45 + a.up[i] * 0.03) as Point), { w, up, s });
    await aimCentre(page);
    await withinFrames(page, seconds(5), "hover", "wheel");
    await clickCentre(page);
    await withinFrames(page, seconds(5), "wheel", "0.25");
    await turnWheel(page);
    await withinFrames(page, seconds(20), "hatch", "open");
    await expect(world(page)).toHaveAttribute("data-found", /hatch/);
    await page.evaluate(async () => {
      const [t, v] = await Promise.all(["/src/worlds/moon/terrain.ts", "/src/worlds/moon/vec.ts"].map((path) => import(path)));
      const phases: string[] = ((window as unknown as { __phases: string[] }).__phases = []);
      const sample = () => {
        const p = document.querySelector<HTMLElement>("[data-testid=vault]")?.dataset.phase;
        if (p && phases.at(-1) !== p) phases.push(p);
        requestAnimationFrame(sample);
      };
      sample();
      const up = v.normalize(t.HATCH);
      window.__moon!.stand(v.scale(up, t.surfaceRadius(up) + 0.6), v.scale(t.SPAWN, t.RADIUS));
    });
    await within(page, "you reach the vault", async () => /\/vault$/.test(page.url()), seconds(30));
    await expect(page).toHaveURL(/\/vault$/);
    await within(page, "the vault hands you a walk", async () => (await page.getByTestId("vault").getAttribute("data-phase")) === "walk", seconds(30));
    const phases = await page.evaluate(() => (window as unknown as { __phases: string[] }).__phases);
    expect(phases.slice(phases.indexOf("fall"))).toEqual(["fall", "walk"]);
    await page.goBack();
    await moonReady(page);
    await expect(world(page)).toHaveAttribute("data-mode", "play");
    await expect(world(page)).toHaveAttribute("data-place", "hatch");
    await expect(world(page)).toHaveAttribute("data-hatch", "open");
  });

  test.describe("without the vault key", () => {
    test.use({ access: "none" });

    test("the wheel gives a little, stops against its lock and springs back, and the hatch stays shut", async ({ page }) => {
      await page.addInitScript(() => {
        if (!sessionStorage.getItem("moonOnly")) localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon"] }));
        sessionStorage.setItem("moonOnly", "1");
        Element.prototype.requestPointerLock = () => Promise.reject(new Error("the mouse stays free in this test"));
      });
      await openMoon(page);
      await page.keyboard.press("KeyA");
      await withinFrames(page, seconds(20), "mode", "play");
      const { w, up, t, s } = await rim(page);
      await probe(page, (m, a: { w: Point; up: Point; t: Point }) => m.stand(a.w.map((x, i) => x + a.t[i] * 2.2 + a.up[i] * 0.3) as Point, a.w), { w, up, t });
      await frames(page, 20);
      await probe(page, (m, a: { w: Point; up: Point; s: Point }) => m.face(a.w.map((x, i) => x + a.s[i] * 0.45 + a.up[i] * 0.03) as Point), { w, up, s });
      await aimCentre(page);
      await withinFrames(page, seconds(5), "hover", "wheel");
      await turnWheel(page, 24);
      await expect(world(page)).toHaveAttribute("data-hatch", "closed");
      expect(Number(await stat(page, "wheel"))).toBeLessThan(0.06);
      await withinFrames(page, seconds(5), "wheel", "0.00");
      await clickCentre(page);
      await frames(page, 10);
      expect(Number(await stat(page, "wheel"))).toBeLessThan(0.06);
      await withinFrames(page, seconds(5), "wheel", "0.00");
      await expect(world(page)).toHaveAttribute("data-hatch", "closed");
    });
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test("the left thumb walks and the Jump button jumps", async ({ page }) => {
      await openMoon(page);
      await withinFrames(page, seconds(30), "mode", "play");
      await withinFrames(page, seconds(20), "grounded", "true");
      await touchControlsUp(page);
      const button = (await page.getByTestId("touch-jump").boundingBox())!;
      const [jx, jy] = [button.x + button.width / 2, button.y + button.height / 2];
      await touch(page, "pointerdown", jx, jy);
      await inFrames(page, seconds(7), "one jump", async () => (await num(page, "jumps")) === 1);
      await touch(page, "pointerup", jx, jy);
      await withinFrames(page, seconds(15), "grounded", "true");
      await touch(page, "pointerdown", 80, 700);
      await touch(page, "pointermove", 80, 620);
      await inFrames(page, seconds(15), "walked 1 m", async () => (await num(page, "walked")) > 1);
      await touch(page, "pointerup", 80, 620);
    });

    test("arriving by tapping the moon on home, the left thumb still walks", async ({ page }) => {
      await page.goto("/");
      const moon = page.getByTestId("moon").first();
      await expect(moon).toBeVisible({ timeout: 20_000 });
      for (let i = 0; i < 10 && !page.url().endsWith("/moon"); i++) {
        const b = (await moon.boundingBox())!;
        await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
        await page.waitForTimeout(500);
      }
      await inTicks(page, seconds(10), "the tap flies you to the moon", async () => /\/moon$/.test(page.url()));
      await expect(page).toHaveURL(/\/moon$/);
      await withinFrames(page, seconds(60), "mode", "play");
      await withinFrames(page, seconds(20), "grounded", "true");
      expect(await page.evaluate(() => !!document.pointerLockElement)).toBe(false);
      await touchControlsUp(page);
      const cdp = await page.context().newCDPSession(page);
      const finger = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ id: 3, x, y }] });
      await finger("touchStart", 80, 700);
      for (let y = 690; y >= 620; y -= 10) await finger("touchMove", 80, y);
      await inFrames(page, seconds(15), "walked 1 m", async () => (await num(page, "walked")) > 1);
      await finger("touchEnd", 80, 620);
    });
  });

  test("reduced motion skips the descent and starts on the ground", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openMoon(page);
    await expect(world(page)).toHaveAttribute("data-mode", "play");
    await expect(world(page)).toHaveAttribute("data-grounded", "true");
  });

  test("pauses while the tab is hidden", async ({ page }) => {
    await play(page);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const before = await stat(page, "frame");
    await page.waitForTimeout(600);
    expect(await stat(page, "frame")).toBe(before);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect.poll(() => stat(page, "frame")).not.toBe(before);
  });

  test("Home returns to the site and leaves nothing running", async ({ page }) => {
    await play(page);
    const root = await world(page).elementHandle();
    const canvas = await page.getByTestId("moon-canvas").elementHandle();
    await freeMouse(page);
    await page.getByTestId("moon-home").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
    await expect(world(page)).toHaveCount(0);
    const frame = await root!.evaluate((el: HTMLElement) => el.dataset.frame);
    await page.waitForTimeout(600);
    expect(await root!.evaluate((el: HTMLElement) => el.dataset.frame)).toBe(frame);
    expect(await canvas!.evaluate((el: HTMLCanvasElement) => el.getContext("webgl2")!.isContextLost())).toBe(true);
    await expect(page.getByTestId("realm")).toHaveCount(0);
  });
});

test.describe("the moon without keys", () => {
  test.describe.configure({ timeout: LONG });
  test.use({ access: "none" });

  test("without the lighthouse word, walking through the henge beacon leaves you on the moon", async ({ page }) => {
    await play(page);
    await nearBeacon(page);
    await expect(world(page)).toHaveAttribute("data-beacon", "");
    await page.keyboard.down("KeyW");
    await frames(page, 150);
    await page.keyboard.up("KeyW");
    await frames(page, 90);
    await expect(page).toHaveURL(/\/moon$/);
    await expect(world(page)).toHaveAttribute("data-grounded", "true");
  });

  test("the launch pad has a piece missing and only sputters when you step on it, drop a rock on it or jump on it, and never bounces or launches you", { tag: "@realtime" }, async ({ page }) => {
    await standAt(page, "pad");
    await expect(world(page)).toHaveAttribute("data-armed", "1");
    await expect(world(page)).toHaveAttribute("data-ring", "gap");
    await inFrames(page, seconds(7), "one sputter", async () => (await num(page, "sputters")) === 1);
    await frames(page, 150);
    expect(await num(page, "hops")).toBe(0);
    const spot = await padSpot(page);
    await page.evaluate((p) => window.__moon!.drop("rock", 0, p), spot.drop);
    await inFrames(page, seconds(10), "two sputters", async () => (await num(page, "sputters")) === 2);
    await frames(page, 90);
    expect(await rockRise(page, spot)).toBeLessThan(1);
    await page.evaluate(() => {
      const d = document.querySelector<HTMLElement>("[data-testid=moon-world]")!.dataset;
      const seen = { aloft: [] as number[] };
      (window as unknown as { __pad: typeof seen }).__pad = seen;
      const jumps = Number(d.jumps);
      const step = () => {
        if (Number(d.jumps) > jumps && d.grounded === "false") seen.aloft.push(Number(d.sputters));
        if (!seen.aloft.length || d.grounded === "false") requestAnimationFrame(step);
      };
      step();
    });
    await jump(page);
    await withinFrames(page, 300, "grounded", "true");
    const aloft = await page.evaluate(() => [...new Set((window as unknown as { __pad: { aloft: number[] } }).__pad.aloft)]);
    expect(aloft, "the jump sputters once on takeoff").toEqual([3]);
    expect(await num(page, "sputters"), "and once more as you land back on the pad").toBe(4);
    await expect(world(page)).toHaveAttribute("data-mode", "play");
    await expect(world(page)).not.toHaveAttribute("data-found", /pad/);
    await expect(page).toHaveURL(/\/moon$/);
    expect(await num(page, "hops")).toBe(0);
  });
});

async function arrivalLight(page: Page) {
  await page.goto("/moon");
  await moonReady(page);
  await withinFrames(page, seconds(20), "mode", "play");
  await frames(page, 30);
  const first = (await page.evaluate(() => (window.__moon as unknown as { guide(): Point[] }).guide()[0])) as Point;
  const [x, y] = (await probe(page, (m, p: Point) => m.screen(p), first)) as [number, number];
  const shot = (await page.screenshot()).toString("base64");
  const rgb = await page.evaluate(async ([src, px, py]) => {
    const img = new Image();
    img.src = `data:image/png;base64,${src}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0);
    const s = (img.width / innerWidth) as number;
    const d = g.getImageData(Math.round((px as number) * s) - 2, Math.round((py as number) * s) - 2, 5, 5).data;
    const sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += d[i + k] / 25;
    return sum;
  }, [shot, x, y] as const);
  const title = await page.getByText("population: you", { exact: true }).boundingBox();
  return { x, y, rgb, title };
}

const violet = ([r, g, b]: number[]) => b > g + 25 && r > g + 5;

for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test.describe(`the guide lights at ${size.width}px`, () => {
    test.describe.configure({ timeout: LONG });
    test.use({ viewport: size });

    test("with the lighthouse word, the first violet light is in the arrival view without turning, clear of the arrival line", { tag: "@draw" }, async ({ page }) => {
      const { x, y, rgb, title } = await arrivalLight(page);
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(size.width);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(size.height);
      expect(violet(rgb), `pixel ${rgb.map(Math.round)}`).toBe(true);
      if (title) expect(y > title.y + title.height || y < title.y || x < title.x || x > title.x + title.width).toBe(true);
    });
  });

  test.describe(`the guide lights at ${size.width}px without keys`, () => {
    test.describe.configure({ timeout: LONG });
    test.use({ viewport: size, access: "none" });

    test("without the lighthouse word there is no light where the first one would be", async ({ page }) => {
      const { rgb } = await arrivalLight(page);
      await expect(world(page)).toHaveAttribute("data-guide", "");
      expect(violet(rgb), `pixel ${rgb.map(Math.round)}`).toBe(false);
    });
  });
}

test.describe("the flag and props", () => {
  test.describe.configure({ timeout: LONG });

  async function plantBy(page: Page, prop: Point, back: number, down = 300) {
    const spot = await page.evaluate(([p, d]) => {
      const up = Math.hypot(...p);
      const n = p.map((c) => c / up);
      const toSpawn = [0 - n[0] * n[1], 1 - n[1] * n[1], 0 - n[2] * n[1]];
      const l = Math.hypot(...toSpawn);
      return p.map((c, i) => c + (toSpawn[i] / l) * d + n[i] * 0.4);
    }, [prop, back] as const);
    await probe(page, (m, a: { s: Point; t: Point }) => m.stand(a.s, a.t), { s: spot as Point, t: prop });
    await withinFrames(page, 120, "grounded", "true");
    await still(page, "standing still by the prop");
    let pitched = 0;
    for (const dy of [down, 150, 150, -600, -150]) {
      await turnView(page, 0, dy);
      pitched += dy;
      await still(page, `still at pitch ${pitched}`);
      if (!(await stat(page, "hover"))) break;
    }
    expect(await stat(page, "hover"), `pitch ${pitched}`).toBe("");
    await inFrames(page, seconds(10), "the moonlet out of the aim", () => moonletClear(page));
    const before = await num(page, "refusals");
    await page.keyboard.press("KeyE");
    await inFrames(page, seconds(7), "one refusal", async () => (await num(page, "refusals")) === before + 1);
    await withinFrames(page, 120, "flag", "held");
    return stat(page, "refused");
  }

  test("the flag will not plant inside the sign at the henge, a jug tower, a jug lying on the ground or the hatch rim; it bounces back to your hand", { tag: ["@draw", "@realtime"] }, async ({ page }) => {
    await play(page);
    const sign = (await probe(page, (m) => (m as unknown as { signBase(): Point }).signBase())) as Point;
    expect(await plantBy(page, sign, 1.2)).toMatch(/sign|static/);
    const tower = (await probe(page, (m) => m.loose("jug", 0))) as Point;
    expect(await plantBy(page, tower, 1.3)).toMatch(/tower|static/);
    const wheel = (await probe(page, (m) => m.wheel())) as Point;
    expect(await plantBy(page, wheel, 2.8)).toMatch(/hatch|static/);
    await probe(page, (m, p: Point) => m.drop("jug", 9, p), [2.5, 36.6, -4.5] as Point);
    await frames(page, 120);
    const jug = (await probe(page, (m) => m.loose("jug", 9))) as Point;
    expect(await plantBy(page, jug, 1, -150)).toBe("jug");
  });
});
