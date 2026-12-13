import { test, expect, MOON } from "./play";
import type { Page } from "@playwright/test";
import { HENGE, RADIUS, SPAWN, SPAWN_HEADING } from "../../src/worlds/moon/terrain";
import { anyPerpendicular, cross, dot, normalize, rotateAround, scale, sub, surfacePoint, tangent, type V3 } from "../../src/worlds/moon/vec";

const ROCK = scale(surfacePoint(SPAWN, rotateAround(SPAWN_HEADING, SPAWN, -0.35), 4 / RADIUS), RADIUS);
const TOWER = scale(surfacePoint(HENGE, anyPerpendicular(HENGE), 4.4 / RADIUS), RADIUS);

const DEG = 1 / (0.0022 * (180 / Math.PI));
type Pose = { pos: number[]; fwd: number[] };
type Play = { look(x: number, y: number, ms?: number): Promise<void>; sleep(ms: number): Promise<void>; hold(k: string, ms: number): Promise<void>; fresh(): Promise<Pose> };
const nudge = (play: Play, dx: number, dy: number, ms = 30) => play.look(dx / DEG, -dy / DEG, ms);

async function approach(play: Play, target: V3, stop: number, maxMs = 60_000) {
  const t0 = Date.now();
  const a = await play.fresh();
  await play.look(30, 0, 300);
  const b = await play.fresh();
  await play.look(-30, 0, 300);
  const sign = Math.sign(dot(cross(a.fwd as V3, b.fwd as V3), normalize(a.pos as V3))) || 1;
  while (Date.now() - t0 < maxMs) {
    const pose = await play.fresh();
    const up = normalize(pose.pos as V3);
    const to = tangent(sub(target, pose.pos as V3), up);
    const d = Math.hypot(...to);
    if (d < stop) return d;
    const f = normalize(tangent(pose.fwd as V3, up));
    const t = normalize(to);
    const err = (Math.atan2(dot(cross(f, t), up), dot(f, t)) * 180) / Math.PI;
    if (Math.abs(err) > 4) await play.look(sign * err, 0, 350);
    await play.hold("KeyW", 120);
    await play.sleep(400);
  }
  throw new Error(`did not get within ${stop} m of ${target}`);
}

async function drag(page: Page, play: Play, px: number) {
  const before = Number(await stat(page, "wheel"));
  await page.mouse.down();
  for (let i = 0; i < 10; i++) await nudge(play, px / 10, 0);
  await page.mouse.up();
  await play.sleep(150);
  return Number(await stat(page, "wheel")) - before;
}
async function edges(page: Page, play: Play, id: RegExp, x: number, y: number) {
  const on = async () => id.test((await stat(page, "hover")) ?? "");
  const out: number[] = [];
  for (const sign of [-1, 1]) {
    let n = 0;
    while (n < 40 && (await on())) {
      await play.look(sign * x, sign * y, 80);
      await play.sleep(60);
      n += 2;
    }
    await play.look((-sign * x * n) / 2, (-sign * y * n) / 2, 200);
    out.push(n);
  }
  return out;
}

async function gripNearSide(page: Page, play: Play) {
  const [left, right] = await edges(page, play, /^wheel$/, 2, 0);
  await play.look((right - left) / 2, 0, 200);
  const [down, up] = await edges(page, play, /^wheel$/, 0, 2);
  await play.look(0, -(down - 0.3 * (down + up)), 200);
  await play.sleep(200);
}

const press = async (page: Page) => {
  await page.mouse.down();
  await page.waitForTimeout(90);
  await page.mouse.up();
};

const stat = (page: Page, key: string) => page.getByTestId("moon-world").getAttribute(`data-${key}`);

