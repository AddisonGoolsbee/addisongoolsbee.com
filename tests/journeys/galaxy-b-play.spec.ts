import { test, expect } from "./play";
import { galaxy, type Seen, type V } from "./galaxy-b";
import type { Page } from "@playwright/test";

const shots = (name: string) => test.info().outputPath(`${name}.png`);
const clock = (page: Page) => page.evaluate(() => Number(document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset.t));
const game = async (page: Page, seconds: number) => {
  const from = await clock(page);
  await page.waitForFunction(([t0, s]) => Number(document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset.t) >= t0 + s, [from, seconds] as const, { timeout: 30_000, polling: "raf" });
};
const where = (page: Page, p: V) => page.evaluate((q) => (window as unknown as { __galaxy: { where(p: V): { ahead: number; right: number; above: number } } }).__galaxy.where(q), p);

test("rusk: honey moat, crumbs, stairs, glazed bar, summit lamp", async ({ page, play }) => {
  test.setTimeout(240_000);
  const g = galaxy(page, play);
  await g.open("rusk:hoop");
  const p = await g.points<Record<string, V | V[]>>(
    "/src/worlds/galaxy/planets/rusk.ts",
    `(() => { const r = mod.ruskRoute(); return {
      plate: r.cell(1).at, moat: r.cell(3).at, check: r.cell(4, 1).at, edge: r.cell(5).at,
      crumbs: [7, 9, 11, 13].map((i) => r.cell(i).at),
      stairs: r.stairs.map((s) => r.point(s.phi, s.h).at),
      ledge: r.ledge(-1).at, under: r.ledge(0).at, bar: r.underside(r.top).at, across: r.underside(r.end - 0.05).at, lamp: r.summit(0, -1).at,
    }; })()`,
  );
  const one = (k: string) => p[k] as V;
  const many = (k: string) => p[k] as V[];
  await g.calibrate();
  expect(await g.walk(one("plate"))).toBe(true);
  await g.shot(shots("rusk-1-start"));
  expect((await g.hop(one("moat"))).deaths).toBe(0);
  expect(await g.walk(one("check"))).toBe(true);
  expect(await g.walk(one("edge"))).toBe(true);
  const crumbs = many("crumbs");
  for (const [i, c] of crumbs.entries()) expect((await g.jumpTo(c, { fast: i > 0, next: crumbs[i + 1] })).deaths, `crumb ${i}`).toBe(0);
  expect(await g.course([...many("stairs"), one("ledge")], { hold: 450 }), "the crumb stairs climb to the ledge").toBe(true);
  expect(await g.walk(one("under"), { glide: true })).toBe(true);
  await g.shot(shots("rusk-2-ledge"));
  const bar = one("bar");
  await page.keyboard.down("Space");
  await g.game(0.4);
  await page.keyboard.up("Space");
  expect(await g.until((x) => x.grounded && Math.hypot(...x.pos.map((c, i) => c - bar[i])) < 2, 3000), "a jump under the glazed bar sticks you to it").not.toBeNull();
  expect(await g.walk(one("across"), { maxMs: 20_000 })).toBe(true);
  await g.shot(shots("rusk-3-glaze"));
  await page.keyboard.down("Space");
  await g.game(0.3);
  await page.keyboard.up("Space");
  await g.game(1.8);
  expect(await g.walk(one("lamp"))).toBe(true);
  await expect.poll(async () => (await g.seen()).lit, { timeout: 4000 }).toContain("rusk");
  await g.shot(shots("rusk-4-lit"));
});

