import { test, expect } from "../support/fixtures";
import { DEFAULT_NAME, nameEl } from "../support/site";
import type { Page } from "@playwright/test";

type Point = [number, number, number];

interface MoonProbe {
  face(p: Point): void;
  stand(p: Point, toward: Point): void;
  loose(kind: "rock" | "jug", i: number): Point;
  wheel(): Point;
  turned(): number;
  mast(): number[];
  screen(p: Point): [number, number];
  sky: { go(spot: string): void; near(item: string): Point; pad(id: string): void };
  loft(): { arrive: Point; grip: Point; foot: Point; end: Point; up: Point };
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

type Spot = "pad" | "dust" | "landing";

async function openMoon(page: Page, path = "/moon") {
  await page.goto(path);
  await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  await page.waitForFunction(() => !!window.__moon);
}

const STAGE_DOOR = { edge: "stage-door", offset: [0, 0, 0], yaw: 0, pitch: 0, velocity: [0, 0, 0] };
const RUNGS_UP = { edge: "shaft", phase: "climb", offset: [0.3, -3, 0], yaw: -Math.PI / 2, pitch: 0.5, velocity: [0, 0.6, 0] };

async function recordHandoffs(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __pushed: unknown[] };
    w.__pushed = [];
    const push = history.pushState.bind(history);
    history.pushState = (state, ...rest) => {
      w.__pushed.push(JSON.parse(JSON.stringify(state)));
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
  await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  await page.waitForFunction(() => !!window.__moon);
}

async function frames(page: Page, n: number) {
  const start = await num(page, "frame");
  await expect.poll(() => num(page, "frame"), { timeout: 60_000 }).toBeGreaterThanOrEqual(start + n);
}

async function walkToRail(page: Page, end: Point) {
  await probe(page, (m, p: Point) => m.face(p), end);
  await page.keyboard.down("KeyW");
  await expect.poll(async () => Math.hypot(...(await position(page)).map((c, i) => c - end[i])), { timeout: 60_000 }).toBeLessThan(0.7);
  await page.keyboard.up("KeyW");
}

async function rideLine(page: Page) {
  await expect(world(page)).toHaveAttribute("data-mode", "line");
  const start = await num(page, "frame");
  const state = () => page.evaluate(() => {
    const d = document.querySelector<HTMLElement>("[data-testid=moon-world]")!.dataset;
    return { mode: d.mode, frame: Number(d.frame) };
  });
  await expect.poll(async () => {
    const s = await state();
    return s.mode === "play" ? "landed" : s.frame - start > 1200 ? "late" : "riding";
  }, { timeout: 170_000 }).not.toBe("riding");
  expect((await state()).mode).toBe("play");
}

async function jump(page: Page) {
  const before = await num(page, "jumps");
  await page.keyboard.down("Space");
  await expect.poll(() => num(page, "jumps"), { timeout: 2_000 }).toBeGreaterThan(before);
  await page.keyboard.up("Space");
}

async function play(page: Page) {
  await openMoon(page);
  await page.keyboard.press("KeyA");
  await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
  await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 20_000 });
  await expect.poll(() => page.evaluate(() => window.__look!.locked)).toBe(true);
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
    } else face(t.SPAWN, v.surfacePoint(t.SPAWN, t.SPAWN_HEADING, 0.1), 0);
  }, spot);
  await openMoon(page);
  await expect(world(page)).toHaveAttribute("data-mode", "play");
  await page.keyboard.press("KeyA");
}

const probe = <T>(page: Page, fn: (m: MoonProbe, arg: T) => unknown, arg?: T) =>
  page.evaluate(([src, a]) => new Function("m", "a", `return (${src})(m, a)`)(window.__moon, a), [fn.toString(), arg] as const);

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