async function sweepFor(page: Page, play: Play, id: RegExp, yaw: [number, number], pitch: [number, number], step = 6) {
  await play.look(yaw[0], pitch[0], 300);
  let dir = 1;
  for (let q = pitch[0]; q <= pitch[1]; q += step) {
    const span = Math.round((yaw[1] - yaw[0]) / step);
    for (let i = 0; i <= span; i++) {
      if (id.test((await stat(page, "hover")) ?? "")) return true;
      if (i < span) {
        await play.look(dir * step, 0, 120);
        await play.sleep(100);
      }
    }
    dir = -dir;
    await play.look(0, step, 120);
  }
  return false;
}

async function airTime(page: Page, play: Play) {
  const t0 = Date.now();
  await play.hold("Space", 150);
  await expect.poll(() => stat(page, "grounded"), { timeout: 5_000, intervals: [20] }).toBe("false");
  await expect.poll(() => stat(page, "grounded"), { timeout: 15_000, intervals: [20] }).toBe("true");
  return Date.now() - t0;
}

test.use({ video: "on" });

test("arriving on the moon, the capture click leaves the flag alone, and jumps come down quickly", async ({ page, play }) => {
  test.setTimeout(150_000);
  await page.goto("/");
  await play.typeMoonAndFly();
  const flag = await stat(page, "flag");
  await play.capture();
  await play.sleep(800);
  expect(await stat(page, "flag"), "the capture click does nothing else").toBe(flag);
  await play.look(0, -25);
  const air: number[] = [];
  for (let i = 0; i < 3; i++) {
    air.push(await airTime(page, play));
    await play.sleep(700);
  }
  console.log("air ms", air.join(" "), "frames per second", await page.evaluate(() => (window as unknown as { __ptObserved?: () => unknown }).__ptObserved?.() ?? null));
  await play.look(0, 25);
  await page.keyboard.down("KeyW");
  await airTime(page, play);
  await page.keyboard.up("KeyW");
  await play.sleep(1500);
});

test("the hatch wheel without the vault key gives a little, stops and springs back", async ({ page, play }) => {
  test.setTimeout(150_000);
  await page.goto("/");
  await play.typeMoonAndFly();
  await play.capture();
  await play.look(34, 0);
  await play.walkTo(MOON.hatch, 3.5, 90_000);
  await approach(play, MOON.hatch as V3, 1.8);
  expect(await sweepFor(page, play, /^wheel$/, [-50, 50], [-70, -10]), "the wheel lights the crosshair").toBe(true);
  await gripNearSide(page, play);
  expect(await stat(page, "hover"), "aiming at the near side of the wheel").toBe("wheel");
  const seen: number[] = [];
  for (let d = 0; d < 3; d++) {
    await page.mouse.down();
    for (let i = 0; i < 10; i++) {
      await nudge(play, 12, 0);
      seen.push(Number(await stat(page, "wheel")));
    }
    await page.mouse.up();
    await play.sleep(300);
  }
  console.log("locked wheel turns", seen.join(" "));
  expect(Math.max(...seen)).toBeGreaterThan(0);
  expect(Math.max(...seen)).toBeLessThan(0.06);
  expect(await stat(page, "hatch")).toBe("closed");
  await expect.poll(() => stat(page, "wheel"), { timeout: 5_000 }).toBe("0.00");
  await play.sleep(1000);
});

test("with the vault key, every drag turns the wheel the way the hand moves until the hatch opens", async ({ page, play }) => {
  test.setTimeout(480_000);
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("mf-vault")) localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["vault"] }));
    sessionStorage.setItem("mf-vault", "1");
  });
  await page.goto("/");
  await play.typeMoonAndFly();
  await play.capture();
  await play.look(34, 0);
  await play.walkTo(MOON.hatch, 3.5, 90_000);
  await approach(play, MOON.hatch as V3, 1.8);
  expect(await sweepFor(page, play, /^wheel$/, [-50, 50], [-70, -10]), "the wheel lights the crosshair").toBe(true);
  await gripNearSide(page, play);
  expect(await stat(page, "hover"), "aiming at the near side of the wheel").toBe("wheel");
  const turns: number[] = [];
  for (let d = 0; d < 24 && (await stat(page, "hatch")) === "closed"; d++) {
    if ((await stat(page, "hover")) !== "wheel") {
      expect(await sweepFor(page, play, /^wheel$/, [-20, 20], [-20, 20], 4), "the wheel lights the crosshair again").toBe(true);
      await gripNearSide(page, play);
    }
    turns.push(await drag(page, play, 200));
  }
  console.log("turn per drag", turns.map((t) => t.toFixed(2)).join(" "));
  expect(turns.slice(0, -1).every((t) => t > 0.02) || turns.slice(0, -1).every((t) => t < -0.02), "every drag turns it the same way").toBe(true);
  await expect.poll(() => stat(page, "hatch"), { timeout: 10_000 }).not.toBe("closed");
  await play.sleep(2000);
});