test("cube: six switches on six faces open the cage", async ({ page, play }) => {
  test.setTimeout(420_000);
  const g = galaxy(page, play);
  await g.open("cube:wick");
  const M = "/src/worlds/galaxy/planets/cube.ts";
  const p = await g.points<Record<string, V | V[] | number>>(
    M,
    `(() => { const { ARRIVE: A, ONWARD: O, TOP: T, BOTTOM: B, SWEEPER: S, THORNY: N, onCube: on, LANE_CELLS, laneSpot, SWEEP, TOWER, PILLAR, PILLAR_AT, DIE } = mod; return {
      plate: on(A, 1.8, 1.4).at, aCorner: on(A, -4, 4).at, sCorner: on(S, -3.8, -3.8).at, drum: on(S, 0, 0, SWEEP.high).at, sOut: on(S, -4, -4).at, bIn: on(B, 4, 4).at,
      towerStand: on(B, 0, 1.5).at, towerAway: on(B, 0, 4).at, bToN: on(B, 3, -4.2).at, strip: on(N, -4.75, 3).at,
      lane: LANE_CELLS.map(([i, j]) => laneSpot(i, j).at), stripOut: on(N, -4.75, 4.75).at, aFromN: on(A, -4.3, -1).at, aToT: on(A, 4, -2.5).at, tIn: on(T, 4, 4).at,
      check: on(T, -3, 3).at, pillar: on(T, 0, 0, PILLAR.high).at, tToO: on(T, -4.2, 0).at, oIn: on(O, 4, 0).at, cage: on(O).at, period: DIE.period, sweep: SWEEP.period,
      pillarBase: on(T, PILLAR_AT[0], PILLAR_AT[1]).at, round: [on(T, 1.5, 2.8).at, on(T, 1.5, -2.8).at],
      corners: [T, B].flatMap((n) => [[5, 5], [5, -5], [-5, 5], [-5, -5]].map(([a, b]) => on(n, a, b).at)),
    }; })()`,
  );
  const one = (k: string) => p[k] as V;
  const state = async (k: string) => page.getByTestId("galaxy-world").evaluate((el, key) => (el as HTMLElement).dataset[key], k);
  const switches = async () => Number(await state("cubeSwitches"));
  g.mark({ "cube:c0": one("check") }, p.corners as V[]);
  await g.calibrate();
  expect(await g.walk(one("plate"), { near: 0.3 })).toBe(true);
  await expect.poll(switches, { message: "the arrival switch" }).toBe(1);
  expect(await g.walk(one("aCorner"))).toBe(true);
  expect(await g.walk(one("sCorner"), { near: 0.4, pulse: 120 })).toBe(true);
  await g.shot(shots("cube-1-sweeper"));
  const justPassed = async () => {
    const now = (await g.seen()).t;
    const at = await g.points<number>(
      M,
      `(() => { const { armAt, onCube, SWEEPER: n } = mod; const c = onCube(n, -4, -4).at.clone().sub(onCube(n).at).normalize();
        const angle = (t) => { const arm = armAt(t); return Math.atan2(arm.clone().cross(c).dot(n), arm.dot(c)); };
        const spin = Math.sign(Math.sin(angle(${now} + 0.05) - angle(${now})));
        const phase = (t) => (((angle(t) * -spin) % Math.PI) + Math.PI) % Math.PI;
        for (let k = 1; k <= 600; k++) { const t = ${now} + k / 120; const a = phase(t); if (a > Math.PI - 0.3 && a < Math.PI - 0.05) return t; }
        return -1; })()`,
    );
    if (at < 0) return false;
    await page.waitForFunction((end) => Number(document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset.t) >= end, at, { timeout: 30_000, polling: "raf" });
    console.log("beam passed at", at.toFixed(2), "after", (at - now).toFixed(2), "s");
    return true;
  };
  await g.face(one("drum"));
  expect(await justPassed()).toBe(true);
  await g.dash(one("drum"), { jumpAt: 2.3, stop: 0.5 });
  expect(await g.walk(one("drum"), { near: 0.3, pulse: 120 })).toBe(true);
  await expect.poll(switches, { message: "the drum switch" }).toBe(2);
  await g.face(one("sOut"));
  expect(await justPassed()).toBe(true);
  await g.jumpTo(one("sOut"), { run: true, stop: 0.6, lead: 60, fast: true });
  expect((await g.seen()).deaths, "the beam misses you on the way out").toBe(0);
  expect(await g.walk(one("bIn"))).toBe(true);
  expect(await g.walk(one("towerStand"), { near: 0.3 })).toBe(true);
  await g.face(one("towerAway"));
  await page.keyboard.down("KeyC");
  await game(page, 0.06);
  await page.keyboard.down("Space");
  await game(page, 0.14);
  await page.keyboard.down("KeyS");
  await game(page, 0.45);
  await page.keyboard.up("Space");
  await page.keyboard.up("KeyC");
  await game(page, 0.15);
  await page.keyboard.up("KeyS");
  await game(page, 0.9);
  await expect.poll(switches, { message: "the backflip onto the tower" }).toBe(3);
  await g.shot(shots("cube-2-tower"));
  expect(await g.walk(one("bToN"), { maxMs: 15_000 })).toBe(true);
  expect(await g.walk(one("strip"), { near: 0.3 })).toBe(true);
  for (const [i, c] of (p.lane as V[]).entries()) expect(await g.walk(c, { near: 0.25, pulse: 110 }), `lane ${i}`).toBe(true);
  await expect.poll(switches, { message: "the thorn lane switch" }).toBe(4);
  await play.sleep(800);
  await g.shot(shots("cube-2b-lane"));
  expect(await g.walk(one("stripOut"), { near: 0.4 }), "the thorns sink once the lane switch is down").toBe(true);
  expect(await g.walk(one("aFromN"))).toBe(true);
  expect(await g.walk(one("aToT"))).toBe(true);
  expect(await g.walk(one("tIn"))).toBe(true);
  expect(await g.walk(one("check"))).toBe(true);
  expect((await g.hop(one("pillar"), { stop: 0.3 })).deaths).toBe(0);
  expect(await g.walk(one("pillar"), { near: 0.25 })).toBe(true);
  await expect.poll(switches, { message: "the pillar switch" }).toBe(5);
  const period = p.period as number;
  for (let tries = 0; tries < 3 && (await g.seen()).grounded; tries++) {
    await game(page, (((period - 0.45 - ((await clock(page)) % period)) % period) + period) % period);
    await page.keyboard.down("KeyC");
    await game(page, 0.05);
    await page.keyboard.down("Space");
    await game(page, 0.55);
    await page.keyboard.up("Space");
    await page.keyboard.up("KeyC");
    await game(page, 1.3);
    const s = await g.seen();
    if (s.up[1] < -0.5) break;
    if (Math.hypot(...s.pos.map((c, i) => c - one("pillar")[i])) > 0.8) {
      expect((await g.hop(one("pillar"), { stop: 0.3 })).deaths).toBe(0);
      expect(await g.walk(one("pillar"), { near: 0.3 })).toBe(true);
    }
  }
  expect((await g.seen()).up[1], "the high jump catches the die and you stand on its underside").toBeLessThan(-0.5);
  await g.shot(shots("cube-3-die"));
  const onDie = async (face: string, done: (s: Seen) => boolean | Promise<boolean>) => {
    for (let i = 0; i < 300; i++) {
      const s = await g.seen();
      if (await done(s)) return true;
      const r = await where(page, await g.points<V>(M, `mod.dieCenter(${s.t + 0.1}).clone().addScaledVector(mod.${face}, mod.DIE.half)`));
      const keys = [r.ahead > 0.15 ? "KeyW" : r.ahead < -0.15 ? "KeyS" : "", r.right > 0.15 ? "KeyD" : r.right < -0.15 ? "KeyA" : ""].filter(Boolean);
      for (const k of keys) await page.keyboard.down(k);
      await game(page, 0.03);
      for (const k of keys) await page.keyboard.up(k);
      await game(page, 0.06);
    }
    return false;
  };
  expect(await onDie("ARRIVE", (s) => s.grounded && s.up[0] > 0.9), "walk onto the die's side").toBe(true);
  expect(await onDie("TOP", (s) => s.grounded && s.up[1] > 0.9), "walk onto the die's top").toBe(true);
  expect(await onDie("TOP", async () => (await switches()) === 6), "walk onto the die's pad").toBe(true);
  await expect.poll(switches, { message: "the die switch" }).toBe(6);
  expect(await onDie("ARRIVE", (s) => s.grounded && s.up[0] > 0.9)).toBe(true);
  expect(await onDie("BOTTOM", (s) => s.grounded && s.up[1] < -0.9), "back round to the die's underside").toBe(true);
  await page.keyboard.down("Space");
  await game(page, 0.3);
  await page.keyboard.up("Space");
  await game(page, 2.2);
  const down = await g.seen();
  expect(down.up[1], "dropping off the die lands you back on the cube's top").toBeGreaterThan(0.9);
  expect(await state("cubeOpen")).toBe("true");
  const toward = one("tToO").map((c, i) => c - down.pos[i]);
  const off = one("pillarBase").map((c, i) => c - down.pos[i]);
  const k = Math.max(0, Math.min(1, toward.reduce((x, c, i) => x + c * off[i], 0) / toward.reduce((x, c) => x + c * c, 0)));
  if (Math.hypot(...off.map((c, i) => c - toward[i] * k)) < 1.5) {
    const round = (p.round as V[]).sort((a, b) => Math.hypot(...a.map((c, i) => c - down.pos[i])) - Math.hypot(...b.map((c, i) => c - down.pos[i])))[0];
    expect(await g.walk(round), "round the pillar when it stands between the drop and the onward edge").toBe(true);
  }
  expect(await g.walk(one("tToO"))).toBe(true);
  expect(await g.walk(one("oIn"))).toBe(true);
  expect(await g.walk(one("cage"), { near: 0.4 })).toBe(true);
  await expect.poll(async () => (await g.seen()).lit, { timeout: 4000 }).toContain("cube");
  await g.shot(shots("cube-4-lit"));
});

