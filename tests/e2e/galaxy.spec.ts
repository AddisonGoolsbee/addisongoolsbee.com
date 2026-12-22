import { test, expect } from "../support/fixtures";
import { DEFAULT_NAME, nameEl, secretMessage } from "../support/site";
import { LONG, RIDE_FRAMES, STREAM_FRAMES, until, within } from "../support/realm";
import { LIGHTHOUSE, clearSamples, linePeak, overlaps, watchLine, watchPlacement } from "../support/lines";
import type { Page } from "@playwright/test";

interface GalaxyProbe {
  observe(): { t: number; blooms: { id: string; open: boolean; distance: number; ahead: number; right: number }[] };
  pad(id: string): boolean;
  stand(spot: string): void;
  act(steps: { keys?: string[]; ms?: number; turn?: number; pitch?: number }[]): { planet: string; grounded: boolean };
}

declare global {
  interface Window {
    __galaxy?: GalaxyProbe;
  }
}

const LINE = "every lamp went out";
const world = (page: Page) => page.getByTestId("galaxy-world");
const stat = (page: Page, key: string) => world(page).getAttribute(`data-${key}`);
const num = async (page: Page, key: string) => Number(await stat(page, key));

async function open(page: Page, path = "/galaxy") {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.removeItem("galaxy:v1");
    sessionStorage.removeItem("galaxy:here");
  });
  await page.goto(path);
  await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  await page.waitForFunction(() => !!window.__galaxy);
}

type Handed = { edge: string; offset: number[]; yaw: number; pitch: number; velocity: number[] };

async function recordPushes(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __pushed: unknown[] };
    w.__pushed = [];
    const push = history.pushState.bind(history);
    history.pushState = (state, unused, url) => {
      w.__pushed.push(structuredClone(state));
      push(state, unused, url);
    };
  });
  return () => page.evaluate(() => (window as unknown as { __pushed: { handoff?: Handed }[] }).__pushed.map((s) => s?.handoff).filter((h): h is Handed => !!h));
}

async function handIn(page: Page, handoff: Handed) {
  await page.goto("/pocket-test");
  await page.evaluate(
    ([handoff]) => {
      localStorage.removeItem("galaxy:v1");
      sessionStorage.removeItem("galaxy:here");
      const state = { handoff };
      history.pushState(state, "", "/galaxy");
      dispatchEvent(new PopStateEvent("popstate", { state }));
    },
    [handoff],
  );
  await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  await page.waitForFunction(() => !!window.__galaxy);
}

const has = (page: Page, key: string, value: string) => async () => (await stat(page, key)) === value;
const flew = (page: Page, id: string) => async () => ((await stat(page, "flown")) ?? "").split(" ").includes(id);

const gameTime = (page: Page) => page.evaluate(() => window.__galaxy!.observe().t);

async function waitGame(page: Page, seconds: number) {
  const from = await gameTime(page);
  await expect.poll(() => gameTime(page), { timeout: 60_000 }).toBeGreaterThanOrEqual(from + seconds);
}

async function leaveBy(page: Page, bloom: string) {
  await page.evaluate((id) => window.__galaxy!.pad(id), bloom);
  await waitGame(page, 0.4);
  await expect(world(page)).toHaveAttribute("data-grounded", "true");
  await jump(page);
}

async function crossTo(page: Page, place: string) {
  const ready = await until(page, `${place} streams in`, (s) => s.ready.includes(place), STREAM_FRAMES);
  const crossed = await until(page, `the ride crosses into ${place}`, (s) => s.current === place, RIDE_FRAMES);
  expect(Math.max(ready.deaths, crossed.deaths), "the ride and the wait cost no lives").toBe(0);
}

async function play(page: Page, path?: string) {
  await open(page, path);
  await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
  await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 20_000 });
}