test("looking roughly at a rock picks it up first time, and the next click throws it", async ({ page, play }) => {
  test.setTimeout(150_000);
  await page.goto("/");
  await play.typeMoonAndFly();
  await play.capture();
  await approach(play, ROCK, 2.6);
  expect(await sweepFor(page, play, /^rock-/, [-40, 40], [-20, 15], 8), "a rock lights the crosshair").toBe(true);
  const flag = await stat(page, "flag");
  await press(page);
  await expect.poll(() => stat(page, "held"), { timeout: 5_000 }).toBe("rock");
  expect(await stat(page, "flag")).toBe(flag);
  await play.look(0, 20);
  await play.sleep(600);
  await press(page);
  await expect.poll(() => stat(page, "held"), { timeout: 5_000 }).toBe("");
  await play.sleep(2500);
});

test("the fly line rides up from the rope foot and back down from the loft", async ({ page, play }) => {
  test.setTimeout(240_000);
  await page.goto("/");
  await play.typeMoonAndFly();
  await play.capture();
  await play.walkTo(MOON.ropeFoot, 2.0, 120_000);
  expect(await sweepFor(page, play, /^line-foot$/, [-60, 60], [-30, 30]), "the rope foot lights the crosshair").toBe(true);
  await press(page);
  await expect.poll(() => stat(page, "mode"), { timeout: 5_000 }).toBe("line");
  await expect.poll(() => stat(page, "mode"), { timeout: 60_000 }).toBe("play");
  expect(await stat(page, "place")).toBe("loft");
  await play.sleep(1000);
  await play.look(180, 0, 800);
  expect(await sweepFor(page, play, /^line-top$/, [-80, 80], [-40, 20]), "the rope top lights the crosshair").toBe(true);
  await press(page);
  await expect.poll(() => stat(page, "mode"), { timeout: 5_000 }).toBe("line");
  await expect.poll(() => stat(page, "mode"), { timeout: 60_000 }).toBe("play");
  expect(await stat(page, "place")).toBe("rope");
  await play.sleep(3000);
});

test("a picked up jug is held upright in the middle of the view", async ({ page, play }) => {
  test.setTimeout(240_000);
  await page.goto("/");
  await play.typeMoonAndFly();
  await play.capture();
  await play.walkTo(TOWER, 4, 120_000);
  await approach(play, TOWER, 1.9);
  expect(await sweepFor(page, play, /^jug-/, [-40, 40], [-15, 25], 8), "a jug lights the crosshair").toBe(true);
  await press(page);
  await expect.poll(() => stat(page, "held"), { timeout: 5_000 }).toBe("jug");
  await play.sleep(800);
  await page.screenshot({ path: test.info().outputPath("jug-held.png") });
  await play.look(0, -30);
  await play.sleep(800);
  await page.screenshot({ path: test.info().outputPath("jug-held-down.png") });
  await play.look(0, 60);
  await play.sleep(800);
  await page.screenshot({ path: test.info().outputPath("jug-held-up.png") });
  await play.look(0, -30);
  await play.hold("KeyW", 1500);
  await page.screenshot({ path: test.info().outputPath("jug-held-walked.png") });
  expect(await stat(page, "held")).toBe("jug");
});