test("hoop: mushroom toss, beat tiles, over the rim to the lamp", async ({ page, play }) => {
  test.setTimeout(300_000);
  const g = galaxy(page, play);
  await g.open("hoop:cube");
  const M = "/src/worlds/galaxy/planets/hoop.ts";
  const p = await g.points<{ pad: V; walk: V[]; tiles: { at: V; group: number }[]; landing: V; check: V; rim: V; lamp: V; period: number; on: number }>(
    M,
    `(() => { const { ringAt, ARCS, TILES, BEAT, BOUNCE, RING, FROM } = mod; const MID = (RING.inside + RING.outside) / 2;
      const c = ringAt(0, 0).at.clone(); c.y -= RING.thick / 2;
      const a = FROM + BOUNCE.at; const r = [Math.cos(a), 0, Math.sin(a)];
      const d = [r[0] * Math.cos(BOUNCE.lat), Math.sin(BOUNCE.lat), r[2] * Math.cos(BOUNCE.lat)];
      return { pad: [c.x + d[0] * 3.3, c.y + d[1] * 3.3, c.z + d[2] * 3.3],
        walk: [0.6, ARCS.beat[0] - 0.12].map((x) => ringAt(x, MID).at),
        tiles: TILES.map((t) => ({ at: ringAt(t.angle, t.r).at, group: t.group })),
        landing: ringAt(ARCS.far[0] + 0.15, MID).at, check: ringAt(2.85, MID - 0.6).at, rim: ringAt(3.1, RING.outside + 3).at,
        lamp: ringAt(3.1, MID + 0.5, true).at, period: BEAT.period, on: BEAT.on };
    })()`,
  );
  const P = p.period;
  const phase = (t: number, group: number) => ((((t / P - group / 2) % 1) + 1) % 1);
  await g.calibrate();
  for (let i = 0; i < 40; i++) {
    const { d } = await g.face(p.pad);
    if (d < 1.6) break;
    await play.hold("KeyW", 200);
  }
  await page.keyboard.down("KeyW");
  expect(await g.until((x) => !x.grounded, 4000), "walking onto the mushroom tosses you").not.toBeNull();
  await page.keyboard.up("KeyW");
  const ring = await g.until((x) => x.grounded && Math.abs(x.pos[1] - (p.landing[1])) < 0.3, 6000);
  expect(ring, "the mushroom tosses you up onto the ring").not.toBeNull();
  await g.shot(shots("hoop-1-ring"));
  for (const w of p.walk) expect(await g.walk(w)).toBe(true);
  const HOLD = 0.12;
  let flight = 0.8;
  let gap = 0.1;
  const bearing = async (at: V) => {
    const w = await where(page, at);
    return (Math.atan2(w.right, w.ahead) * 180) / Math.PI;
  };
  const before = await bearing(p.tiles[0].at);
  await play.look(10, 0, 80);
  const sign = Math.sign(before - (await bearing(p.tiles[0].at))) || 1;
  const aim = async (at: V) => {
    const err = await bearing(at);
    if (Math.abs(err) > 3) await play.look(sign * err, 0, 20);
  };
  const across = (at: V, x: { pos: V; up: V }) => {
    const d = at.map((c, i) => c - x.pos[i]);
    const h = d.reduce((a, c, i) => a + c * x.up[i], 0);
    return Math.hypot(...d.map((c, i) => c - h * x.up[i]));
  };
  const hop = async (at: V, next: V | null) => {
    const from = await g.seen();
    await page.keyboard.down("KeyW");
    await page.keyboard.down("Space");
    await game(page, HOLD);
    await page.keyboard.up("Space");
    let left = false;
    let steering = true;
    let aimed = !next;
    let closest = Infinity;
    let last = from.t;
    let widest = 0;
    for (;;) {
      const x = await g.seen();
      widest = Math.max(widest, x.t - last);
      last = x.t;
      const done = x.deaths > from.deaths || (left && x.grounded) || x.t - from.t > 3;
      if (done || (steering && (across(at, x) < 0.7 || across(at, x) > closest + 0.15))) {
        if (steering) await page.keyboard.up("KeyW");
        steering = false;
      }
      if (done) return { ...x, widest };
      if (!x.grounded) left = true;
      closest = Math.min(closest, across(at, x));
      if (!steering && !aimed && left) {
        aimed = true;
        await aim(next!);
      }
    }
  };
  await aim(p.tiles[0].at);
  await g.shot(shots("hoop-2-beat"));
  const legs = [...p.tiles, { at: p.landing, group: -1 }];
  for (const [k, tile] of legs.entries()) {
    let t0 = (await g.seen()).t;
    if (tile.group >= 0) {
      const late = 0.08 + gap;
      const ready = await g.until((x) => {
        const after = phase(x.t + flight, tile.group) * P;
        return after >= late && after <= (k === 0 ? late + 0.2 : p.on * P - 0.15);
      }, 6000);
      expect(ready, `takeoff window for tile ${k}`).not.toBeNull();
      t0 = ready!.t;
    }
    const s = await hop(tile.at, legs[k + 1]?.at ?? null);
    expect(s.deaths, `tile ${k}`).toBe(0);
    expect(s.grounded, `tile ${k}`).toBe(true);
    if (tile.group >= 0) {
      flight = s.t - t0;
      gap = Math.min(0.3, s.widest);
      console.log(`tile ${k}: flight ${flight.toFixed(2)} s, landed ${(phase(s.t, tile.group) * P).toFixed(2)} s after it turned solid, widest poll ${s.widest.toFixed(2)} s`);
    }
  }
  expect(await g.walk(p.check)).toBe(true);
  await g.face(p.rim);
  await page.keyboard.down("KeyW");
  const under = await g.until((x) => x.grounded && x.up[1] < -0.9, 8000);
  await page.keyboard.up("KeyW");
  expect(under, "walking off the far rim takes you round onto the underside").not.toBeNull();
  expect(await g.walk(p.lamp, { near: 0.4 })).toBe(true);
  await expect.poll(async () => (await g.seen()).lit, { timeout: 4000 }).toContain("hoop");
  await g.shot(shots("hoop-3-lit"));
});

