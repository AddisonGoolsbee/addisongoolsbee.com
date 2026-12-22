import type { Page } from "@playwright/test";
import { test, expect, type Player } from "./play";
import { galaxy, type V } from "./galaxy-b";

type Where = { distance: number; ahead: number; right: number; above: number };
const hook = <T,>(page: Page, fn: string, ...args: unknown[]) => page.evaluate(([f, a]) => ((window as unknown as { __galaxy: Record<string, (...x: unknown[]) => unknown> }).__galaxy[f as string] as (...x: unknown[]) => unknown)(...(a as unknown[])), [fn, args] as const) as Promise<T>;
const where = (page: Page, p: V) => hook<Where>(page, "where", p);
const out = (w: Where) => Math.hypot(w.ahead, w.right);
const data = (page: Page) => page.getByTestId("galaxy-world").evaluate((el) => ({ ...(el as HTMLElement).dataset }) as Record<string, string>);
const shots = (name: string) => test.info().outputPath(`${name}.png`);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon", "galaxy"] })));
});

const sign = [1, 1];

async function centre(page: Page, play: Player, p: V, offset: [number, number] = [0, 0]) {
  const size = await page.evaluate(() => [innerWidth, innerHeight]);
  const fov = size[0] < size[1] ? 78 : 62;
  const f = size[1] / 2 / Math.tan((fov * Math.PI) / 360);
  let last: number[] | null = null;
  for (let i = 0; i < 12; i++) {
    const [x, y] = await hook<number[]>(page, "screen", p);
    const d = [x - size[0] / 2 - offset[0], y - size[1] / 2 - offset[1]];
    if (Math.hypot(d[0], d[1]) < 6) return true;
    if (last) for (const k of [0, 1]) if (Math.abs(last[k]) > 20 && Math.abs(d[k]) > Math.abs(last[k])) sign[k] = -sign[k];
    last = d;
    await play.look((sign[0] * Math.atan(d[0] / f) * 180) / Math.PI, (-sign[1] * Math.atan(d[1] / f) * 180) / Math.PI, 120);
    await play.sleep(120);
  }
  return false;
}

async function eyeOn(page: Page, play: Player, p: V) {
  let gap = 0;
  for (let i = 0; i < 8; i++) {
    const w = await where(page, p);
    const want = (Math.atan2(w.above - 1.62, out(w)) * 180) / Math.PI;
    const now = (await page.evaluate(() => (window as unknown as { __galaxy: { observe(): { look: { pitch: number } } } }).__galaxy.observe().look.pitch)) as number;
    if (Math.abs(now - want) < 1) return;
    if (gap && Math.abs(now - want) > Math.abs(gap)) sign[1] = -sign[1];
    gap = now - want;
    await play.look(0, -sign[1] * gap, 120);
    await play.sleep(100);
  }
}

async function recentre(page: Page, play: Player) {
  await play.release();
  await play.move(640, 400);
  await play.hold("ShiftLeft", 30);
  await play.hold("KeyS", 20);
  await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(true);
}

async function click(page: Page, play: Player) {
  await page.mouse.down();
  await play.sleep(70);
  await page.mouse.up();
}

async function grab(page: Page, play: Player, g: ReturnType<typeof galaxy>, find: () => Promise<V>, label: string, name: string) {
  expect(await g.walk(await find(), { near: 2.2 })).toBe(true);
  const stops = [2.0, 1.8, 2.2, 1.6, 2.4, 1.9, 1.7, 2.1, 1.5, 2.3];
  const tag = page.getByTestId("interact-label");
  for (let k = 0; k < stops.length; k++) {
    for (let i = 0; i < 6; i++) {
      const gap = out(await where(page, await find())) - stops[k];
      if (Math.abs(gap) < 0.15) break;
      await play.hold(gap > 0 ? "KeyW" : "KeyS", Math.min(250, Math.max(30, Math.abs(gap) * 140)));
      await play.sleep(120);
    }
    await recentre(page, play);
    const at = await find();
    await g.face(at);
    await eyeOn(page, play, at);
    await play.sleep(150);
    if ((await tag.textContent()) === label && (await tag.evaluate((e) => getComputedStyle(e).opacity)) === "1") {
      await click(page, play);
      await play.sleep(250);
      if ((await data(page)).held === name) return;
    }
    console.log(`  pick ${k}: label opacity ${await tag.evaluate((e) => getComputedStyle(e).opacity)} at ${out(await where(page, at)).toFixed(1)} m`);
  }
  await g.shot(test.info().outputPath(`pick-failed-${name}.png`));
  throw new Error(`could not pick up ${label}`);
}

