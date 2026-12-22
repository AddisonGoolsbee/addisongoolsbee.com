import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { LONG, RIDE_FRAMES, STREAM_FRAMES, realm, until, within } from "../support/realm";
import { linePeak, watchLine } from "../support/lines";

const station = (page: Page) => page.getByTestId("station");

declare global {
  interface Window {
    __stationGl: WebGL2RenderingContext[];
  }
}

async function open(page: Page, seed: { progress?: object; pocket?: object } = {}) {
  await page.addInitScript(() => {
    window.__stationGl = [];
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      const ctx = (getContext as (...a: unknown[]) => RenderingContext | null).call(this, type, ...rest);
      if (type === "webgl2" && this.dataset.testid === "station-canvas" && ctx) window.__stationGl.push(ctx as WebGL2RenderingContext);
      return ctx;
    } as typeof getContext;
  });
  await page.goto("/");
  await page.evaluate((s) => {
    localStorage.clear();
    if (s.progress) localStorage.setItem("station:v1", JSON.stringify(s.progress));
    if (s.pocket) localStorage.setItem("pocket", JSON.stringify(s.pocket));
  }, seed);
  await page.goto("/station");
  await page.waitForFunction(() => !!window.__realm, null, { timeout: 60_000 });
  await until(page, "the station builds", (s) => s.ready.includes("station"), STREAM_FRAMES);
  await expect(station(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  await page.evaluate(() => window.__station!.skipIntro());
  await expect(station(page)).toHaveAttribute("data-mode", "play");
}

const call = <T>(page: Page, fn: string, ...args: unknown[]) => page.evaluate(([f, a]) => (window.__station as unknown as Record<string, (...x: unknown[]) => T>)[f as string](...(a as unknown[])), [fn, args] as const);

async function frames(page: Page, n: number) {
  const start = Number(await station(page).getAttribute("data-frame"));
  await expect.poll(async () => Number(await station(page).getAttribute("data-frame")), { timeout: 120_000 }).toBeGreaterThanOrEqual(start + n);
}

async function aim(page: Page, pos: number[], id: string, at: string | number[] = id) {
  const v = page.viewportSize()!;
  await call(page, "place", pos, 0, 0);
  await call(page, "face", at);
  await page.mouse.move(v.width / 2, v.height / 2);
  await call(page, "face", at);
  await expect(station(page)).toHaveAttribute("data-hover", id);
}

const pressureIn = (page: Page, lo: number, hi: number, timeout = 120_000) =>
  page.waitForFunction(
    ([lo, hi]) => {
      const { pressure: p, venting } = (window.__station as unknown as { state(): { pressure: number; venting: boolean } }).state();
      return p > lo && p < hi && !venting;
    },
    [lo, hi] as const,
    { polling: "raf", timeout },
  );

async function drag(page: Page, dx: number, dy: number, release = true) {
  await page.mouse.down();
  await page.evaluate(async ([dx, dy]) => {
    const steps = 12;
    let x = innerWidth / 2;
    let y = innerHeight / 2;
    for (let i = 0; i < steps; i++) {
      x += dx / steps;
      y += dy / steps;
      dispatchEvent(new PointerEvent("pointermove", { pointerId: 1, pointerType: "mouse", isPrimary: true, clientX: x, clientY: y, movementX: dx / steps, movementY: dy / steps }));
      await new Promise((r) => requestAnimationFrame(r));
    }
  }, [dx, dy]);
  if (release) await page.mouse.up();
}

async function circle(page: Page, r: number) {
  await page.mouse.down();
  // chrome-headless-shell turns a locked page.mouse.move into a jump from 0,0 and back, so the hand's deltas go as movementX/Y.
  await page.evaluate(async (r) => {
    let last = { x: 0, y: 0 };
    for (let i = 1; i <= 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const at = { x: Math.round(r * Math.cos(a) - r), y: Math.round(r * Math.sin(a)) };
      dispatchEvent(new PointerEvent("pointermove", { pointerId: 1, pointerType: "mouse", isPrimary: true, buttons: 1, clientX: innerWidth / 2 + at.x, clientY: innerHeight / 2 + at.y, movementX: at.x - last.x, movementY: at.y - last.y }));
      last = at;
      await new Promise((r) => requestAnimationFrame(r));
    }
  }, r);
  await page.mouse.up();
}

async function touchCircle(page: Page, r: number, clockwise: boolean) {
  const cdp = await page.context().newCDPSession(page);
  const v = page.viewportSize()!;
  const [x, y] = [v.width / 2, v.height / 2];
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", px: number, py: number) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: px, y: py, id: 1 }] });
  await touch("touchStart", x, y);
  for (let i = 1; i <= 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    await touch("touchMove", x + r * Math.cos(a) - r, y + (clockwise ? 1 : -1) * r * Math.sin(a));
    await page.waitForTimeout(16);
  }
  await touch("touchEnd", x, y);
  await cdp.detach();
}

type DialLog = { frames: number; flashed: number; below: number; both: number; firstFlash: number | null; refusedAt: number | null };

async function watchDial(page: Page) {
  await page.evaluate(() => {
    type S = { dial: { flash: number; reads: number }; noted: Record<string, number> };
    const w = window as unknown as { __dial: DialLog; __station: { state(): S }; __realm: { stats(): { frame: number } } };
    const start = w.__realm.stats().frame;
    const under = () => w.__station.state().noted["airlock:under"] ?? 0;
    const before = under();
    let last = start;
    w.__dial = { frames: 0, flashed: 0, below: 0, both: 0, firstFlash: null, refusedAt: null };
    const watch = () => {
      const f = w.__realm.stats().frame;
      if (f !== last) {
        last = f;
        const { dial } = w.__station.state();
        const d = w.__dial;
        if (d.refusedAt === null && under() > before) d.refusedAt = f - start;
        if (d.refusedAt !== null) {
          d.frames++;
          const lit = dial.flash > 0.5;
          const low = dial.reads < 0.94;
          if (lit) d.flashed++;
          if (low) d.below++;
          if (lit && low) d.both++;
          if (lit && d.firstFlash === null) d.firstFlash = f - start;
        }
      }
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  });
}

const dialLog = (page: Page) => page.evaluate(() => (window as unknown as { __dial: DialLog }).__dial);

const dialLit = (page: Page) => page.waitForFunction(() => (window as unknown as { __station: { state(): { dial: { flash: number } } } }).__station.state().dial.flash > 0.5, null, { polling: "raf", timeout: 60_000 });

async function dialShows(page: Page, shot: string) {
  await within(page, "the lever dial flashes for 30 frames after the refusal", async () => (await dialLog(page)).frames >= 30, RIDE_FRAMES);
  const d = await dialLog(page);
  expect(d.refusedAt).not.toBeNull();
  expect(d.firstFlash! - d.refusedAt!).toBeLessThanOrEqual(2);
  expect(d.both).toBeGreaterThanOrEqual(30);
  expect(d.below).toBe(d.frames);
  await dialLit(page);
  await page.screenshot({ path: shot });
}

const denyTones = () => {
  const w = window as unknown as { __deny: number };
  w.__deny = 0;
  const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (this: OscillatorNode, ...a: Parameters<OscillatorNode["start"]>) {
    if (this.type === "square" && this.frequency.value === 150) w.__deny++;
    return start.apply(this, a);
  };
};

const denied = (page: Page) => page.evaluate(() => (window as unknown as { __deny: number }).__deny);

async function click(page: Page, ready?: () => boolean, prime?: () => Promise<unknown>) {
  const cdp = await page.context().newCDPSession(page);
  await prime?.();
  if (ready) await page.waitForFunction(ready, null, { polling: "raf", timeout: 300_000 });
  const v = page.viewportSize()!;
  const at = { x: v.width / 2, y: v.height / 2, button: "left" as const, clickCount: 1 };
  // page.mouse.up waits for the down to be handled; a hand doesn't.
  const down = cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", buttons: 1, ...at });
  await new Promise((r) => setTimeout(r, 80));
  await Promise.all([down, cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", buttons: 0, ...at })]);
  await cdp.detach();
}

test.describe("station", () => {
  test("paints, walks, holds the view still under a free mouse, and turns with the look", { tag: "@draw" }, async ({ page }) => {
    await open(page);
    const shot = await page.getByTestId("station-canvas").screenshot();
    expect(shot.byteLength).toBeGreaterThan(20_000);
    const before = await call<{ yaw: number }>(page, "view");
    await page.mouse.move(640, 450);
    await page.mouse.move(560, 450);
    expect((await call<{ yaw: number }>(page, "view")).yaw).toBe(before.yaw);
    await page.evaluate(() => window.__look!.move(-80, 0));
    await expect.poll(async () => (await call<{ yaw: number }>(page, "view")).yaw - before.yaw).toBeGreaterThan(0.05);
    await page.keyboard.down("KeyW");
    await expect.poll(async () => Number(await station(page).getAttribute("data-walked")), { timeout: 10_000 }).toBeGreaterThan(0.5);
    await page.keyboard.up("KeyW");
  });

  test("cycles the airlock by hand and opens the inner door", { tag: "@realtime" }, async ({ page }) => {
    test.setTimeout(LONG);
    await open(page);
    const state = () => call<{ pressure: number; wheel: number }>(page, "state");
    const stroke = async (dx: number) => {
      await aim(page, [0, 0, 2.5], "airlock-wheel", [-1.3, 1.87, 2.5]);
      await drag(page, dx, 0);
    };
    for (let i = 0; i < 8 && (await state()).wheel < 0.5; i++) await stroke(-260);
    expect((await state()).wheel).toBeGreaterThanOrEqual(0.5);
    await aim(page, [0, 0, 2.5], "airlock-wheel", [-1.3, 1.87, 2.5]);
    await pressureIn(page, 0.95, 1.0, 300_000);
    await expect(station(page)).not.toHaveAttribute("data-airlock", "equal");
    await circle(page, 70);
    await within(page, "the valve wheel settles shut", async () => (await state()).wheel <= 0.05, RIDE_FRAMES);
    const airlock = (want: string) => async () => (await station(page).getAttribute("data-airlock")) === want;
    await within(page, "the airlock settles at equal", airlock("equal"), RIDE_FRAMES);
    await aim(page, [0.3, 0, 0.45], "airlock-lever", [1.36, 1.84, 0.63]);
    await drag(page, 0, 900);
    await within(page, "the inner door opens", airlock("open"), RIDE_FRAMES);
  });

  test("a click or E on the DO NOT breaker without a fuse plays the deny sound, rattles it and lights the empty fuse socket", async ({ page }) => {
    await page.addInitScript(denyTones);
    await open(page, { progress: { airlock: true, pried: false, bay: false, on: ["lights"] } });
    const at = await call<number[]>(page, "at", "breaker-uv");
    await aim(page, [at[0] + 0.707 * 1.1, 0, at[2] - 0.707 * 1.1], "breaker-uv");
    const state = () => call<{ asking: number; uvOn: boolean; played: Record<string, number> }>(page, "state");
    expect((await state()).asking).toBe(0);
    const tones = await denied(page);
    await click(page);
    await expect.poll(async () => (await state()).asking).toBeGreaterThan(0.2);
    expect((await state()).played.deny).toBe(1);
    expect(await denied(page)).toBeGreaterThan(tones);
    await within(page, "the fuse socket goes dark", async () => (await state()).asking === 0, RIDE_FRAMES);
    await page.keyboard.press("KeyE");
    await expect.poll(async () => (await state()).played.deny).toBe(2);
    await expect.poll(async () => (await state()).asking).toBeGreaterThan(0.2);
    expect((await state()).uvOn).toBe(false);
  });

  test("picks up a box and throws it", async ({ page }) => {
    await open(page, { progress: { airlock: true, pried: false, bay: false, on: ["lights"] } });
    const id = await page.evaluate(() => {
      const list = (window.__station as unknown as { ids(): string[] }).ids();
      return list.find((x) => x.startsWith("prop-"))!;
    });
    await aim(page, [0.8, 0, 4.6], id);
    await page.mouse.down();
    await page.mouse.up();
    await expect(station(page)).toHaveAttribute("data-held", /helmet/i);
    await page.mouse.down();
    await page.mouse.up();
    await expect(station(page)).toHaveAttribute("data-held", "");
  });

  test("turns a held holey token into ice at the vending machine", async ({ page }) => {
    await open(page, { pocket: { v: 1, items: ["token"], found: ["token"], held: "token" }, progress: { airlock: true, pried: false, bay: false, on: [] } });
    await aim(page, [-0.3, 0, -10.6], "vending");
    await frames(page, 60);
    expect(await page.getByTestId("pocket").getAttribute("data-items")).toMatch(/\btoken\b/);
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /\bice\b/, { timeout: 5_000 });
    expect(await page.getByTestId("pocket").getAttribute("data-items")).not.toMatch(/\btoken\b/);
  });

  test("the LAB hatch swings open on the hub and its tube leads into the lab", async ({ page }) => {
    test.setTimeout(LONG);
    await open(page, { progress: { airlock: true, pried: false, bay: false, on: ["lights"] } });
    await aim(page, [2.97, 0, -17.03], "lab-hatch");
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(async () => (await call<{ hatch: boolean }>(page, "state")).hatch).toBe(true);
    await call(page, "place", [4.67, 0, -15.33], (-3 * Math.PI) / 4, 0);
    await page.keyboard.down("KeyW");
    await expect(page).toHaveURL(/\/lab$/, { timeout: 120_000 });
    await page.keyboard.up("KeyW");
    await expect(page.getByTestId("lab")).toHaveAttribute("data-door", "1.25");
    await expect(page.getByTestId("handoff-overlay")).toHaveCount(0, { timeout: 5_000 });
  });

  test("opens the outer door onto the docked ship and undocks into the galaxy without a cut", async ({ page }) => {
    test.setTimeout(LONG);
    await open(page, { progress: { seen: true } });
    await aim(page, [0, 0, 3.6], "outer-door");
    await page.mouse.down();
    await page.mouse.up();
    await within(page, "the outer door opens", async () => (await call<{ collar: boolean }>(page, "state")).collar, RIDE_FRAMES);
    await until(page, "the galaxy streams in", (s) => s.ready.includes("galaxy"), STREAM_FRAMES);
    await page.evaluate(() => ((window as unknown as { __sameDocument: boolean }).__sameDocument = true));
    await call(page, "place", [0, 0, 6.2], Math.PI, 0);
    await page.keyboard.down("KeyW");
    await until(page, "the collar undocks you into the galaxy", (s) => s.current === "galaxy", RIDE_FRAMES);
    await expect(page).toHaveURL(/\/galaxy$/);
    await page.keyboard.up("KeyW");
    const galaxy = page.getByTestId("galaxy-world");
    await expect(galaxy).toHaveAttribute("data-arrive-edge", "station-undock");
    expect(await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument)).toBe(true);
    expect(await page.evaluate(() => window.__realm!.stats().crossings)).toBe(1);
    expect(await page.getByTestId("handoff-overlay").count()).toBe(0);
    await expect(page.getByTestId("galaxy-canvas")).toBeVisible();
    await within(page, "the arrival flies you to Wick", async () => ((await galaxy.getAttribute("data-flown")) ?? "").split(" ").includes("station-undock-arrive"), RIDE_FRAMES);
    await within(page, "you land on Wick and play", async () => (await galaxy.getAttribute("data-mode")) === "play", RIDE_FRAMES);
    await expect(galaxy).toHaveAttribute("data-planet", "wick");
    expect(await galaxy.getAttribute("data-deaths"), "the undock flight costs no lives").toBe("0");
    await until(page, "the station unloads behind you", (s) => !s.loaded.includes("station"), RIDE_FRAMES);
  });

  test("the collar holds you at the undock line until the galaxy is ready", async ({ page }) => {
    test.setTimeout(LONG);
    let release = () => {};
    const gate = new Promise<void>((done) => (release = done));
    await page.route(/\/src\/worlds\/galaxy\/game\.ts/, async (route) => {
      await gate;
      await route.continue();
    });
    await open(page, { progress: { seen: true } });
    await page.evaluate(() => ((window as unknown as { __sameDocument: boolean }).__sameDocument = true));
    await aim(page, [0, 0, 3.6], "outer-door");
    await page.mouse.down();
    await page.mouse.up();
    await within(page, "the outer door opens", async () => (await call<{ collar: boolean }>(page, "state")).collar, RIDE_FRAMES);
    await call(page, "place", [0, 0, 6.2], Math.PI, 0);
    await page.keyboard.down("KeyW");
    await frames(page, 60);
    expect((await call<number[]>(page, "feet"))[2]).toBeCloseTo(7.6, 0);
    expect(page.url()).toMatch(/\/station$/);
    expect(await page.evaluate(() => window.__realm!.stats().crossings)).toBe(0);
    release();
    const held = () =>
      page.evaluate(() => {
        const s = window.__realm!.stats();
        return { frame: s.frame, ready: s.ready.includes("galaxy"), current: s.current, z: s.current === "station" ? (window.__station as unknown as { feet(): number[] }).feet()[2] : null };
      });
    const first = (await held()).frame;
    for (let s = await held(); !s.ready; s = await held()) {
      expect(s.frame - first, `the galaxy streams in within ${STREAM_FRAMES} frames`).toBeLessThan(STREAM_FRAMES);
      expect(s.current).toBe("station");
      expect(s.z, "the collar keeps you at the undock line").toBeCloseTo(7.6, 0);
      await page.waitForTimeout(250);
    }
    const crossed = await until(page, "the collar lets you through into the galaxy", (s) => s.current === "galaxy", RIDE_FRAMES);
    await expect(page).toHaveURL(/\/galaxy$/);
    await page.keyboard.up("KeyW");
    expect(await page.evaluate(() => window.__realm!.stats().crossings)).toBe(1);
    expect(await page.getByTestId("handoff-overlay").count()).toBe(0);
    expect(await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument)).toBe(true);
    expect(crossed.deaths, "the hold and the undock cost no lives").toBe(0);
  });

  test("pulling the pod handle rides the pod off the station and down onto the moon without a cut", async ({ page }) => {
    test.setTimeout(LONG);
    await open(page, { progress: { airlock: true, pried: false, bay: false, on: ["lights"] } });
    await call(page, "place", [-7.2, 0, -32.2], 0, 0);
    await until(page, "the moon streams in", (s) => s.ready.includes("moon"), STREAM_FRAMES);
    await page.evaluate(() => ((window as unknown as { __sameDocument: boolean }).__sameDocument = true));
    await aim(page, [-7.2, 0, -32.2], "pod-handle");
    await drag(page, 0, 600, false);
    await expect(station(page)).toHaveAttribute("data-mode", "launch");
    await page.mouse.up();
    await until(page, "the pod rides you onto the moon", (s) => s.current === "moon", RIDE_FRAMES);
    await expect(page).toHaveURL(/\/moon$/);
    const moon = page.getByTestId("moon-world");
    await expect(moon).toHaveAttribute("data-mode", "pod");
    expect(await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument)).toBe(true);
    expect(await page.evaluate(() => window.__realm!.stats().crossings)).toBe(1);
    expect(await page.getByTestId("handoff-overlay").count()).toBe(0);
    await expect(page.getByTestId("moon-canvas")).toBeVisible();
    await expect(moon).toHaveAttribute("data-pod", "landed", { timeout: 180_000 });
    await expect(moon).toHaveAttribute("data-mode", "play", { timeout: 60_000 });
  });

  test("the pod handle holds until the moon is ready", async ({ page }) => {
    test.setTimeout(LONG);
    let release = () => {};
    const gate = new Promise<void>((done) => (release = done));
    await page.route(/\/src\/worlds\/moon\/engine\.ts/, async (route) => {
      await gate;
      await route.continue();
    });
    await open(page, { progress: { airlock: true, pried: false, bay: false, on: ["lights"] } });
    await aim(page, [-7.2, 0, -32.2], "pod-handle");
    await drag(page, 0, 600, false);
    await frames(page, 60);
    await expect(station(page)).toHaveAttribute("data-mode", "play");
    release();
    await until(page, "the moon streams in", (s) => s.ready.includes("moon"), STREAM_FRAMES);
    await expect(station(page)).toHaveAttribute("data-mode", "launch", { timeout: 60_000 });
    await page.mouse.up();
    await until(page, "the pod rides you onto the moon", (s) => s.current === "moon", RIDE_FRAMES);
    await expect(page).toHaveURL(/\/moon$/);
    expect(await page.evaluate(() => window.__realm!.stats().crossings)).toBe(1);
  });

  test("a docking arrival glides in through the collar and settles in the airlock", async ({ page }) => {
    await watchLine(page, "a station, slightly derelict");
    await page.goto("/");
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem("station:v1", JSON.stringify({ seen: true }));
      history.pushState({ handoff: { edge: "station-dock", offset: [4, 6, 40], yaw: 0, pitch: -0.1, velocity: [0, 0, -6] } }, "", "/station");
      dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
    });
    await page.waitForFunction(() => !!window.__realm, null, { timeout: 60_000 });
    await until(page, "the station builds", (s) => s.ready.includes("station"), STREAM_FRAMES);
    await expect(station(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(station(page)).toHaveAttribute("data-mode", "intro");
    await expect.poll(() => linePeak(page, "a station, slightly derelict"), { timeout: 5_000 }).toBeGreaterThan(0.5);
    await expect(station(page)).toHaveAttribute("data-mode", "play", { timeout: 60_000 });
    await expect(station(page)).toHaveAttribute("data-area", "airlock");
    await expect.poll(async () => (await call<{ collar: boolean }>(page, "state")).collar, { timeout: 5_000 }).toBe(false);
  });

  test("leaves for home and stops everything", async ({ page }) => {
    await open(page);
    await page.getByTestId("station-home").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(station(page)).toHaveCount(0);
    expect(await page.evaluate(() => window.__stationGl.every((gl) => gl.isContextLost()))).toBe(true);
  });
});

