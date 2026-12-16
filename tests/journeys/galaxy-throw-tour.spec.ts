import type { Page } from "@playwright/test";
import { test, expect, type Player } from "./play";
import { galaxy, type V } from "./galaxy-b";

type Where = { distance: number; ahead: number; right: number; above: number };
type G = ReturnType<typeof galaxy>;
const hook = <T,>(page: Page, fn: string, ...args: unknown[]) => page.evaluate(([f, a]) => ((window as unknown as { __galaxy: Record<string, (...x: unknown[]) => unknown> }).__galaxy[f as string] as (...x: unknown[]) => unknown)(...(a as unknown[])), [fn, args] as const) as Promise<T>;
const where = (page: Page, p: V) => hook<Where>(page, "where", p);
const out = (w: Where) => Math.hypot(w.ahead, w.right);
const data = (page: Page) => page.getByTestId("galaxy-world").evaluate((el) => ({ ...(el as HTMLElement).dataset }) as Record<string, string>);
const dist = (a: number[], b: number[]) => Math.hypot(...a.map((c, i) => c - b[i]));
const shots = (name: string) => test.info().outputPath(`${name}.png`);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon", "galaxy"] })));
});

function odometer(page: Page) {
  let on = true;
  let total = 0;
  let last: number[] | null = null;
  const loop = (async () => {
    while (on) {
      const p = (await data(page)).pos?.split(" ").map(Number);
      if (p && last && dist(p, last) < 4) total += dist(p, last);
      last = p ?? last;
      await page.waitForTimeout(150);
    }
  })();
  return async () => {
    on = false;
    await loop;
    return total;
  };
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

const pitchSign = [1];
async function eyeOn(page: Page, play: Player, p: V) {
  let gap = 0;
  for (let i = 0; i < 8; i++) {
    const w = await where(page, p);
    const want = (Math.atan2(w.above - 1.62, out(w)) * 180) / Math.PI;
    const now = (await page.evaluate(() => (window as unknown as { __galaxy: { observe(): { look: { pitch: number } } } }).__galaxy.observe().look.pitch)) as number;
    if (Math.abs(now - want) < 1) return;
    if (gap && Math.abs(now - want) > Math.abs(gap)) pitchSign[0] = -pitchSign[0];
    gap = now - want;
    await play.look(0, -pitchSign[0] * gap, 120);
    await play.sleep(100);
  }
}

const STOPS = [2.0, 1.8, 2.2, 1.6, 2.4, 1.9, 1.7, 2.1, 1.5, 2.3];

async function pick(page: Page, play: Player, g: G, find: () => Promise<V>, label: string, name: string, o: { stops?: number[]; time?: () => Promise<boolean>; note?: () => Promise<string>; eager?: boolean } = {}) {
  const tag = page.getByTestId("interact-label");
  const stops = o.stops ?? STOPS;
  for (let k = 0; k < stops.length; k++) {
    if (o.time && !(await o.time())) break;
    for (let i = 0; i < 6; i++) {
      const at = await find();
      await g.face(at);
      if (o.eager && (await tag.textContent()) === label && (await tag.evaluate((e) => getComputedStyle(e).opacity)) === "1") break;
      const gap = out(await where(page, at)) - stops[k];
      if (Math.abs(gap) < 0.15) break;
      await play.hold(gap > 0 ? "KeyW" : "KeyS", Math.min(250, Math.max(30, Math.abs(gap) * 140)));
      await play.sleep(120);
    }
    if (!(await page.evaluate(() => !!document.pointerLockElement))) await recentre(page, play);
    const at = await find();
    await g.face(at);
    await eyeOn(page, play, at);
    await play.sleep(150);
    const shown = await tag.textContent();
    const opacity = await tag.evaluate((e) => getComputedStyle(e).opacity);
    const w = await where(page, at);
    const note = o.note ? await o.note() : "";
    const inTime = !o.time || (await o.time());
    let clicked = false;
    if (shown === label && opacity === "1" && inTime) {
      clicked = true;
      await click(page, play);
      await play.sleep(250);
      if ((await data(page)).held === name) return { attempts: k + 1, at: out(w), above: w.above };
    }
    console.log(`  pick ${k}: label "${shown}" opacity ${opacity} at ${out(w).toFixed(1)} m out, ${w.above.toFixed(1)} m up; ${clicked ? "clicked, not held" : inTime ? "no click" : "out of time"}; ${note}${o.note ? `; after ${await o.note()}` : ""}`);
  }
  return null;
}

type Motion = { at: V; v: V; mass: number; radius: number };
type Sample = Motion & { t: number };
const look = (page: Page) => page.evaluate(() => (window as unknown as { __galaxy: { observe(): { look: { pitch: number } } } }).__galaxy.observe().look.pitch) as Promise<number>;
const PITCH = 25;
const CARRY = 0.75;

async function pitchTo(page: Page, play: Player, want: number, tries = 10) {
  let gap = 0;
  for (let i = 0; i < tries; i++) {
    const now = await look(page);
    if (Math.abs(now - want) < 1) return;
    if (gap && Math.abs(now - want) > Math.abs(gap)) pitchSign[0] = -pitchSign[0];
    gap = now - want;
    await play.look(0, -pitchSign[0] * gap, 120);
    await play.sleep(80);
  }
}

function flatCarry(speed: number, deg: number, h: number, gravity: number) {
  const vx = speed * Math.cos((deg * Math.PI) / 180);
  const vy = speed * Math.sin((deg * Math.PI) / 180);
  return (vx * (vy + Math.sqrt(vy * vy + 2 * gravity * Math.max(0, h)))) / gravity;
}

async function toss(page: Page, play: Player, g: G, name: string, o: { toward?: V; quick?: boolean } = {}) {
  const s = await g.seen();
  const eye = s.pos.map((c, i) => c + s.up[i] * 1.4);
  const before = await hook<Motion[]>(page, "motion", name);
  const i = before.map((p, j) => [dist(p.at, eye), j]).sort((a, b) => a[0] - b[0])[0][1];
  if (o.toward) await g.face(o.toward);
  await pitchTo(page, play, PITCH, o.quick ? 2 : 10);
  await play.sleep(o.quick ? 50 : 400);
  expect((await data(page)).held, "still held after turning to throw").toBe(name);
  const feet = await g.seen();
  const pitch = await look(page);
  const { mass, radius } = (await hook<Motion[]>(page, "motion", name))[i];
  const GRAB = await g.points<{ throwSpeed: number; arm: number }>("/src/engine/physics3d/grab.ts", "mod.GRAB");
  const speed = (GRAB.throwSpeed * GRAB.arm) / (GRAB.arm + mass);
  const gravity = await g.points<number>("/src/worlds/galaxy/kit/place.ts", "mod.G");
  await page.evaluate(
    async ([n, k, m]) => {
      const { Grabber } = (await import(/* @vite-ignore */ m as string)) as typeof import("../../src/engine/physics3d/grab");
      type Throw = InstanceType<typeof Grabber>["throw"];
      const w = window as unknown as { __galaxy: { motion(n: string): Motion[] }; __trace?: Sample[]; __tracing?: boolean; __thrown?: Sample | null; __throw?: Throw };
      const el = document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!;
      w.__thrown = null;
      w.__throw ??= Grabber.prototype.throw;
      Grabber.prototype.throw = function (this: InstanceType<typeof Grabber>, ...args: Parameters<Throw>) {
        const body = w.__throw!.apply(this, args);
        if (body && !w.__thrown) w.__thrown = { at: body.position.toArray(), v: body.velocity.toArray(), mass: body.mass, radius: body.radius, t: Number(el.dataset.t) };
        return body;
      };
      w.__trace = [];
      w.__tracing = true;
      const step = () => {
        if (!w.__tracing) return;
        const t = Number(el.dataset.t);
        if (w.__trace!.at(-1)?.t !== t) w.__trace!.push({ ...w.__galaxy.motion(n as string)[k as number], t });
        requestAnimationFrame(step);
      };
      step();
    },
    [name, i, "/src/engine/physics3d/grab.ts"] as const,
  );
  await click(page, play);
  await play.sleep(300);
  const held = (await data(page)).held;
  const { trace, thrown } = await page.evaluate(
    (span) =>
      new Promise<{ trace: Sample[]; thrown: Sample | null }>((done) => {
        const w = window as unknown as { __trace: Sample[]; __tracing: boolean; __thrown: Sample | null };
        const el = document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!;
        const from = Number(el.dataset.t);
        const wait = () => {
          if (Number(el.dataset.t) < (w.__thrown?.t ?? from) + span) return requestAnimationFrame(wait);
          w.__tracing = false;
          done({ trace: w.__trace, thrown: w.__thrown });
        };
        wait();
      }),
    2.4,
  );
  const up = feet.up;
  if (!thrown) console.log(`  toss: no throw after the click, held after click "${held}", ${trace.length} samples`);
  expect(thrown, "the click throws the body").not.toBeNull();
  const p0 = thrown!.at;
  const v0 = thrown!.v;
  const release = Math.hypot(...v0);
  const elevation = (Math.asin(v0.reduce((a, c, j) => a + c * up[j], 0) / release) * 180) / Math.PI;
  const r = Math.max(1, trace.findIndex((x) => x.t > thrown!.t));
  let land = trace.length - 1;
  for (let k = r + 1; k < trace.length; k++) {
    const dt = trace[k].t - trace[k - 1].t;
    const kick = trace[k].v.reduce((a, c, j) => a + (c - trace[k - 1].v[j] + up[j] * gravity * dt) * up[j], 0);
    if (dt > 0 && kick > 2) {
      land = k;
      break;
    }
  }
  const drop = (a: number[]) => -a.map((c, j) => c - p0[j]).reduce((x, c, j) => x + c * up[j], 0);
  const h = p0.map((c, j) => c - feet.pos[j]).reduce((x, c, j) => x + c * up[j], 0);
  const expected = flatCarry(speed, pitch, h - radius, gravity);
  const landAt = trace[land].at;
  return { held, mass, speed, release, pitch, elevation, h, expected, carry: dist(landAt, p0), drop: drop(landAt), rest: dist(trace.at(-1)!.at, p0), landAt, feet: feet.pos, flight: trace[land].t - thrown!.t };
}

interface Run {
  route: string;
  walked: number;
  seconds: number;
  attempts: number;
  far: number;
  rest: number;
  expected: number;
}

const f2 = (n: number) => n.toFixed(2);
function measured(planet: string, got: { at: number; above: number }, t: Awaited<ReturnType<typeof toss>>) {
  console.log(`THROW ${planet}: stood ${f2(got.at)} m out, ${f2(got.above)} m up; feet ${t.feet.map(f2).join(",")}; pitch ${t.pitch} deg, launch ${f2(t.elevation)} deg; mass ${f2(t.mass)} kg, release ${f2(t.release)} m/s vs ${f2(t.speed)}; hand ${f2(t.h)} m up; first touch ${f2(t.carry)} m away, ${f2(t.drop)} m down after ${f2(t.flight)} s at ${t.landAt.map(f2).join(",")}; flat-ground physics ${f2(t.expected)} m; rest ${f2(t.rest)} m`);
}

function expectCarry(t: Awaited<ReturnType<typeof toss>>) {
  expect(Math.abs(t.release - t.speed) / t.speed, "it leaves the hand at the game's throw speed for its mass").toBeLessThan(0.1);
  expect(t.carry, `first touch at least ${CARRY} of the flat-ground carry for ${f2(t.mass)} kg thrown at ${t.pitch} deg`).toBeGreaterThanOrEqual(CARRY * t.expected);
}

function report(planet: string, r: Run) {
  const line = `TOUR ${planet}: route ${r.route}; walked ${r.walked.toFixed(1)} m; ${r.seconds.toFixed(1)} s from the stand to the throw; ${r.attempts} pick attempt(s); throw carried ${r.far.toFixed(1)} m to first touch (flat-ground physics ${r.expected.toFixed(1)} m), rests ${r.rest.toFixed(1)} m from the hand`;
  console.log(line);
  test.info().annotations.push({ type: "tour", description: line });
}

const nearest = (page: Page, g: G, name: string, from?: () => Promise<number[]>) => async () => {
  const at = from ? await from() : (await g.seen()).pos;
  const all = await hook<V[]>(page, "bodies", name);
  return all.sort((a, b) => dist(a, at) - dist(b, at))[0];
};

async function grabAndThrow(page: Page, play: Player, g: G, planet: string, find: () => Promise<V>, label: string, name: string, route: string, go: () => Promise<void>, o: { stops?: number[]; toward?: V } = {}) {
  const t0 = Date.now();
  const start = (await g.seen()).pos;
  const stop = odometer(page);
  try {
    await go();
    const got = await pick(page, play, g, find, label, name, o);
    if (!got) await g.shot(shots(`${planet}-pick-failed`));
    expect(got, `${label} is offered and picks up on ${planet}`).not.toBeNull();
    await g.shot(shots(`${planet}-held`));
    const t = await toss(page, play, g, name, { toward: o.toward ?? start });
    const seconds = (Date.now() - t0) / 1000;
    await g.shot(shots(`${planet}-thrown`));
    expect(t.held, "the throw leaves the hand").toBe("");
    measured(planet, got!, t);
    expectCarry(t);
    report(planet, { route, walked: await stop(), seconds, attempts: got!.attempts, far: t.carry, rest: t.rest, expected: t.expected });
  } finally {
    await stop();
  }
}

test("cube: walk from the arrival to the water jug on the top face, pick it up and throw it", async ({ page, play }) => {
  test.setTimeout(240_000);
  const g = galaxy(page, play);
  await g.open("cube");
  await g.calibrate();
  const find = nearest(page, g, "jug");
  const jug = await find();
  console.log(`cube jug ${dist(jug, (await g.seen()).pos).toFixed(1)} m from the arrival`);
  await grabAndThrow(page, play, g, "cube", find, "Water jug", "jug", "arrival, straight walk across the top face", async () => {
    expect(await g.walk(jug, { near: 2.2 })).toBe(true);
  });
});

test("lodestone: walk in the dark from the arrival to the iron pebbles at the first stone, pick one up and throw it", async ({ page, play }) => {
  test.setTimeout(240_000);
  const g = galaxy(page, play);
  await g.open("lodestone");
  await g.calibrate();
  const find = nearest(page, g, "lodestone-pebble");
  const pebble = await find();
  console.log(`lodestone pebble ${dist(pebble, (await g.seen()).pos).toFixed(1)} m from the arrival`);
  await grabAndThrow(page, play, g, "lodestone", find, "Iron pebble", "lodestone-pebble", "arrival, walk to the foot of the first stone", async () => {
    expect(await g.walk(pebble, { near: 2.2 })).toBe(true);
  });
});

test("sprig: walk from the arrival to the open water jug by the tree, pick it up and throw it", async ({ page, play }) => {
  test.setTimeout(240_000);
  const g = galaxy(page, play);
  await g.open("sprig");
  await g.calibrate();
  const find = nearest(page, g, "jug");
  const jug = await find();
  const tree = await page.evaluate(async (paths) => {
    const [place, l, m] = await Promise.all(paths.map((x) => import(/* @vite-ignore */ x)));
    const home = place.facing(l.SPRIG.center, l.WICK.center, 0.5);
    return place.on(l.SPRIG.center, l.SPRIG.radius, place.mix([m.podOrbit().n, 1], [home, 0.35])).at.toArray() as V;
  }, ["/src/worlds/galaxy/kit/place.ts", "/src/worlds/galaxy/layout.ts", "/src/worlds/galaxy/planets/sprig.ts"]);
  const away = jug.map((c, i) => c + (c - tree[i]) * 3) as V;
  console.log(`sprig jug ${dist(jug, (await g.seen()).pos).toFixed(1)} m from the arrival, ${dist(jug, tree).toFixed(1)} m from the tree`);
  await grabAndThrow(page, play, g, "sprig", find, "Water jug", "jug", "arrival, straight walk toward the tree, throw it away from the tree", async () => {
    expect(await g.walk(jug, { near: 2.2 })).toBe(true);
  }, { toward: away });
});

test("inkwell: in the dark, step to the glowstones beside the arrival, pick one up and throw it", async ({ page, play }) => {
  test.setTimeout(240_000);
  const g = galaxy(page, play);
  await g.open("inkwell");
  await g.calibrate();
  const find = nearest(page, g, "glowstone");
  const stone = await find();
  console.log(`inkwell glowstone ${dist(stone, (await g.seen()).pos).toFixed(1)} m from the arrival`);
  await grabAndThrow(page, play, g, "inkwell", find, "Glowstone", "glowstone", "arrival, a step or two to the glowstones", async () => {
    if (out(await where(page, stone)) > 2.4) expect(await g.walk(stone, { near: 2.2 })).toBe(true);
  });
});

test("hoop: walk onto the mushroom, get tossed onto the ring, walk round to the water jug, pick it up and throw it off the inner edge", async ({ page, play }) => {
  test.setTimeout(300_000);
  const g = galaxy(page, play);
  await g.open("hoop:cube");
  const p = await g.points<{ pad: V; ring: number; waypoint: V; jug: V }>(
    "/src/worlds/galaxy/planets/hoop.ts",
    `(() => { const { ringAt, BOUNCE, RING } = mod; const MID = (RING.inside + RING.outside) / 2;
      const c = ringAt(0, 0).at.clone(); c.y -= RING.thick / 2;
      const a = mod.FROM + BOUNCE.at; const r = [Math.cos(a), 0, Math.sin(a)];
      const d = [r[0] * Math.cos(BOUNCE.lat), Math.sin(BOUNCE.lat), r[2] * Math.cos(BOUNCE.lat)];
      return { pad: [c.x + d[0] * 3.3, c.y + d[1] * 3.3, c.z + d[2] * 3.3], ring: ringAt(0, MID).at.y, waypoint: ringAt(0, MID).at, jug: ringAt(-0.4, MID - 1.3).at };
    })()`,
  );
  await g.calibrate();
  const hoopCentre = await g.points<V>("/src/worlds/galaxy/layout.ts", "mod.HOOP.center");
  const find = nearest(page, g, "jug", async () => p.jug);
  console.log(`hoop jug ${dist(await find(), (await g.seen()).pos).toFixed(1)} m from the stand, ${((await find())[1] - hoopCentre[1]).toFixed(2)} m above the ring's mid plane`);
  await grabAndThrow(page, play, g, "hoop", find, "Water jug", "jug", "hoop:cube stand, walk onto the seafoam mushroom, tossed onto the ring, walk round the intro arc, throw it off the inner edge", async () => {
    for (let i = 0; i < 40; i++) {
      const { d } = await g.face(p.pad);
      if (d < 1.6) break;
      await play.hold("KeyW", 200);
    }
    await page.keyboard.down("KeyW");
    expect(await g.until((x) => !x.grounded, 4000), "walking onto the mushroom tosses you").not.toBeNull();
    await page.keyboard.up("KeyW");
    const ring = await g.until((x) => x.grounded && Math.abs(x.pos[1] - p.ring) < 0.3, 6000);
    expect(ring, "the mushroom tosses you up onto the ring").not.toBeNull();
    await g.shot(shots("hoop-on-ring"));
    expect(await g.walk(p.waypoint)).toBe(true);
    expect(await g.walk(await find(), { near: 2.2 })).toBe(true);
  }, { toward: hoopCentre });
});

test("puffball: jump onto the near red cap, ride the hops into the cup on the jug's mushroom, pick up the water jug there and throw it", async ({ page, play }) => {
  test.setTimeout(300_000);
  const g = galaxy(page, play);
  await g.open("puffball");
  const p = await page.evaluate(async (paths) => {
    const [m, l] = await Promise.all(paths.map((x) => import(/* @vite-ignore */ x)));
    const isle = m.islandFrame();
    const spot = (k: string) => {
      const up = isle.at(m.CAPS[k].k, m.CAPS[k].side);
      return { at: l.PUFFBALL.center.clone().addScaledVector(up, l.PUFFBALL.radius), up };
    };
    return { near: m.capTop(spot("near"), m.CAPS.near).at.toArray(), floor: m.cupFloor(spot("jug"), m.CAPS.jug, spot("step").at, 0).at.toArray() };
  }, ["/src/worlds/galaxy/planets/puffball.ts", "/src/worlds/galaxy/layout.ts"]) as { near: V; floor: V };
  await g.calibrate();
  const find = nearest(page, g, "jug", async () => p.floor);
  const jug = await find();
  console.log(`puffball jug ${dist(jug, (await g.seen()).pos).toFixed(1)} m from the arrival, ${dist(jug, p.floor).toFixed(2)} m from the cup's centre`);
  await grabAndThrow(page, play, g, "puffball", find, "Water jug", "jug", "arrival, one jump onto the near red cap, two hops into the jug's cup, throw it back out the cup's open side", async () => {
    let cup = null;
    for (let i = 0; i < 3 && !cup; i++) {
      expect(await g.walk(p.near, { near: 2.4 })).toBe(true);
      await g.dash(p.near, { jumpAt: 1.3, stop: 0.3 });
      cup = await g.until((s) => s.grounded && dist(s.pos, p.floor) < 1.2, 6000);
    }
    expect(cup, "lands in the cup").not.toBeNull();
    expect((await g.seen()).deaths).toBe(0);
  }, { stops: [0.8, 0.6, 1.0, 0.7, 0.9] });
  expect((await g.seen()).deaths).toBe(0);
});

test("ewer: walk down the handle to its foot, wait for the sea to slide off the shelf there, step down to the beached water jug, pick it up and throw it off the side the sea has left", async ({ page, play }) => {
  test.setTimeout(420_000);
  const g = galaxy(page, play);
  await g.open("ewer");
  const E = "/src/worlds/galaxy/planets/ewer.ts";
  const L = "/src/worlds/galaxy/layout.ts";
  const C = await g.points<V>(L, "mod.EWER.center");
  const route = await g.points<V[]>(E, "[1, 2, 3, 4].map((i) => mod.handleTop(i).at)");
  const shelf = await g.points<V>(E, "mod.SHELF_TOP.at");
  const all = await hook<V[]>(page, "bodies", "jug");
  expect(all.filter((j) => dist(j, C) < 12).length).toBe(2);
  const k = all.map((p, j) => [dist(p, shelf), j]).sort((a, b) => a[0] - b[0])[0][1];
  const find = async () => (await hook<V[]>(page, "bodies", "jug"))[k];
  const wait = route[route.length - 1];
  const side = await g.points<V>(E, "mod.ground(mod.around(90, 285)).at");
  expect(dist(await find(), shelf), "a water jug sits beached on the shelf at the handle's foot").toBeLessThan(1);
  console.log(`ewer shelf jug ${dist(await find(), (await g.seen()).pos).toFixed(1)} m from the arrival, ${dist(await find(), wait).toFixed(1)} m from the handle's low end`);
  const onShelf = async () => {
    const at = await find();
    const up = shelf.map((c, j) => c - C[j]);
    const n = Math.hypot(...up);
    const h = at.reduce((x, c, j) => x + ((c - shelf[j]) * up[j]) / n, 0);
    return `jug ${h.toFixed(2)} m over the shelf top, ${Math.sqrt(Math.max(0, dist(at, shelf) ** 2 - h * h)).toFixed(2)} m off its centre`;
  };
  const ebb = async () => {
    const t = Number((await data(page)).t);
    return page.evaluate(
      async ([path, t, from, jug]) => {
        const m = await import(/* @vite-ignore */ path as string);
        const a = m.SHELF_TOP.at.clone().set(...(from as number[]));
        const b = a.clone().set(...(jug as number[]));
        const line = Array.from({ length: 11 }, (_, i) => a.clone().lerp(b, i / 10));
        const dry = (at: number) => {
          const w = m.sloshAt(at, false);
          return line.every((p) => p.distanceTo(w.center) > w.radius - m.SLOSH.sunk + 0.1);
        };
        let start = -1;
        for (let dt = 0.05; dt < 12 && start < 0; dt += 0.05) if (dry(t + dt) && !dry(t + dt - 0.05)) start = dt;
        let length = 0;
        while (start >= 0 && dry(t + start + length) && length < 12) length += 0.05;
        return { t, start, length };
      },
      [E, t, wait, await find()] as const,
    );
  };
  await g.calibrate();
  const t0 = Date.now();
  const stop = odometer(page);
  let got: Awaited<ReturnType<typeof pick>> = null;
  let tries = 0;
  let window = 0;
  let deaths = 0;
  try {
    for (const p of route) expect(await g.walk(p, { near: 0.8 })).toBe(true);
    for (; tries < 4 && !got; tries++) {
      if (tries) {
        await play.sleep(2500);
        for (let i = 0; i < 3 && (await g.seen()).deaths > deaths; i++) {
          deaths = (await g.seen()).deaths;
          for (const p of route) await g.walk(p, { near: 0.8 });
          await play.sleep(500);
        }
      }
      expect(await g.walk(wait, { near: 0.8 })).toBe(true);
      if (!tries) await g.shot(shots("ewer-handle-foot"));
      const before = (await g.seen()).deaths;
      const w = await ebb();
      console.log(`  ewer try ${tries + 1}: waiting on the handle; ${await onShelf()}`);
      expect(w.start, "the shelf dries out within one slosh").toBeGreaterThanOrEqual(0);
      if (!tries) window = w.length;
      console.log(`  ewer try ${tries + 1}: the way down to the jug dries in ${w.start.toFixed(1)} s and stays dry ${w.length.toFixed(1)} s`);
      await expect.poll(async () => Number((await data(page)).t), { timeout: 15_000, intervals: [50] }).toBeGreaterThanOrEqual(w.t + w.start);
      const end = w.t + w.start + w.length;
      const time = async () => Number((await data(page)).t) < end - 3;
      await page.keyboard.down("KeyW");
      for (let i = 0; i < 40 && out(await where(page, await find())) > 1.7; i++) {
        await g.face(await find());
        await play.sleep(60);
      }
      await page.keyboard.up("KeyW");
      const left = async () => (end - Number((await data(page)).t)).toFixed(1);
      console.log(`  ewer try ${tries + 1}: at the jug with ${await left()} s of dry ground left; ${await onShelf()}`);
      got = await pick(page, play, g, find, "Water jug", "jug", { stops: [1.4, 1.2, 1.6], time, eager: true, note: async () => {
        const m = (await hook<{ at: V; v: V; radius: number }[]>(page, "motion", "jug"))[k];
        const s = await g.seen();
        const eye = s.pos.map((c, j) => c + s.up[j] * 1.6);
        const shelfUp = shelf.map((c, j) => c - C[j]);
        const n = Math.hypot(...shelfUp);
        return `jug ${dist(m.at, s.pos).toFixed(2)} m from feet, eye gap ${(dist(m.at, eye) - m.radius).toFixed(2)} m, ${m.at.reduce((a, c, j) => a + (c - shelf[j]) * shelfUp[j] / n, 0).toFixed(2)} m over the shelf top, speed ${Math.hypot(...m.v).toFixed(2)} m/s, t ${s.t}`;
      } });
      if (got) console.log(`  ewer try ${tries + 1}: picked up with ${await left()} s left`);
      if (!got) console.log(`  ewer try ${tries + 1}: ${(await g.seen()).deaths > before ? "the sea came back and drowned me" : "no pick in time"}`);
    }
    expect(window, "on the first ebb the way from the handle's foot to the beached jug stays dry at least 6 s").toBeGreaterThanOrEqual(6);
    if (!got) await g.shot(shots("ewer-pick-failed"));
    expect(got, "Water jug is offered and picks up on ewer").not.toBeNull();
    await g.shot(shots("ewer-held"));
    const t = await toss(page, play, g, "jug", { toward: side, quick: true });
    const seconds = (Date.now() - t0) / 1000;
    await g.shot(shots("ewer-thrown"));
    expect(t.held, "the throw leaves the hand").toBe("");
    measured("ewer", got!, t);
    expectCarry(t);
    report("ewer", { route: `arrival on the lid, down the handle to its low end, wait for the sea to slide off the shelf at its foot (dry ${window.toFixed(1)} s), step ${dist(shelf, wait).toFixed(1)} m down to the beached jug, throw it off the side the sea has left`, walked: await stop(), seconds, attempts: tries, far: t.carry, rest: t.rest, expected: t.expected });
  } finally {
    await stop();
  }
});