function tick(page: Page, play: Player) {
  const g = galaxy(page, play);
  const T = {} as { cup: V };
  let arrival: V = [0, 0, 0];
  return {
    g,
    async open() {
      await g.open("tick");
      T.cup = await g.points<V>("/src/worlds/galaxy/planets/tick.ts", "mod.TOWER.wallPlate.at");
      await g.calibrate();
      arrival = (await g.seen()).pos;
      return T;
    },

    async pickUp() {
      const nearest = async () => {
        const s = await g.seen();
        const all = await hook<V[]>(page, "bodies", "tiny-planet");
        return all.sort((a, b) => Math.hypot(...a.map((c, i) => c - s.pos[i])) - Math.hypot(...b.map((c, i) => c - s.pos[i])))[0];
      };
      await grab(page, play, g, nearest, "Tiny planet", "tiny-planet");
    },
    async stand(distance: number, side: number) {
      expect(await g.walk(arrival, { near: 0.8 })).toBe(true);
      if (side) {
        await g.face(T.cup);
        await play.look(90, 0, 200);
        const from = (await g.seen()).pos;
        for (let i = 0; i < 40; i++) {
          const now = (await g.seen()).pos;
          if (Math.hypot(...now.map((c, j) => c - from[j])) >= side) break;
          await play.hold("KeyW", 90);
        }
      }
      for (let i = 0; i < 60; i++) {
        await g.face(T.cup);
        const left = out(await where(page, T.cup)) - distance;
        if (Math.abs(left) < 0.25) break;
        await play.hold(left > 0 ? "KeyW" : "KeyS", Math.min(400, Math.max(50, Math.abs(left) * 120)));
        await play.sleep(150);
      }
      return where(page, T.cup);
    },
    async aim(offset: [number, number] = [0, 0]) {
      await recentre(page, play);
      await g.face(T.cup);
      await play.sleep(350);
      await centre(page, play, T.cup, offset);
      await play.sleep(200);
      return (await data(page)).throwLock === "true";
    },
    async lands() {
      await click(page, play);
      await play.sleep(2500);
      const a = (await data(page)).tickWall === "true";
      await play.sleep(2000);
      return a && (await data(page)).tickWall === "true";
    },
  };
}

for (const distance of [4, 6, 8])
  test(`tick: aiming the crosshair at the gallery cup from about ${distance} m out, straight on and a step to the side, lobs a tiny planet in`, async ({ page, play }) => {
    test.setTimeout(1_200_000);
    const t = tick(page, play);
    const lines: string[] = [];
    for (const side of [0, 2.5]) {
      let hits = 0;
      for (let k = 0; k < 5; k++) {
        await t.open();
        await t.pickUp();
        const w = await t.stand(distance, side);
        const locked = await t.aim();
        if (k === 0) await t.g.shot(shots(`lob-${distance}m-${side ? "side" : "straight"}`));
        const ok = await t.lands();
        if (ok) hits++;
        lines.push(`${distance} m ${side ? "side" : "straight"} try ${k + 1}: stood ${out(w).toFixed(1)} m out, ${w.above.toFixed(1)} m below the cup, lock ${locked}, ${ok ? "in the cup, wall open" : "missed"}`);
        console.log(lines.at(-1));
      }
      lines.push(`${distance} m ${side ? "side" : "straight"}: ${hits} of 5`);
    }
    console.log(lines.join("\n"));
    expect(lines.filter((l) => / [0-9] of 5$/.test(l) && !/ [45] of 5$/.test(l))).toEqual([]);
  });