test("gust: vane bloom, windy bridge, crumbling tiles, vent, runway, bellows, summit", async ({ page, play }) => {
  test.setTimeout(300_000);
  const g = galaxy(page, play);
  await g.open("gust:rusk");
  const p = await g.points<Record<string, V | V[]>>(
    "/src/worlds/galaxy/planets/gust.ts",
    `(() => { const { COURSE, deck } = mod; const c = COURSE.start.at.clone().sub(COURSE.start.at).add(deck(0, 0, 0).at);
      const d = COURSE.start.at.clone().sub(c).normalize(); d.y += 0.6; d.normalize();
      return { pad: c.clone().addScaledVector(d, 5), bridge: COURSE.bridge.map((s) => s.at), tiles: COURSE.tiles.map((s) => s.at), rest: COURSE.rest.at, vent: COURSE.vent.at,
        ledge: deck(-11, 10.4, 6).at, ledgeEnd: deck(-15, 10.4, 6).at, runway: COURSE.runway.map((s) => s.at), landing: COURSE.landing.at, c3: deck(-15, -2.2, 1).at,
        bellows: COURSE.bellows.at, summit: COURSE.summit.at, lamp: deck(-15.8, -6.6, 8).at,
        marks: [deck(-11, -12.2, 0).at, deck(-11, 6, 0).at, deck(-11, 10.6, 6).at, deck(-15, -2.2, 1).at] };
    })()`,
  );
  const one = (k: string) => p[k] as V;
  const many = (k: string) => p[k] as V[];
  g.mark(Object.fromEntries(many("marks").map((m, i) => [`gust:c${i}`, m])), [...many("bridge"), ...many("tiles"), one("rest"), one("landing"), one("summit")]);
  const phase = (t: number) => ((t % 4.4) + 4.4) % 4.4;
  const calmStart = (x: { t: number }) => phase(x.t) > 0.05 && phase(x.t) < 0.4;
  const gusting = (x: { t: number }) => phase(x.t) > 2.8 && phase(x.t) < 3.3;
  await g.calibrate();
  expect(await g.walk(one("pad"), { near: 0.5 })).toBe(true);
  await play.hold("Space", 300);
  const on = await g.until((x) => x.grounded && Math.hypot(...x.pos.map((c, i) => c - one("bridge")[0][i])) < 6, 12_000);
  expect(on, "the vane bloom flies you onto the course").not.toBeNull();
  await g.shot(shots("gust-1-start"));
  for (const b of many("bridge")) expect(await g.walk(b)).toBe(true);
  await g.face(many("tiles")[0]);
  await g.until(calmStart, 6000);
  expect((await g.jumpTo(many("tiles")[0], { fast: true, lead: 40, next: many("tiles")[1] })).deaths, "tile 0").toBe(0);
  expect((await g.jumpTo(many("tiles")[1], { fast: true, lead: 40 })).deaths, "the solid middle tile").toBe(0);
  expect(await g.walk(many("tiles")[1], { near: 0.3 })).toBe(true);
  await g.face(many("tiles")[2]);
  await g.until(calmStart, 6000);
  expect((await g.jumpTo(many("tiles")[2], { fast: true, lead: 40, next: one("rest") })).deaths, "tile 2").toBe(0);
  expect((await g.jumpTo(one("rest"), { fast: true, lead: 40 })).deaths, "tile 3").toBe(0);
  expect(await g.walk(many("marks")[1], { near: 0.4 })).toBe(true);
  expect((await g.seen()).checkpoint).toBe("gust:c1");
  expect(await g.walk(one("vent"), { near: 0.4 })).toBe(true);
  await g.face(one("ledge"));
  await g.shot(shots("gust-2-vent"));
  await g.until(gusting, 6000);
  await page.keyboard.down("Space");
  await game(page, 0.75);
  await page.keyboard.up("Space");
  const ledge = one("ledge");
  const lift = await clock(page);
  let up = null;
  while (!up) {
    const x = await g.seen();
    if (x.grounded) up = x;
    if (x.t - lift > 3) break;
    const d = Math.hypot(ledge[0] - x.pos[0], ledge[2] - x.pos[2]);
    if (d > 0.6 && x.pos[1] > ledge[1] - 0.3) await page.keyboard.down("KeyW");
    else await page.keyboard.up("KeyW");
    await play.sleep(25);
  }
  await page.keyboard.up("KeyW");
  expect(up && up.pos[1] > one("ledge")[1] - 0.5, "the breath lifts you over the vent onto the ledge").toBe(true);
  console.log("on ledge at", JSON.stringify((await g.seen()).pos.map((c, i) => c - one("ledge")[i])));
  await g.shot(shots("gust-2b-ledge"));
  expect(await g.walk(one("ledgeEnd"), { pulse: 250 })).toBe(true);
  await g.until(calmStart, 6000);
  await g.face(one("landing"));
  await g.until(calmStart, 6000);
  const land = one("landing");
  const edge = many("runway")[2];
  expect((await g.dash(land, { jumpAt: Math.hypot(land[0] - edge[0], land[2] - edge[2]) - 0.4, stop: 0.8, maxMs: 6000 })).deaths, "run the crumbling runway and leap down to the landing").toBe(0);
  expect(await g.walk(one("c3"))).toBe(true);
  expect(await g.walk(one("bellows"), { near: 0.3 })).toBe(true);
  await g.face(one("summit"));
  const poundAt = (x: { t: number }) => phase(x.t) > 0.3 && phase(x.t) < 1.2;
  expect(await g.until(poundAt, 6000), "a pound early in the calm").not.toBeNull();
  console.log("pound at wind phase", phase(await clock(page)).toFixed(2));
  await page.keyboard.down("Space");
  await game(page, 0.33);
  await page.keyboard.up("Space");
  await page.keyboard.down("KeyC");
  await game(page, 1 / 60);
  await page.keyboard.up("KeyC");
  const summit = one("summit");
  const keys = { KeyW: false, KeyS: false, KeyA: false, KeyD: false };
  const press = async (k: keyof typeof keys, on: boolean) => {
    if (keys[k] === on) return;
    keys[k] = on;
    if (on) await page.keyboard.down(k);
    else await page.keyboard.up(k);
  };
  const t0 = await clock(page);
  let top = null;
  while (!top) {
    const x = await g.seen();
    if (x.t - t0 > 4 || x.deaths) break;
    if (x.t - t0 > 0.35 && x.grounded) {
      if (x.pos[1] > summit[1] - 0.5) top = x;
      break;
    }
    const w = await where(page, summit);
    await press("KeyW", w.ahead > 0.3);
    await press("KeyS", w.ahead < -0.3);
    await press("KeyD", w.right > 0.3);
    await press("KeyA", w.right < -0.3);
  }
  for (const k of Object.keys(keys) as (keyof typeof keys)[]) await press(k, false);
  expect(top, "a pound on the bellows fires you up onto the summit").not.toBeNull();
  await g.shot(shots("gust-3-summit"));
  expect(await g.walk(one("lamp"), { near: 0.4 })).toBe(true);
  await expect.poll(async () => (await g.seen()).lit, { timeout: 4000 }).toContain("gust");
  await g.shot(shots("gust-4-lit"));
});