test.describe("station on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  for (const [width, height] of [
    [390, 844],
    [360, 800],
  ] as const) {
    test(`facing the lever at ${width}x${height}, a refused tap on a room stuck under the band flashes the lever dial blue with its needle below the band`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height });
      await open(page);
      await call(page, "airlock", 0.85, 0);
      await within(page, "the shut room under the band reads stuck", async () => (await station(page).getAttribute("data-airlock")) === "stuck", RIDE_FRAMES);
      await frames(page, 180);
      await call(page, "place", [0.3, 0, 0.45], 0, 0);
      await call(page, "face", [1.36, 1.84, 0.63]);
      await frames(page, 2);
      await watchDial(page);
      await page.touchscreen.tap(width / 2, height / 2);
      await dialShows(page, testInfo.outputPath(`lever-dial-${width}x${height}.png`));
    });
  }


  test("a tap on the DO NOT breaker without a fuse plays the deny sound and lights the empty fuse socket", async ({ page }) => {
    await page.addInitScript(denyTones);
    await open(page, { progress: { airlock: true, pried: false, bay: false, on: ["lights"] } });
    const at = await call<number[]>(page, "at", "breaker-uv");
    await call(page, "place", [at[0] + 0.707 * 1.1, 0, at[2] - 0.707 * 1.1], 0, 0);
    await call(page, "face", "breaker-uv");
    await frames(page, 2);
    const state = () => call<{ asking: number; uvOn: boolean; played: Record<string, number> }>(page, "state");
    await page.touchscreen.tap(195, 422);
    await expect.poll(async () => (await state()).played.deny).toBe(1);
    expect(await denied(page)).toBeGreaterThan(0);
    await expect.poll(async () => (await state()).asking).toBeGreaterThan(0.2);
    expect((await state()).uvOn).toBe(false);
  });

  test("a touch circle on the valve wheel opens it, a clockwise one shuts it, and the room goes equal", async ({ page }) => {
    test.setTimeout(LONG);
    await open(page);
    const state = () => call<{ pressure: number; wheel: number; gripping: boolean }>(page, "state");
    const atWheel = async () => {
      await call(page, "place", [0, 0, 2.5], 0, 0);
      await call(page, "face", [-1.3, 1.87, 2.5]);
      await frames(page, 2);
    };
    await atWheel();
    await touchCircle(page, 70, false);
    await within(page, "the valve opens about a turn", async () => (await state()).wheel > 0.8, RIDE_FRAMES);
    await pressureIn(page, 0.95, 1.0, 300_000);
    await atWheel();
    await touchCircle(page, 70, true);
    await within(page, "the valve seats shut", async () => (await state()).wheel <= 0.05, RIDE_FRAMES);
    await within(page, "the airlock settles at equal", async () => (await station(page).getAttribute("data-airlock")) === "equal", RIDE_FRAMES);
  });

  test("a tap on the lever with the lamp green pulls it and opens the inner door", async ({ page }) => {
    test.setTimeout(LONG);
    await open(page);
    await call(page, "airlock", 1.0, 0);
    await within(page, "the airlock settles at equal", async () => (await station(page).getAttribute("data-airlock")) === "equal", RIDE_FRAMES);
    await call(page, "place", [0.3, 0, 0.45], 0, 0);
    await call(page, "face", [1.36, 1.84, 0.63]);
    await frames(page, 2);
    await page.touchscreen.tap(195, 422);
    await within(page, "the inner door opens", async () => (await station(page).getAttribute("data-airlock")) === "open", RIDE_FRAMES);
  });

  test("taps a box to pick it up", async ({ page }) => {
    await open(page, { progress: { airlock: true, pried: false, bay: false, on: ["lights"] } });
    const id = await page.evaluate(() => (window.__station as unknown as { ids(): string[] }).ids().find((x) => x.startsWith("prop-"))!);
    await call(page, "place", [0.8, 0, 4.6], 0, 0);
    await call(page, "face", id);
    await frames(page, 2);
    await page.touchscreen.tap(195, 422);
    await expect(station(page)).toHaveAttribute("data-held", /helmet/i);
  });
});