test("tick: a throw aimed well off the cup gets no help and misses", async ({ page, play }) => {
  test.setTimeout(600_000);
  const t = tick(page, play);
  const lines: string[] = [];
  for (const offset of [[-300, 0], [0, -200]] as [number, number][]) {
    await t.open();
    await t.pickUp();
    await t.stand(6, 0);
    const locked = await t.aim(offset);
    const ok = await t.lands();
    lines.push(`aimed ${offset.join(",")} px off: lock ${locked}, ${ok ? "in the cup" : "missed"}`);
    expect(locked).toBe(false);
    expect(ok).toBe(false);
  }
  console.log(lines.join("\n"));
});

test("wick: a water jug still picks up and throws", async ({ page, play }) => {
  test.setTimeout(300_000);
  const g = galaxy(page, play);
  await g.open("wick");
  const jug = await page.evaluate(async (paths) => {
    const [p, l] = await Promise.all(paths.map((m) => import(/* @vite-ignore */ m)));
    const c = l.WICK.center;
    const s = p.on(c, l.WICK.radius, p.mix([p.toward(c, l.MOON.center), -0.4], [p.dir(0, 1, 0), 1], [p.dir(1, 0, 0), 0.45]));
    return s.at.clone().addScaledVector(s.up, 0.3).toArray() as V;
  }, ["/src/worlds/galaxy/kit/place.ts", "/src/worlds/galaxy/layout.ts"]);
  await g.calibrate();
  await grab(page, play, g, async () => jug, "Water jug", "jug");
  await play.look(0, 25, 200);
  await play.sleep(400);
  await g.shot(shots("wick-jug-arc"));
  await click(page, play);
  await play.sleep(300);
  expect((await data(page)).held).toBe("");
  await play.sleep(1500);
  expect((await data(page)).throwLock).toBe("false");
});

async function stillYaw(page: Page) {
  const read = () => page.evaluate(() => [(window as unknown as { __look: { yaw: number } }).__look.yaw, Number(document.querySelector<HTMLElement>("[data-testid=galaxy-world]")?.dataset.frame ?? 0)]);
  let [last, since] = await read();
  await expect
    .poll(
      async () => {
        const [y, f] = await read();
        if (y !== last) [last, since] = [y, f];
        return f - since;
      },
      { message: "the view stops turning for 3 game frames", timeout: 15_000, intervals: [50] },
    )
    .toBeGreaterThanOrEqual(3);
  return last;
}