async function jump(page: Page) {
  const before = await num(page, "jumps");
  await page.keyboard.down("Space");
  await expect.poll(() => num(page, "jumps"), { timeout: 15_000 }).toBeGreaterThan(before);
  await page.keyboard.up("Space");
}

function distinctColors(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) =>
        requestAnimationFrame(() => {
          const source = document.querySelector<HTMLCanvasElement>("[data-testid=galaxy-canvas]")!;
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

const touch = (page: Page, type: "pointerdown" | "pointermove" | "pointerup", x: number, y: number, target = "[data-testid=galaxy-world]") =>
  page.evaluate(
    ([type, x, y, target]) => {
      const event = new PointerEvent(type as string, { pointerId: 7, pointerType: "touch", clientX: x as number, clientY: y as number, bubbles: true });
      (type === "pointermove" ? window : document.querySelector(target as string)!).dispatchEvent(event);
    },
    [type, x, y, target],
  );

test.describe("the shoal", () => {
  test.slow();

  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    test(`draws Wick at ${viewport.width}px with only Home and the tally on screen`, { tag: "@draw" }, async ({ page }) => {
      await page.setViewportSize(viewport);
      await play(page);
      await expect(page).toHaveTitle(/shoal/i);
      await expect(page.getByTestId("galaxy-home")).toBeVisible();
      await expect(page.getByTestId("galaxy-tally")).toBeVisible();
      await expect.poll(() => distinctColors(page), { timeout: 15_000 }).toBeGreaterThan(12);
      await expect(world(page)).toHaveAttribute("data-planet", "wick");
    });
  }

  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    test(`a direct load at ${viewport.width}px fades in "every lamp went out"`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await watchLine(page, LINE);
      await open(page);
      await expect.poll(() => linePeak(page, LINE), { timeout: 5_000 }).toBeGreaterThan(0.5);
    });
  }

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test(`"every lamp went out" stays clear of the lighthouse through the fly-in and its fade, above the touch controls`, async ({ page }) => {
      await watchPlacement(page, LINE, { things: { lighthouse: LIGHTHOUSE } });
      await open(page);
      await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
      const line = page.getByText(LINE);
      await expect.poll(() => line.evaluate((p) => Number(getComputedStyle(p.parentElement!).opacity))).toBe(0);
      const seen = await clearSamples(page);
      expect(seen.length, "the line was up for a while").toBeGreaterThan(10);
      expect(seen.some((s) => s.things.lighthouse && s.things.lighthouse[3] > 0 && s.things.lighthouse[1] < 844), "the lighthouse came on screen while it was up").toBe(true);
      expect(seen.filter((s) => s.things.lighthouse && overlaps(s.line, s.things.lighthouse))).toEqual([]);
      expect(seen.some((s) => s.controls.length), "the touch controls were up with it").toBe(true);
      for (const s of seen) for (const c of s.controls) expect(s.line[3], "the line sits above the touch controls").toBeLessThan(c[1]);
    });
  });

  test("a launch off the moon pad hands you in high over the pad, still climbing, and flies you down onto Wick", async ({ page }) => {
    test.setTimeout(LONG);
    await watchLine(page, LINE);
    await handIn(page, { edge: "moon-pad", offset: [0, 70, 0], yaw: 0, pitch: -1.5, velocity: [0, 66.7, 0] });
    await expect(page).toHaveURL(/\/galaxy$/);
    expect(await page.evaluate(() => (history.state as { handoff?: unknown } | null)?.handoff ?? null)).toBeNull();
    await expect(world(page)).toHaveAttribute("data-arrive-edge", "moon-pad");
    expect(await num(page, "arrive-height"), "handed in over 60 m above the pad").toBeGreaterThan(60);
    expect(await num(page, "arrive-side"), "and right over it").toBeLessThan(4);
    expect(await num(page, "arrive-climb"), "still climbing").toBeGreaterThan(0);
    await expect(page.getByText(LINE)).toBeVisible();
    await expect.poll(() => linePeak(page, LINE), { timeout: 5_000 }).toBeGreaterThan(0.5);
    await expect(page.getByRole("heading", { name: "the shoal" })).toHaveCount(0);
    await within(page, "the arrival flies you down onto Wick", flew(page, "moon-pad-arrive"), RIDE_FRAMES);
    await within(page, "you land and play", has(page, "mode", "play"), RIDE_FRAMES);
    await expect(world(page)).toHaveAttribute("data-planet", "wick");
    await within(page, "you stand on Wick", has(page, "grounded", "true"), RIDE_FRAMES);
  });

  for (const [edge, spot] of [
    ["station-undock", "Perigee's airlock"],
    ["berry-launch", "the berry planet"],
  ] as const) {
    test(`a ${edge} handoff starts you by ${spot} and flies you to Wick`, async ({ page }) => {
      test.setTimeout(LONG);
      await handIn(page, { edge, offset: [0, 2, 0], yaw: 0, pitch: 0, velocity: [0, 0, -2] });
      await expect(world(page)).toHaveAttribute("data-arrive-edge", edge);
      expect(await num(page, "arrive-wick"), `handed in by ${spot}, far out from Wick`).toBeGreaterThan(90);
      await within(page, "the arrival flies you to Wick", flew(page, `${edge}-arrive`), RIDE_FRAMES);
      await within(page, "you land and play", has(page, "mode", "play"), RIDE_FRAMES);
      await expect(world(page)).toHaveAttribute("data-planet", "wick");
      await within(page, "you stand on Wick", has(page, "grounded", "true"), RIDE_FRAMES);
    });
  }

  test("walking moves you round the planet and Space jumps and lands", async ({ page }) => {
    await play(page);
    const before = (await stat(page, "pos"))!;
    await page.keyboard.down("KeyW");
    await expect.poll(() => stat(page, "pos"), { timeout: 10_000 }).not.toBe(before);
    await page.keyboard.up("KeyW");
    await jump(page);
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
  });

  test("a jump on a bloom flies you across to Sprig, and Sprig's bloom flies you home", async ({ page }) => {
    await play(page);
    await page.evaluate(() => window.__galaxy!.pad("wick-sprig"));
    await page.waitForTimeout(400);
    await jump(page);
    await expect(world(page)).toHaveAttribute("data-flying", "wick-sprig");
    await expect(world(page)).toHaveAttribute("data-planet", "sprig", { timeout: 10_000 });
    await expect(world(page)).toHaveAttribute("data-flying", "", { timeout: 10_000 });
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 5_000 });
    await page.evaluate(() => window.__galaxy!.pad("sprig-home"));
    await page.waitForTimeout(400);
    await jump(page);
    await expect(world(page)).toHaveAttribute("data-planet", "wick", { timeout: 10_000 });
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
  });

  test("walking onto a bloom and waiting floats a jump cue over it, and Space launches you", { tag: "@realtime" }, async ({ page }) => {
    await play(page);
    const sprig = () => page.evaluate(() => window.__galaxy!.observe().blooms.find((b) => b.id === "wick-sprig")!);
    await page.evaluate(() => window.__galaxy!.stand("wick:sprig"));
    await waitGame(page, 0.4);
    const off = await sprig();
    expect(off.distance, "you start beside the bloom, off it").toBeGreaterThan(1.2);
    await page.evaluate((turn) => window.__galaxy!.act([{ turn }]), (Math.atan2(off.right, off.ahead) * 180) / Math.PI);
    expect(Math.abs((await sprig()).right)).toBeLessThan(0.3);
    await expect(world(page)).toHaveAttribute("data-jump-cue", "");
    await page.keyboard.down("KeyW");
    const on = await page.waitForFunction(
      () => {
        const o = window.__galaxy!.observe();
        return o.blooms.find((b) => b.id === "wick-sprig")!.distance < 0.6 && o.t;
      },
      null,
      { polling: "raf", timeout: 10_000 },
    );
    await page.keyboard.up("KeyW");
    const reached = (await on.jsonValue()) as number;
    await expect(world(page)).toHaveAttribute("data-grounded", "true");
    expect((await sprig()).distance, "you stopped on the bloom").toBeLessThan(0.9);
    await expect(world(page)).toHaveAttribute("data-jump-cue", "wick-sprig", { timeout: 10_000 });
    const shown = await gameTime(page);
    expect(shown - reached, "the cue waits about 1.2 s").toBeGreaterThan(1);
    expect(shown - reached).toBeLessThan(2.5);
    await expect(world(page)).toHaveAttribute("data-flying", "");
    await jump(page);
    await expect(world(page)).toHaveAttribute("data-flying", "wick-sprig");
    await expect(world(page)).toHaveAttribute("data-jump-cue", "");
  });

  test("a ground pound breaks Sprig's crate and the lamp inside lights", { tag: "@realtime" }, async ({ page }) => {
    await play(page);
    await page.evaluate(() => window.__galaxy!.stand("sprig:crate"));
    await expect(world(page)).toHaveAttribute("data-lit", "0");
    await page.evaluate(() => window.__galaxy!.act([{ keys: ["Space"], ms: 300 }, { keys: ["KeyC"], ms: 700 }, { ms: 400 }, { keys: ["KeyW"], ms: 500 }, { ms: 300 }]));
    await expect(world(page)).toHaveAttribute("data-lit", "1", { timeout: 5_000 });
    await expect(secretMessage(page)).not.toHaveText("");
    await expect(secretMessage(page)).toHaveCSS("opacity", "1");
  });

  test("the moon bloom flies you down to the moon and over the launch pad, which the moon lands you on, without a cut", async ({ page }) => {
    test.setTimeout(LONG);
    const pushed = await recordPushes(page);
    await play(page);
    await until(page, "the moon streams in", (s) => s.ready.includes("moon"), STREAM_FRAMES);
    await page.evaluate(() => ((window as unknown as { __sameDocument: boolean }).__sameDocument = true));
    await leaveBy(page, "wick-moon");
    await expect(world(page)).toHaveAttribute("data-mode", "leave");
    await expect(world(page)).toHaveAttribute("data-flying", "wick-moon");
    await crossTo(page, "moon");
    await expect(page).toHaveURL(/\/moon$/);
    const moon = page.getByTestId("moon-world");
    await expect(moon).toHaveAttribute("data-mode", "descend");
    expect(await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument)).toBe(true);
    expect(await page.evaluate(() => window.__realm!.stats().crossings)).toBe(1);
    expect(await pushed()).toEqual([]);
    expect(await page.getByTestId("handoff-overlay").count()).toBe(0);
    await expect(page.getByTestId("moon-canvas")).toBeVisible();
    await expect(moon).toHaveAttribute("data-mode", "play", { timeout: 60_000 });
    await expect(moon).toHaveAttribute("data-place", "pad");
  });

  test("the card bloom flies you into the bio card and hands off to the home page", async ({ page }) => {
    test.setTimeout(LONG);
    const pushed = await recordPushes(page);
    await play(page);
    await leaveBy(page, "wick-card");
    await within(page, "the card bloom launches you", flew(page, "wick-card"), RIDE_FRAMES);
    let first: number | null = null;
    for (;;) {
      const s = await page.evaluate(() => ({ path: location.pathname, frame: window.__realm?.stats().frame ?? null }));
      if (s.path === "/") break;
      expect(s.frame, "the realm runs until the card hands off").not.toBeNull();
      first ??= s.frame!;
      expect(s.frame! - first, `the card ride hands off within ${RIDE_FRAMES} frames`).toBeLessThan(RIDE_FRAMES);
      await page.waitForTimeout(250);
    }
    const [h] = await pushed();
    expect(h.edge).toBe("card");
    [0, 0, 6].forEach((x, i) => expect(h.offset[i]).toBeCloseTo(x, 0));
    expect(h.velocity[2]).toBeLessThan(-5);
    await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
    await expect(world(page)).toHaveCount(0);
  });

  test("the Perigee bloom flies you up to the station, which streams in on the way, and docks you in its airlock without a cut", async ({ page }) => {
    test.setTimeout(LONG);
    const pushed = await recordPushes(page);
    await play(page);
    expect(await page.evaluate(() => window.__realm!.stats().loaded)).not.toContain("station");
    await page.evaluate(() => ((window as unknown as { __sameDocument: boolean }).__sameDocument = true));
    await leaveBy(page, "wick-perigee");
    await expect(world(page)).toHaveAttribute("data-flying", "wick-perigee");
    const streaming = await until(page, "the station starts streaming", (s) => s.loaded.includes("station"), RIDE_FRAMES);
    expect(streaming.current, "the station streams in while you are still in the galaxy").toBe("galaxy");
    await crossTo(page, "station");
    await expect(page).toHaveURL(/\/station$/);
    const station = page.getByTestId("station");
    await expect(station).toHaveAttribute("data-mode", "intro");
    expect(await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument)).toBe(true);
    expect(await page.evaluate(() => window.__realm!.stats().crossings)).toBe(1);
    expect(await pushed()).toEqual([]);
    expect(await page.getByTestId("handoff-overlay").count()).toBe(0);
    await expect(page.getByTestId("station-canvas")).toBeVisible();
    await expect(station).toHaveAttribute("data-mode", "play", { timeout: 60_000 });
    await expect(station).toHaveAttribute("data-area", "airlock");
  });

  test("the Perigee ride holds you at the airlock gate until the station is ready", async ({ page }) => {
    test.setTimeout(LONG);
    let release = () => {};
    const gate = new Promise<void>((done) => (release = done));
    await page.route(/\/src\/worlds\/station\/world\.ts/, async (route) => {
      await gate;
      await route.continue();
    });
    await play(page);
    await leaveBy(page, "wick-perigee");
    await expect
      .poll(
        async () => {
          const at = await stat(page, "pos");
          await waitGame(page, 0.8);
          return at === (await stat(page, "pos"));
        },
        { timeout: 240_000 },
      )
      .toBe(true);
    expect(page.url()).toMatch(/\/galaxy$/);
    await expect(world(page)).toHaveAttribute("data-mode", "leave");
    expect(await page.evaluate(() => window.__realm!.stats().crossings)).toBe(0);
    await waitGame(page, 2.5);
    expect(await num(page, "deaths")).toBe(0);
    expect(page.url()).toMatch(/\/galaxy$/);
    release();
    await crossTo(page, "station");
    await expect(page).toHaveURL(/\/station$/);
    await expect(page.getByTestId("station")).toHaveAttribute("data-mode", "intro");
  });

  test.describe("before the station word", () => {
    test.use({ access: "none" });

    test("the Perigee bloom stays shut and keeps you on Wick, then opens and docks you once the station key is held", async ({ page }) => {
      test.setTimeout(LONG);
      await page.addInitScript(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon", "galaxy"] })));
      await play(page);
      const bloomOpen = () => page.evaluate(() => window.__galaxy!.observe().blooms.find((b) => b.id === "wick-perigee")?.open);
      await leaveBy(page, "wick-perigee");
      expect(await bloomOpen()).toBe(false);
      await waitGame(page, 3);
      await expect(world(page)).toHaveAttribute("data-planet", "wick");
      await expect(world(page)).toHaveAttribute("data-mode", "play");
      expect(await num(page, "deaths")).toBe(0);
      await page.evaluate(() => {
        localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon", "galaxy", "station"] }));
        dispatchEvent(new StorageEvent("storage", { key: "keys" }));
      });
      await expect.poll(bloomOpen).toBe(true);
      await expect(world(page)).toHaveAttribute("data-grounded", "true");
      await jump(page);
      await expect(world(page)).toHaveAttribute("data-flying", "wick-perigee");
      await crossTo(page, "station");
      await expect(page).toHaveURL(/\/station$/);
      await expect(page.getByTestId("station")).toHaveAttribute("data-mode", "play", { timeout: 60_000 });
      await expect(page.getByTestId("station")).toHaveAttribute("data-area", "airlock");
    });
  });

  test("with reduced motion the ring bloom hands off into the ring planet at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const pushed = await recordPushes(page);
    await play(page);
    await page.evaluate(() => window.__galaxy!.pad("wick-ring"));
    await page.waitForTimeout(300);
    await page.keyboard.down("Space");
    await expect(page).toHaveURL(/\/projects$/, { timeout: 10_000 });
    await page.keyboard.up("Space");
    expect(await pushed()).toContainEqual({ edge: "ring", offset: [0, 1, 0], yaw: 0, pitch: -1.1, velocity: [0, -8, 0] });
  });

  test("reduced motion lands a bloom jump straight on the next planet", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await play(page);
    await page.evaluate(() => window.__galaxy!.pad("wick-sprig"));
    await page.waitForTimeout(300);
    await jump(page);
    await expect(world(page)).toHaveAttribute("data-planet", "sprig", { timeout: 2_000 });
    await expect(world(page)).toHaveAttribute("data-flying", "");
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test("the left thumb walks and the Jump button jumps", async ({ page }) => {
      await play(page);
      await expect(page.getByTestId("touch-crouch")).toBeVisible();
      await touch(page, "pointerdown", 0, 0, "[data-testid=touch-jump]");
      await expect.poll(() => num(page, "jumps")).toBe(1);
      await touch(page, "pointerup", 0, 0, "[data-testid=touch-jump]");
      await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
      const before = (await stat(page, "pos"))!;
      await touch(page, "pointerdown", 80, 700);
      await touch(page, "pointermove", 80, 620);
      await expect.poll(() => stat(page, "pos"), { timeout: 10_000 }).not.toBe(before);
      await touch(page, "pointerup", 80, 620, "body");
    });
  });

  for (const size of [
    { width: 1280, height: 800, touch: false },
    { width: 390, height: 844, touch: true },
  ]) {
    test.describe(`landing on the Cube at ${size.width}x${size.height}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch });

      test("shows all six tally lamps and the arrival pad with its beam", async ({ page }) => {
        await open(page);
        await page.evaluate(() => (window as unknown as { __galaxy: { start(p: string): void } }).__galaxy.start("cube"));
        const t0 = Number(await stat(page, "t"));
        await page.waitForFunction((t) => Number(document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset.t) >= t + 1.5, t0, { polling: "raf", timeout: 60_000 });
        const seen = await page.evaluate(async (path) => {
          type Probe = { named(n: string): { parts: { at: number[] }[] }[]; inView(p: number[]): { frame: boolean; camera: boolean } };
          const g = (window as unknown as { __galaxy: Probe }).__galaxy;
          const mod = await import(/* @vite-ignore */ path);
          const pad = mod.onCube(mod.ARRIVE, 1.8, 1.4, 0.25).at;
          const beamTop = pad.clone().addScaledVector(mod.ARRIVE, 3);
          const view = (p: number[]) => {
            const v = g.inView(p);
            return v.frame && v.camera;
          };
          return { lamps: g.named("cube-tally-lamps")[0].parts.map((x) => view(x.at)), pad: view(pad.toArray()), beam: view(beamTop.toArray()) };
        }, "/src/worlds/galaxy/planets/cube.ts");
        expect(seen).toEqual({ lamps: [true, true, true, true, true, true], pad: true, beam: true });
      });
    });
  }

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
    const canvas = await page.getByTestId("galaxy-canvas").elementHandle();
    await page.evaluate(() => document.exitPointerLock());
    await page.getByTestId("galaxy-home").click();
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