test.describe("station airlock refusals", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  for (const [width, height] of [
    [1280, 800],
    [1920, 1080],
  ] as const) {
    test(`facing the lever at ${width}x${height}, a refused pull on a room stuck under the band flashes the lever dial blue with its needle below the band`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height });
      await open(page);
      await call(page, "airlock", 0.85, 0);
      await within(page, "the shut room under the band reads stuck", async () => (await station(page).getAttribute("data-airlock")) === "stuck", RIDE_FRAMES);
      await frames(page, 180);
      await aim(page, [0.3, 0, 0.45], "airlock-lever", [1.36, 1.84, 0.63]);
      expect((await call<{ dial: { flash: number; reads: number } }>(page, "state")).dial).toMatchObject({ flash: 0 });
      await watchDial(page);
      await click(page);
      await dialShows(page, testInfo.outputPath(`lever-dial-${width}x${height}.png`));
    });
  }


  test("a refused lever shows why in the room, and the airlock opens once the gauge and valve are put right", async ({ page }, testInfo) => {
    test.setTimeout(LONG);
    await open(page);
    type Lock = { pressure: number; wheel: number; cue: Record<"over" | "under" | "open", number>; relief: number; noted: Record<string, number> };
    const state = () => call<Lock>(page, "state");
    const count = async () => {
      const n = (await state()).noted;
      return { over: n["airlock:over"] ?? 0, under: n["airlock:under"] ?? 0, open: n["airlock:open"] ?? 0 };
    };
    const lit = async () => {
      const c = (await state()).cue;
      return { over: c.over > 0, under: c.under > 0, open: c.open > 0 };
    };
    const atLever = () => aim(page, [0.3, 0, 0.45], "airlock-lever", [1.36, 1.84, 0.63]);
    const stroke = async (dx: number) => {
      await aim(page, [0, 0, 2.5], "airlock-wheel", [-1.3, 1.87, 2.5]);
      await drag(page, dx, 0);
    };
    const shoot = async (name: string, from: number[] = [-0.1, 0, 2.0], at: number[] = [-1.4, 1.62, 1.95]) => {
      await call(page, "place", from, 0, 0);
      await call(page, "face", at);
      await frames(page, 3);
      await page.screenshot({ path: testInfo.outputPath(`airlock-${name}.png`) });
    };
    const airlock = (want: string) => async () => (await station(page).getAttribute("data-airlock")) === want;

    await aim(page, [0, 0, 1.6], "airlock-door", [0, 1.5, 0]);
    await expect(page.getByTestId("interact-label")).toHaveText("Inner door");

    await atLever();
    await click(page);
    expect(await count()).toEqual({ over: 0, under: 1, open: 0 });
    expect(await lit()).toEqual({ over: false, under: true, open: false });
    await shoot("under");

    for (let i = 0; i < 4 && (await state()).wheel < 0.2; i++) await stroke(-260);
    expect((await state()).wheel).toBeGreaterThan(0.2);
    expect((await state()).pressure).toBeLessThan(0.9);
    await atLever();
    await click(page);
    expect(await count()).toEqual({ over: 0, under: 2, open: 1 });
    await shoot("under-open");

    const valve = (await state()).wheel;
    await atLever();
    await call(page, "airlock", 1.0, valve);
    await click(page);
    expect(await count()).toEqual({ over: 0, under: 2, open: 2 });
    expect(await lit()).toMatchObject({ over: false, open: true });
    await shoot("open");

    const popping = () => (window.__station as unknown as { state(): { venting: boolean } }).state().venting;
    for (let i = 0; i < 6 && (await count()).over === 0; i++) {
      await atLever();
      await click(page, popping, () => call(page, "airlock", 1.135, valve));
    }
    const overOpen = await count();
    expect(overOpen.over).toBe(1);
    expect(await lit()).toMatchObject({ over: true, open: true });
    await shoot("over-open");

    await within(page, "the over cue fades", async () => (await state()).cue.over === 0, RIDE_FRAMES);
    expect((await state()).wheel).toBeLessThanOrEqual(0.5);
    await aim(page, [0, 0, 2.5], "airlock-wheel", [-1.3, 1.87, 2.5]);
    await drag(page, 260, 0);
    await within(page, "the valve wheel settles shut", async () => (await state()).wheel <= 0.05, RIDE_FRAMES);
    await pressureIn(page, 0, 2);
    await call(page, "airlock", 1.128, 0);
    await within(page, "a shut at the top of the gauge goes equal", airlock("equal"), RIDE_FRAMES);
    expect((await state()).pressure).toBeCloseTo(1.128, 6);
    expect((await state()).relief).toBe(0);
    await shoot("equal-high");

    await aim(page, [0.6, 0, 3.7], "airlock-relief", [1.0, 2.62, 4.2]);
    await page.mouse.down();
    const vented = await page.evaluate(() => {
      for (let i = 1; i <= 3; i++) dispatchEvent(new PointerEvent("pointermove", { pointerId: 1, pointerType: "mouse", isPrimary: true, clientX: innerWidth / 2, clientY: innerHeight / 2 - i * 40, movementX: 0, movementY: -40 }));
      return (window.__station as unknown as { state(): { venting: boolean } }).state().venting;
    });
    await page.mouse.up();
    expect(vented).toBe(true);
    await within(page, "the pushed relief valve vents to the floor and the lamp comes back green", async () => (await airlock("equal")()) && Math.abs((await state()).pressure - 1.06) < 1e-6, RIDE_FRAMES);
    expect((await state()).relief).toBe(0);

    await atLever();
    await drag(page, 0, 900);
    await within(page, "the inner door opens", airlock("open"), RIDE_FRAMES);
  });

  test("a valve shut under the band lights the wheel, a refused pull lights it fully with the deny sound and a jolt, and reopening then shutting in the band goes equal", async ({ page }, testInfo) => {
    test.setTimeout(LONG);
    await page.addInitScript(denyTones);
    await open(page);
    type Lock = { pressure: number; wheel: number; wheelLit: number; jolt: number; cue: Record<"over" | "under" | "open", number>; played: Record<string, number>; noted: Record<string, number> };
    const state = () => call<Lock>(page, "state");
    const airlock = (want: string) => async () => (await station(page).getAttribute("data-airlock")) === want;
    await call(page, "airlock", 0.85, 0);
    await within(page, "the shut room under the band reads stuck", airlock("stuck"), RIDE_FRAMES);
    await expect.poll(async () => (await state()).wheelLit).toBeCloseTo(0.4, 6);

    await aim(page, [0.3, 0, 0.45], "airlock-lever", [1.36, 1.84, 0.63]);
    await page.evaluate(() => {
      const w = window as unknown as { __peak: { jolt: number; lit: number }; __station: { state(): { jolt: number; wheelLit: number } } };
      w.__peak = { jolt: 0, lit: 0 };
      const watch = () => {
        const s = w.__station.state();
        w.__peak = { jolt: Math.max(w.__peak.jolt, Math.abs(s.jolt)), lit: Math.max(w.__peak.lit, s.wheelLit) };
        requestAnimationFrame(watch);
      };
      requestAnimationFrame(watch);
    });
    const tones = await denied(page);
    await click(page);
    await call(page, "place", [-0.1, 0, 2.0], 0, 0);
    await call(page, "face", [-1.4, 1.62, 1.95]);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const litAtShot = (await state()).wheelLit;
    await page.screenshot({ path: testInfo.outputPath("wheel-lit-after-refusal.png") });
    expect(litAtShot).toBe(1);
    expect((await state()).noted["airlock:under"]).toBe(1);
    expect((await state()).played.deny).toBe(1);
    expect(await denied(page)).toBeGreaterThan(tones);
    const peak = await page.evaluate(() => (window as unknown as { __peak: { jolt: number; lit: number } }).__peak);
    expect(peak.lit).toBe(1);
    expect(peak.jolt).toBeGreaterThan(0.15);

    for (let i = 0; i < 8 && (await state()).wheel < 0.5; i++) {
      await aim(page, [0, 0, 2.5], "airlock-wheel", [-1.3, 1.87, 2.5]);
      await drag(page, -260, 0);
    }
    await expect(station(page)).toHaveAttribute("data-airlock", "filling");
    await aim(page, [0, 0, 2.5], "airlock-wheel", [-1.3, 1.87, 2.5]);
    await pressureIn(page, 0.95, 1.0, 300_000);
    await circle(page, 70);
    await within(page, "the valve wheel settles shut", async () => (await state()).wheel <= 0.05, RIDE_FRAMES);
    await within(page, "the airlock settles at equal", airlock("equal"), RIDE_FRAMES);
    expect((await state()).wheelLit).toBe(0);
  });
});