test("tick: mouse look turns the view the same while holding a tiny planet as with empty hands", async ({ page, play }) => {
  test.setTimeout(300_000);
  const t = tick(page, play);
  await t.open();
  const turn = async () => {
    const a = await stillYaw(page);
    await play.look(20, 0, 200);
    return (await stillYaw(page)) - a;
  };
  const empty = await turn();
  await t.pickUp();
  const holding = await turn();
  console.log(`mouse 20 deg: empty ${empty.toFixed(4)} rad, holding ${holding.toFixed(4)} rad`);
  expect(Math.abs(holding - empty)).toBeLessThan(1e-3);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("tick: drag to look, tap a tiny planet, drag the gallery cup to the middle, tap to lob it in", async ({ page, play }) => {
    test.setTimeout(600_000);
    const cdp = await page.context().newCDPSession(page);
    const finger = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
    const stick = async (forward: boolean, ms: number) => {
      const [x0, y0] = [70, 720];
      await finger("touchStart", x0, y0);
      for (let i = 1; i <= 4; i++) await finger("touchMove", x0, y0 + ((forward ? -48 : 48) * i) / 4);
      await play.sleep(ms);
      await finger("touchEnd", x0, y0);
      await play.sleep(120);
    };
    const drag = async (dx: number, dy: number) => {
      const [x0, y0] = [230, 330];
      await finger("touchStart", x0, y0);
      for (let i = 1; i <= 8; i++) {
        await finger("touchMove", x0 + (dx * i) / 8, y0 + (dy * i) / 8);
        await play.sleep(16);
      }
      await finger("touchEnd", x0 + dx, y0 + dy);
      await play.sleep(120);
    };
    const tap = async (x: number, y: number) => {
      await finger("touchStart", x, y);
      await play.sleep(60);
      await finger("touchEnd", x, y);
      await play.sleep(200);
    };
    const toCentre = async (p: V) => {
      const k = [1, 1];
      let last: number[] | null = null;
      for (let i = 0; i < 14; i++) {
        const [x, y] = await hook<number[]>(page, "screen", p);
        const d = [x - 195, y - 422];
        if (Math.hypot(d[0], d[1]) < 8) return true;
        if (last) for (const j of [0, 1]) if (Math.abs(last[j]) > 20 && Math.abs(d[j]) > Math.abs(last[j])) k[j] = -k[j];
        last = d;
        await drag(-k[0] * d[0] * 0.6, -k[1] * d[1] * 0.6);
      }
      return false;
    };
    await page.goto("/");
    await page.evaluate(() => {
      localStorage.removeItem("galaxy:v1");
      sessionStorage.removeItem("galaxy:here");
    });
    await page.goto("/galaxy");
    const world = page.getByTestId("galaxy-world");
    await expect(world).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
    await expect(world).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
    await page.waitForFunction(() => !!(window as unknown as { __galaxy?: unknown }).__galaxy);
    await hook(page, "stand", "tick");
    await play.sleep(900);
    const cup = await galaxy(page, play).points<V>("/src/worlds/galaxy/planets/tick.ts", "mod.TOWER.wallPlate.at");
    const feet = () => page.evaluate(() => (window as unknown as { __galaxy: { observe(): { pos: V } } }).__galaxy.observe().pos);
    const nearest = async () => {
      const s = await feet();
      const all = await hook<V[]>(page, "bodies", "tiny-planet");
      return all.sort((a, b) => Math.hypot(...a.map((c, i) => c - s[i])) - Math.hypot(...b.map((c, i) => c - s[i])))[0];
    };
    expect(await page.evaluate(() => !!document.pointerLockElement)).toBe(false);
    const ball = await nearest();
    const closeTo = async (d: number) => {
      for (let i = 0; i < 60; i++) {
        const w = await where(page, ball);
        if (Math.abs(out(w) - d) < 0.15) return;
        if (Math.abs(Math.atan2(w.right, w.ahead)) > 0.25) await toCentre(ball);
        await stick(out(w) > d, Math.min(300, Math.max(30, Math.abs(out(w) - d) * 150)));
        await play.sleep(100);
      }
    };
    await closeTo(2);
    const before = await stillYaw(page);
    await drag(60, 0);
    const empty = (await stillYaw(page)) - before;
    await drag(-60, 0);
    let held = "";
    for (const d of [1.4, 1.2, 1.6, 1.0, 1.8, 1.3, 1.5]) {
      await closeTo(d);
      await toCentre(ball);
      const [x, y] = await hook<number[]>(page, "screen", await nearest());
      await tap(x, y);
      held = (await world.getAttribute("data-held")) ?? "";
      console.log(`  phone pick at ${out(await where(page, ball)).toFixed(1)} m: ${held || "nothing"}`);
      if (held) break;
    }
    expect(held).toBe("tiny-planet");
    const b2 = await stillYaw(page);
    await drag(60, 0);
    const holding = (await stillYaw(page)) - b2;
    console.log(`touch 60 px: empty ${empty.toFixed(4)} rad, holding ${holding.toFixed(4)} rad`);
    expect(Math.abs(holding - empty)).toBeLessThan(1e-3);
    for (let i = 0; i < 60; i++) {
      const w = await where(page, cup);
      if (Math.abs(out(w) - 6) < 0.3) break;
      await toCentre(cup);
      await stick(out(w) > 6, Math.min(300, Math.max(60, Math.abs(out(w) - 6) * 120)));
    }
    await toCentre(cup);
    await play.sleep(400);
    await toCentre(cup);
    expect(await world.getAttribute("data-throw-lock")).toBe("true");
    await page.screenshot({ path: shots("phone-lob-arc") });
    await tap(320, 250);
    await play.sleep(2500);
    await expect(world).toHaveAttribute("data-tick-wall", "true");
    await page.screenshot({ path: shots("phone-lob-landed") });
  });
});