async function turnWheel(page: Page) {
  const r = await rim(page);
  let [x, y] = centre(page);
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let k = 0; k < 160 && (await stat(page, "hatch")) === "closed"; k++) {
    const [dx, dy] = (await probe(
      page,
      (m, a: { w: Point; up: Point; t: Point; s: Point }) => {
        const at = (angle: number) =>
          m.screen(a.w.map((x, i) => x + (a.s[i] * Math.cos(angle) + a.t[i] * Math.sin(angle)) * 0.45 + a.up[i] * 0.03) as Point);
        const here = -m.turned();
        const [p, q] = [at(here), at(here + 0.25)];
        return [q[0] - p[0], q[1] - p[1]];
      },
      r,
    )) as [number, number];
    x += dx;
    y += dy;
    await page.mouse.move(x, y);
  }
  await page.mouse.up();
}

async function jumpOnSling(page: Page) {
  await page.evaluate(async (path) => {
    const L = await import(path);
    const at = L.SLING_AT.clone().add(L.LANDINGS.moon.at.clone().sub(L.SLING_AT).setLength(1));
    window.__moon!.stand(at.toArray(), L.SLING_AT.toArray());
  }, "/src/worlds/moon/sky/layout.ts");
  await page.waitForTimeout(600);
  await expect(world(page)).toHaveAttribute("data-grounded", "true");
  expect(await stat(page, "sky")).toBe("");
  await jump(page);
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

const touch = (page: Page, type: "pointerdown" | "pointermove" | "pointerup", x: number, y: number, target = "[data-testid=moon-world]") =>
  page.evaluate(
    ([type, x, y, target]) => {
      const event = new PointerEvent(type as string, { pointerId: 7, pointerType: "touch", clientX: x as number, clientY: y as number, bubbles: true });
      (type === "pointermove" ? window : document.querySelector(target as string)!).dispatchEvent(event);
    },
    [type, x, y, target],
  );

test.describe("the moon", () => {
  test.slow();

  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    test(`loads and draws the moon at ${viewport.width}px with nothing on screen but Home, sound and the pocket`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openMoon(page);
      await expect(page.getByTestId("moon-home")).toBeVisible();
      await expect.poll(() => distinctColors(page), { timeout: 15_000 }).toBeGreaterThan(12);
      await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
      await expect.poll(() => distinctColors(page)).toBeGreaterThan(12);
      await expect(page).toHaveTitle(/moon/i);
      for (const id of ["moon-help-toggle", "moon-help", "moon-compass", "moon-log", "moon-prompt", "moon-act", "moon-toast"]) await expect(page.getByTestId(id)).toHaveCount(0);
      await expect(page.getByTestId("interact-label")).toHaveCSS("opacity", "0");
    });
  }

  test("walking moves you across the surface and leaves footprints", async ({ page }) => {
    await play(page);
    await page.keyboard.down("KeyW");
    await expect.poll(() => num(page, "walked"), { timeout: 15_000 }).toBeGreaterThan(2);
    await page.keyboard.up("KeyW");
    expect(await num(page, "prints")).toBeGreaterThan(0);
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 5_000 });
  });

  test("space jumps in low gravity and lands again", async ({ page }) => {
    await play(page);
    await page.keyboard.down("Space");
    await expect(world(page)).toHaveAttribute("data-grounded", "false");
    expect(await num(page, "jumps")).toBe(1);
    await page.keyboard.up("Space");
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 15_000 });
  });

  test("look turns through the crosshair, and clicking at the sky plants the flag in front of you", async ({ page }) => {
    await play(page);
    await expect(page.getByTestId("crosshair")).toHaveCSS("opacity", "1");
    await turnView(page, 0, -300);
    const before = await stat(page, "look");
    await turnView(page, 200, 0);
    let settled = before;
    await expect
      .poll(async () => {
        const now = await stat(page, "look");
        const still = now === settled && now !== before;
        settled = now;
        return still;
      }, { intervals: [150] })
      .toBe(true);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(400);
    expect(await stat(page, "look")).toBe(settled);
    await expect(world(page)).toHaveAttribute("data-flag", "planted");
    await expect(world(page)).toHaveAttribute("data-held", "");
  });

  test("Esc frees the mouse, the cursor aims again, moving it still turns, and the view holds still once it stops", async ({ page }) => {
    await play(page);
    await freeMouse(page);
    const before = await stat(page, "look");
    await page.mouse.move(700, 450);
    await page.mouse.move(760, 450);
    await expect(world(page)).toHaveAttribute("data-aim", "cursor");
    await expect(page.getByTestId("crosshair")).toHaveCSS("opacity", "0");
    let last = before;
    await expect
      .poll(async () => {
        const now = await stat(page, "look");
        const settled = now === last && now !== before;
        last = now;
        return settled;
      }, { intervals: [150] })
      .toBe(true);
    await page.waitForTimeout(600);
    expect(await stat(page, "look")).toBe(last);
  });

  test("after clicking Sound, Space still jumps and M toggles the sound", async ({ page }) => {
    await play(page);
    const mute = page.getByTestId("moon-mute");
    await freeMouse(page);
    await mute.click();
    await expect(mute).toHaveAttribute("aria-pressed", "true");
    await jump(page);
    await expect.poll(() => num(page, "jumps")).toBe(1);
    await page.keyboard.press("KeyM");
    await expect(mute).toHaveAttribute("aria-pressed", "false");
  });

  test("clicking the ground in reach plants the flag there, E does nothing, and clicking the flag pulls it up", async ({ page }) => {
    await play(page);
    await turnView(page, 0, 360);
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(200);
    await expect(world(page)).toHaveAttribute("data-flag", "held");
    await clickCentre(page);
    await expect(world(page)).toHaveAttribute("data-flag", "planted");
    await expect(world(page)).toHaveAttribute("data-found", /flag/);
    await expect(world(page)).toHaveAttribute("data-hover", "flag", { timeout: 5_000 });
    await expect(page.getByTestId("interact-label")).toHaveText("Your flag");
    await clickCentre(page);
    await expect(world(page)).toHaveAttribute("data-flag", "held");
  });

  test("a rock under the crosshair shows its name, picks up on a click and flies on the next", async ({ page }) => {
    await play(page);
    const rock = (await probe(page, (m) => m.loose("rock", 0))) as Point;
    await probe(page, (m, r: Point) => m.stand([r[0] + 2.2, r[1], r[2]], r), rock);
    await page.waitForTimeout(600);
    await probe(page, (m, r: Point) => m.face(r), rock);
    await aimCentre(page);
    await expect(world(page)).toHaveAttribute("data-hover", "rock-0");
    await expect(page.getByTestId("interact-label")).toHaveText("Rock");
    await clickCentre(page);
    await expect(world(page)).toHaveAttribute("data-held", "rock");
    await turnView(page, 0, -150);
    const hand = (await probe(page, (m) => m.loose("rock", 0))) as Point;
    await clickCentre(page);
    await expect(world(page)).toHaveAttribute("data-held", "");
    await expect
      .poll(
        async () => {
          const now = (await probe(page, (m) => m.loose("rock", 0))) as Point;
          return Math.hypot(now[0] - hand[0], now[1] - hand[1], now[2] - hand[2]);
        },
        { timeout: 10_000 },
      )
      .toBeGreaterThan(3);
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
    await expect(page.getByTestId("interact-label")).toHaveText("Moon dust");
    await clickCentre(page);
    await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /moon-dust/);
    await expect(world(page)).not.toHaveAttribute("data-found", /dust/);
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
    await expect.poll(() => num(page, "lit"), { timeout: 5_000 }).toBeGreaterThan(0);
    await page.keyboard.up("KeyW");
    await page.keyboard.up("ShiftLeft");
    const after = (await probe(page, (m) => m.loose("jug", 5))) as Point;
    expect(Math.hypot(after[0] - jug[0], after[1] - jug[1], after[2] - jug[2])).toBeGreaterThan(0.3);
  });

  test("standing on the launch pad does nothing until you jump on it, and then it lifts you straight up and hands you to the galaxy", async ({ page }) => {
    await recordHandoffs(page);
    await standAt(page, "pad");
    await expect(world(page)).toHaveAttribute("data-armed", "1");
    await page.waitForTimeout(3_500);
    await expect(page).toHaveURL(/\/moon$/);
    await expect(world(page)).not.toHaveAttribute("data-found", /pad/);
    await jump(page);
    await expect(world(page)).toHaveAttribute("data-found", /pad/);
    await expect(world(page)).toHaveAttribute("data-mode", "launch");
    await expect(page).toHaveURL(/\/galaxy$/, { timeout: 20_000 });
    const sent = await lastHandoff(page);
    expect(sent?.edge).toBe("moon-pad");
    expect(sent!.offset[1]).toBeGreaterThan(55);
    expect(Math.hypot(sent!.offset[0], sent!.offset[2])).toBeLessThan(1.5);
    expect(sent!.velocity[1]).toBeGreaterThan(20);
  });

  test("the escape pod from the station drops onto the pod site, opens, and stays there on the next visit", async ({ page }) => {
    await arriveBy(page, { edge: "pod", phase: "ride", t: 4.2, offset: [0, -36.9, 3.17], yaw: 0.2, pitch: -0.3, velocity: [0, -17.64, 0.67] });
    await expect(world(page)).toHaveAttribute("data-mode", "pod");
    await expect(world(page)).toHaveAttribute("data-pod", "landed", { timeout: 20_000 });
    await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 10_000 });
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 5_000 });
    const site = await page.evaluate(async () => {
      const [t, v] = await Promise.all(["/src/worlds/moon/terrain.ts", "/src/worlds/moon/vec.ts"].map((path) => import(path)));
      return v.scale(v.normalize(t.POD_SITE), t.surfaceRadius(v.normalize(t.POD_SITE)));
    });
    const feet = await position(page);
    expect(Math.hypot(...feet.map((n, i) => n - site[i]))).toBeLessThan(3);
    await page.evaluate(() => sessionStorage.clear());
    await openMoon(page);
    await expect(world(page)).toHaveAttribute("data-pod", "landed");
  });

  test("coming down from the galaxy lands you on the launch pad", async ({ page }) => {
    await arriveBy(page, { edge: "moon-pad", offset: [0, 40, 0], yaw: 0, pitch: -0.4, velocity: [0, -20, 0] });
    await expect(world(page)).toHaveAttribute("data-mode", "descend");
    expect(await page.evaluate(() => history.state?.handoff ?? null)).toBeNull();
    await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 15_000 });
    await expect(world(page)).toHaveAttribute("data-place", "pad");
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 5_000 });
  });

  test.describe("the planets", () => {
    async function flyUp(page: Page) {
      await play(page);
      await jumpOnSling(page);
      await expect(world(page)).toHaveAttribute("data-sky", "sprig", { timeout: 15_000 });
      await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
    }

    test("a jump on the ring flings you to the tiny planet, and a jump on its home pad brings you back to the moon", async ({ page }) => {
      await flyUp(page);
      expect(await num(page, "sky-flights")).toBe(1);
      await probe(page, (m) => m.sky.pad("sprig-home"));
      await page.waitForTimeout(1_500);
      expect(await num(page, "sky-flights")).toBe(1);
      await jump(page);
      await expect(world(page)).toHaveAttribute("data-sky-flights", "2", { timeout: 5_000 });
      await expect(world(page)).toHaveAttribute("data-sky", "", { timeout: 15_000 });
      await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 15_000 });
      await expect(world(page)).toHaveAttribute("data-mode", "play");
    });

    test("a jump from the top of the tiny planet rides the stream up to the hollow one", async ({ page }) => {
      await flyUp(page);
      await probe(page, (m) => m.sky.go("gap"));
      await expect(world(page)).toHaveAttribute("data-grounded", "true");
      await jump(page);
      await expect(world(page)).toHaveAttribute("data-sky", "locket", { timeout: 6_000 });
      await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 6_000 });
      await expect(world(page)).toHaveAttribute("data-sky-flying", "");
    });

    test("the echo inside the hollow planet shows its name in reach and goes into the pocket on a click", async ({ page }) => {
      await flyUp(page);
      const at = (await probe(page, (m) => m.sky.near("sky-echo"))) as Point;
      await page.waitForTimeout(500);
      await probe(page, (m, p: Point) => m.face(p), at);
      await aimCentre(page);
      await expect(world(page)).toHaveAttribute("data-hover", "sky-echo");
      await expect(page.getByTestId("interact-label")).toHaveText("Bottled echo");
      await clickCentre(page);
      await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /sky-echo/);
    });

    test("under reduced motion the ring fades you across, and a sapling held on the tiny planet grows a second tree", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await openMoon(page);
      await page.evaluate(() => {
        const p = (window as unknown as { __pocket: { give(id: string): boolean; combine(a: string, b: string): unknown; hold(id: string): void } }).__pocket;
        p.give("sky-pear");
        p.give("sky-root");
        p.combine("sky-pear", "sky-root");
        p.hold("sky-sapling");
      });
      await jumpOnSling(page);
      await expect(world(page)).toHaveAttribute("data-sky", "sprig", { timeout: 2_000 });
      await expect(world(page)).toHaveAttribute("data-sky-grove", "false");
      await clickCentre(page);
      await expect(world(page)).toHaveAttribute("data-sky-grove", "true", { timeout: 6_000 });
      await expect(page.getByTestId("pocket")).not.toHaveAttribute("data-items", /sky-sapling/);
    });
  });

  test("Back returns you where you stood and the way you faced, without the arrival", async ({ page }) => {
    await play(page);
    await page.keyboard.down("KeyW");
    await expect.poll(() => num(page, "walked"), { timeout: 15_000 }).toBeGreaterThan(4);
    await page.keyboard.up("KeyW");
    await page.waitForTimeout(800);
    await turnView(page, 700, 0);
    await page.waitForTimeout(500);
    const before = await position(page);
    const facing = (await stat(page, "look"))!.split(" ").map(Number);
    await freeMouse(page);
    await page.getByTestId("moon-home").click();
    await expect(page).toHaveURL(/\/$/);
    await page.goBack();
    await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(world(page)).toHaveAttribute("data-mode", "play");
    const after = await position(page);
    expect(Math.hypot(...after.map((n, i) => n - before[i]))).toBeLessThan(0.5);
    const now = (await stat(page, "look"))!.split(" ").map(Number);
    expect(now.reduce((sum, n, i) => sum + n * facing[i], 0)).toBeGreaterThan(0.95);
  });

  test("the lamp post by the hatch shows its name in reach and takes your flag on a click", async ({ page }) => {
    await play(page);
    const [x, y, z, ax, ay, az] = await probe(page, (m) => m.mast()) as number[];
    const base: Point = [x, y, z];
    const n = Math.hypot(x, y, z);
    const up = base.map((c) => c / n);
    await probe(page, (m, a: { base: Point; away: Point }) => m.stand(a.base.map((c, i) => c + a.away[i] * 1.6) as Point, a.base), { base, away: [ax, ay, az] as Point });
    await page.waitForTimeout(1_000);
    await probe(page, (m, p: Point) => m.face(p), base.map((c, i) => c + up[i] * 1.1) as Point);
    await aimCentre(page);
    await expect(world(page)).toHaveAttribute("data-hover", "mast");
    await expect(page.getByTestId("interact-label")).toHaveText("Lamp post");
    await clickCentre(page);
    await expect(world(page)).toHaveAttribute("data-flag", "mast");
    await expect(world(page)).toHaveAttribute("data-found", /flag/);
  });

  test("climbing up the rungs from the vault brings you out onto the rim, and the lid closes behind you", async ({ page }) => {
    await arriveBy(page, RUNGS_UP);
    await expect(world(page)).toHaveAttribute("data-mode", "play");
    await expect(world(page)).toHaveAttribute("data-hatch", "open");
    expect(await page.evaluate(() => history.state?.handoff ?? null)).toBeNull();
    await expect(page.getByTestId("handoff-overlay")).toHaveCount(0, { timeout: 5_000 });
    await page.keyboard.down("KeyW");
    await expect(world(page)).toHaveAttribute("data-climb", "rungs");
    await expect(world(page)).toHaveAttribute("data-climb", "mantle", { timeout: 15_000 });
    await page.keyboard.up("KeyW");
    const highest = page.evaluate(async () => {
      const [t, v] = await Promise.all(["/src/worlds/moon/terrain.ts", "/src/worlds/moon/vec.ts"].map((path) => import(path)));
      const up = v.normalize(t.HATCH);
      const base = t.surfaceRadius(up);
      const el = document.querySelector<HTMLElement>("[data-testid=moon-world]")!;
      let top = -Infinity;
      const end = performance.now() + 3000;
      while (performance.now() < end) {
        const feet = el.dataset.pos!.split(" ").map(Number);
        top = Math.max(top, v.dot(feet, up) - base);
        await new Promise(requestAnimationFrame);
      }
      return top;
    });
    await expect(world(page)).toHaveAttribute("data-climb", "", { timeout: 10_000 });
    expect(await highest).toBeLessThan(1.2);
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
    await expect(world(page)).toHaveAttribute("data-place", "hatch");
    await expect(world(page)).toHaveAttribute("data-hatch", "closed", { timeout: 10_000 });
  });

  test("looking down on the rungs, W climbs down and hands the climb to the vault", async ({ page }) => {
    await recordHandoffs(page);
    await arriveBy(page, { ...RUNGS_UP, offset: [0.3, -1.2, 0], pitch: -0.9, velocity: [0, 0, 0] });
    await page.keyboard.down("KeyW");
    await expect(world(page)).toHaveAttribute("data-climb", "rungs");
    await expect(page).toHaveURL(/\/vault$/, { timeout: 20_000 });
    await page.keyboard.up("KeyW");
    const sent = await lastHandoff(page);
    expect(sent?.edge).toBe("shaft");
    expect(sent?.phase).toBe("climb");
    expect(sent!.offset[1]).toBeLessThan(-3);
    expect(sent!.offset[0]).toBeGreaterThan(0.2);
    expect(sent!.velocity[1]).toBeLessThan(0);
  });

  test("the stage door opens onto the catwalk behind the card facing out, and walking back through it returns to the page", async ({ page }) => {
    await recordHandoffs(page);
    await arriveBy(page, STAGE_DOOR);
    await expect(world(page)).toHaveAttribute("data-mode", "play");
    await expect(world(page)).toHaveAttribute("data-place", "loft");
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
    expect(await page.evaluate(() => history.state?.handoff ?? null)).toBeNull();
    const { arrive, end } = await probe(page, (m) => m.loft());
    const out = end.map((c, i) => c - arrive[i]);
    const n = Math.hypot(...out);
    const look = (await stat(page, "look"))!.split(" ").map(Number);
    expect(look.reduce((sum, c, i) => sum + (c * out[i]) / n, 0)).toBeGreaterThan(0.8);
    await frames(page, 60);
    await expect(world(page)).toHaveAttribute("data-place", "loft");
    await page.keyboard.down("KeyS");
    await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });
    await page.keyboard.up("KeyS");
    expect(await lastHandoff(page)).toEqual(STAGE_DOOR);
    await expect(page.locator(".bs-doorwall")).toHaveAttribute("data-door", "shut", { timeout: 15_000 });
    await page.goBack();
    await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(world(page)).toHaveAttribute("data-place", "loft");
  });

  test("the fly line rides you down from the catwalk to the rope foot and back up again", async ({ page }) => {
    test.slow();
    await arriveBy(page, STAGE_DOOR);
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
    const { grip, foot, end } = await probe(page, (m) => m.loft());
    await walkToRail(page, end);
    await probe(page, (m, p: Point) => m.face(p), grip);
    await aimCentre(page);
    await expect(world(page)).toHaveAttribute("data-hover", "line-top");
    await expect(page.getByTestId("interact-label")).toHaveText("Fly line");
    await clickCentre(page);
    await rideLine(page);
    await expect(world(page)).toHaveAttribute("data-place", "rope");
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
    await probe(page, (m, p: Point) => m.face(p), foot);
    await aimCentre(page);
    await expect(world(page)).toHaveAttribute("data-hover", "line-foot");
    await clickCentre(page);
    await rideLine(page);
    await expect(world(page)).toHaveAttribute("data-place", "loft");
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
  });

  test("under reduced motion the fly line fades you straight to the rope foot", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await arriveBy(page, STAGE_DOOR);
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
    const { grip, end } = await probe(page, (m) => m.loft());
    await walkToRail(page, end);
    await probe(page, (m, p: Point) => m.face(p), grip);
    await aimCentre(page);
    await expect(world(page)).toHaveAttribute("data-hover", "line-top");
    await clickCentre(page);
    await expect(world(page)).toHaveAttribute("data-place", "rope", { timeout: 3_000 });
    await expect(world(page)).toHaveAttribute("data-mode", "play");
  });

  test("turning the wheel by hand opens the hatch, falling in hands the fall to the vault, and Back returns to the open hatch", async ({ page }) => {
    await page.addInitScript(() => {
      Element.prototype.requestPointerLock = () => Promise.reject(new Error("the mouse stays free in this test"));
    });
    await page.goto("/");
    await page.evaluate(() => sessionStorage.setItem("vault:solved", "1"));
    await openMoon(page);
    await page.keyboard.press("KeyA");
    await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
    const { w, up, t, s } = await rim(page);
    await probe(page, (m, a: { w: Point; up: Point; t: Point }) => m.stand(a.w.map((x, i) => x + a.t[i] * 2.2 + a.up[i] * 0.3) as Point, a.w), { w, up, t });
    await page.waitForTimeout(1200);
    await probe(page, (m, a: { w: Point; up: Point; s: Point }) => m.face(a.w.map((x, i) => x + a.s[i] * 0.45 + a.up[i] * 0.03) as Point), { w, up, s });
    await aimCentre(page);
    await expect(world(page)).toHaveAttribute("data-hover", "wheel", { timeout: 5_000 });
    await page.keyboard.press("KeyE");
    await expect(world(page)).toHaveAttribute("data-wheel", "0.00");
    await turnWheel(page);
    await expect(world(page)).toHaveAttribute("data-hatch", "open", { timeout: 20_000 });
    await expect(world(page)).toHaveAttribute("data-found", /hatch/);
    await page.evaluate(async () => {
      const [t, v] = await Promise.all(["/src/worlds/moon/terrain.ts", "/src/worlds/moon/vec.ts"].map((path) => import(path)));
      const up = v.normalize(t.HATCH);
      window.__moon!.stand(v.scale(up, t.surfaceRadius(up) + 0.6), v.scale(t.SPAWN, t.RADIUS));
    });
    await expect(page).toHaveURL(/\/vault$/, { timeout: 20_000 });
    await expect(page.getByTestId("vault")).toBeVisible();
    await page.goBack();
    await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(world(page)).toHaveAttribute("data-mode", "play");
    await expect(world(page)).toHaveAttribute("data-place", "hatch");
    await expect(world(page)).toHaveAttribute("data-hatch", "open");
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test("the left thumb walks and the Jump button jumps", async ({ page }) => {
      await openMoon(page);
      await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
      await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 20_000 });
      await touch(page, "pointerdown", 0, 0, "[data-testid=touch-jump]");
      await expect.poll(() => num(page, "jumps")).toBe(1);
      await touch(page, "pointerup", 0, 0, "[data-testid=touch-jump]");
      await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 15_000 });
      await touch(page, "pointerdown", 80, 700);
      await touch(page, "pointermove", 80, 620);
      await expect.poll(() => num(page, "walked"), { timeout: 15_000 }).toBeGreaterThan(1);
      await touch(page, "pointerup", 80, 620, "body");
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
    await freeMouse(page);
    await page.getByTestId("moon-home").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
    await expect(world(page)).toHaveCount(0);
    const frame = await root!.evaluate((el: HTMLElement) => el.dataset.frame);
    await page.waitForTimeout(600);
    expect(await root!.evaluate((el: HTMLElement) => el.dataset.frame)).toBe(frame);
    expect(await root!.evaluate((el: HTMLElement) => el.querySelector("canvas")!.getContext("webgl2")!.isContextLost())).toBe(true);
  });
});