test.describe("station airlock hints", () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  const crosshair = (page: Page) => page.getByTestId("crosshair");
  const airlock = (page: Page, want: string) => async () => (await station(page).getAttribute("data-airlock")) === want;

  test("a real click on the lever with the lamp green pulls it and opens the inner door", async ({ page }) => {
    test.setTimeout(LONG);
    await open(page);
    await call(page, "airlock", 1.0, 0);
    await within(page, "the airlock settles at equal", airlock(page, "equal"), RIDE_FRAMES);
    await aim(page, [0.3, 0, 0.45], "airlock-lever", [1.36, 1.84, 0.63]);
    await expect(crosshair(page)).toHaveAttribute("data-grip", "true");
    await click(page);
    await within(page, "the inner door opens", airlock(page, "open"), RIDE_FRAMES);
    expect((await call<{ noted: Record<string, number> }>(page, "state")).noted).toEqual({});
  });

  test("on a 6x throttled page that stalls between press and release, one click nudges the wheel and one pulls the ready lever", async ({ page }) => {
    test.setTimeout(LONG);
    // Headless frames balloon to seconds once the pointer locks under throttling; the free pointer reaches the same grips.
    await page.addInitScript(() => {
      Element.prototype.requestPointerLock = (() => Promise.reject(new Error("no lock"))) as typeof Element.prototype.requestPointerLock;
    });
    await open(page);
    await call(page, "airlock", 1.0, 0);
    await within(page, "the airlock settles at equal", airlock(page, "equal"), RIDE_FRAMES);
    await page.evaluate(() => {
      const w = window as unknown as { gaps: { stamp: number; handler: number }[]; peak: number; __station: { state(): { nudge: number } } };
      w.gaps = [];
      w.peak = 0;
      let down = { stamp: 0, handler: 0 };
      addEventListener("pointerdown", (e) => (down = { stamp: e.timeStamp, handler: performance.now() }), true);
      addEventListener("pointerdown", () => {
        const end = performance.now() + 600;
        while (performance.now() < end);
      });
      addEventListener("pointerup", (e) => w.gaps.push({ stamp: e.timeStamp - down.stamp, handler: performance.now() - down.handler }), true);
      const watch = () => {
        w.peak = Math.max(w.peak, w.__station.state().nudge);
        requestAnimationFrame(watch);
      };
      requestAnimationFrame(watch);
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
    await aim(page, [0, 0, 2.5], "airlock-wheel", [-1.3, 1.45, 2.5]);
    await click(page);
    await expect.poll(() => page.evaluate(() => (window as unknown as { peak: number }).peak), { timeout: 30_000 }).toBeGreaterThan(0.1);
    await aim(page, [0.3, 0, 0.45], "airlock-lever", [1.36, 1.84, 0.63]);
    await click(page);
    await within(page, "the inner door opens", airlock(page, "open"), RIDE_FRAMES);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    const gaps = await page.evaluate(() => (window as unknown as { gaps: { stamp: number; handler: number }[] }).gaps);
    expect(gaps).toHaveLength(2);
    for (const g of gaps) {
      expect(g.stamp).toBeLessThan(350);
      expect(g.handler).toBeGreaterThan(350);
    }
  });

  test("a click on the valve wheel nudges it and springs back without turning the valve, and aiming shows a grab ring and turn arrows", async ({ page }, testInfo) => {
    test.setTimeout(LONG);
    await open(page);
    type Wheel = { wheel: number; nudge: number; arrows: number; pressure: number };
    const state = () => call<Wheel>(page, "state");
    await aim(page, [0, 0, 2.5], "airlock-wheel", [-1.3, 1.45, 2.5]);
    await expect(crosshair(page)).toHaveAttribute("data-grip", "true");
    await expect.poll(async () => (await state()).arrows, { timeout: 10_000 }).toBeGreaterThan(0.3);
    await frames(page, 3);
    await page.screenshot({ path: testInfo.outputPath("wheel-hint.png") });
    const before = await state();
    await page.evaluate(() => {
      const w = window as unknown as { peak: number; __station: { state(): { nudge: number } } };
      w.peak = 0;
      const watch = () => {
        w.peak = Math.max(w.peak, w.__station.state().nudge);
        requestAnimationFrame(watch);
      };
      requestAnimationFrame(watch);
    });
    await click(page);
    await expect.poll(() => page.evaluate(() => (window as unknown as { peak: number }).peak), { timeout: 10_000 }).toBeGreaterThan(0.1);
    await expect.poll(async () => Math.abs((await state()).nudge), { timeout: 10_000 }).toBeLessThan(0.01);
    const after = await state();
    expect(after.wheel).toBeCloseTo(before.wheel, 3);
    expect(after.pressure).toBeLessThan(0.01);
    await expect(station(page)).toHaveAttribute("data-airlock", "vacuum");
  });

  test("under a locked mouse, one clockwise circle of the hand from a rim grab, not around the hub, shuts the valve from a turn open and the room goes equal", async ({ page }) => {
    test.setTimeout(LONG);
    await open(page);
    const state = () => call<{ pressure: number; wheel: number }>(page, "state");
    await aim(page, [0, 0, 1.6], "airlock-door", [0, 1.5, 0]);
    await page.mouse.click(640, 400);
    await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(true);
    await call(page, "airlock", 0.96, 1);
    await call(page, "place", [0, 0, 2.5], 0, 0);
    await call(page, "face", [-1.3, 1.87, 2.5]);
    await expect(station(page)).toHaveAttribute("data-hover", "airlock-wheel");
    await circle(page, 70);
    expect(await page.evaluate(() => !!document.pointerLockElement)).toBe(true);
    await within(page, "the valve seats shut", async () => (await state()).wheel <= 0.15, RIDE_FRAMES);
    await within(page, "the airlock settles at equal", airlock(page, "equal"), RIDE_FRAMES);
    const { pressure } = await state();
    expect(pressure).toBeGreaterThanOrEqual(0.935);
    expect(pressure).toBeLessThanOrEqual(1.135);
    await frames(page, 90);
    expect((await state()).wheel).toBeLessThanOrEqual(0.15);
    expect((await state()).pressure).toBeCloseTo(pressure, 6);
    await expect(station(page)).toHaveAttribute("data-airlock", "equal");
  });
});