test("inkwell: thorn rows in the dark, then a high jump onto the passing moonlet", async ({ page, play }) => {
  test.setTimeout(300_000);
  const g = galaxy(page, play);
  await g.open("inkwell:wick");
  const M = "/src/worlds/galaxy/planets/inkwell.ts";
  const p = await g.points<{ legs: V[]; track: V; period: number }>(
    M,
    `(() => { const r = mod.inkRoute(); const { INK, MOONLET } = mod; const mid = (INK.rows[0] + INK.rows[1]) / 2;
      const steps = Math.ceil(Math.abs(r.gaps[1] - r.gaps[0]) / 0.4);
      const corridor = Array.from({ length: steps + 1 }, (_, k) => r.at(mid, r.gaps[0] + ((r.gaps[1] - r.gaps[0]) * k) / steps).at);
      return { legs: [r.at(0.8, r.gaps[0]).at, r.at(INK.rows[0], r.gaps[0]).at, ...corridor, r.at(INK.rows[1], r.gaps[1]).at, r.at(2.4, r.gaps[1]).at],
        track: r.track(Math.PI / 2).at, period: MOONLET.period };
    })()`,
  );
  await g.calibrate();
  await g.shot(shots("inkwell-1-dark"));
  for (const [i, leg] of p.legs.entries()) expect(await g.walk(leg), `leg ${i}`).toBe(true);
  expect((await g.seen()).checkpoint).toBe("inkwell:c0");
  await g.shot(shots("inkwell-2-thorns"));
  expect(await g.walk(p.track, { near: 0.3 })).toBe(true);
  const over = p.period / 4;
  let caught = false;
  for (let tries = 0; tries < 3 && !caught; tries++) {
    await g.until((x) => {
      const ph = ((x.t % p.period) + p.period) % p.period;
      return ph > over - 0.65 && ph < over - 0.55;
    }, 12_000);
    await page.keyboard.down("KeyC");
    await play.sleep(50);
    await page.keyboard.down("Space");
    await play.sleep(550);
    await page.keyboard.up("Space");
    await page.keyboard.up("KeyC");
    await play.sleep(1500);
    const s = await g.seen();
    caught = s.grounded && Math.hypot(...s.pos.map((c, i) => c - p.track[i])) > 3;
    if (!caught) expect(await g.walk(p.track, { near: 0.3 })).toBe(true);
  }
  expect(caught, "the high jump catches the moonlet").toBe(true);
  await g.shot(shots("inkwell-3-moonlet"));
  for (let i = 0; i < 80 && !(await g.seen()).lit.includes("inkwell"); i++) {
    const t = (await g.seen()).t + 0.15;
    const top = await g.points<V>(M, `(() => { const r = mod.inkRoute(); const m = r.moonAt(${t}); return m.clone().add(m.clone().sub(r.c).normalize().multiplyScalar(mod.MOONLET.radius)); })()`);
    await g.face(top);
    await play.hold("KeyW", 160);
  }
  await expect.poll(async () => (await g.seen()).lit, { timeout: 4000 }).toContain("inkwell");
  await g.shot(shots("inkwell-4-lit"));
});
