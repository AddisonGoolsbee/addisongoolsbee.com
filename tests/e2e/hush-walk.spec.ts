import { expect, test } from "../support/fixtures";
import type { CDPSession, Page } from "@playwright/test";
import type { ConcertState } from "../../src/features/neighbor/concert/act";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const COUNT = 6_553_600;
const SHOTS = process.env.HUSH_WALK_SHOTS;
const LOG = !!process.env.HUSH_WALK_LOG;
const FOUND = ["quiet-power-mittens", "neighbor-noise-complaint", "neighbor-cease-and-desist", "neighbor-postcard", "neighbor-invitation"];
const SPAN = 1.6;

type V = [number, number, number];
type Flat = [number, number];
const dot = (a: number[], b: number[]) => a.reduce((s, c, i) => s + c * b[i], 0);
const sub = (a: number[], b: number[]) => a.map((c, i) => c - b[i]) as V;
const scale = (a: number[], k: number) => a.map((c) => c * k) as V;
const norm = (a: number[]) => scale(a, 1 / Math.hypot(...a));
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] as V;
const flat = (a: number[], up: number[]) => sub(a, scale(up, dot(a, up)));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const yawOf = (dx: number, dz: number) => Math.atan2(-dx, -dz);
const fmt = (p: number[]) => p.map((n) => n.toFixed(2)).join(" ");
const say = (...parts: unknown[]) => LOG && console.log(...parts);

class Thumbs {
  private fingers = new Map<number, { x: number; y: number }>();
  private constructor(
    private page: Page,
    private cdp: CDPSession,
  ) {}
  static async on(page: Page) {
    return new Thumbs(page, await page.context().newCDPSession(page));
  }
  private get w() {
    return this.page.viewportSize()!.width;
  }
  private get h() {
    return this.page.viewportSize()!.height;
  }
  private points() {
    return [...this.fingers].map(([id, p]) => ({ id, ...p }));
  }
  private async down(id: number, x: number, y: number) {
    this.fingers.set(id, { x, y });
    await this.cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: this.points() });
  }
  private async move(id: number, x: number, y: number) {
    this.fingers.set(id, { x, y });
    await this.cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: this.points() });
  }
  private async up(id: number) {
    const p = this.fingers.get(id);
    if (!p) return;
    this.fingers.delete(id);
    await this.cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [{ id, ...p }] });
  }

  async stick(forward: number, side = 0) {
    const bx = 90;
    const by = this.h - 150;
    if (forward === 0 && side === 0) return this.up(1);
    if (!this.fingers.has(1)) await this.down(1, bx, by);
    await this.move(1, bx + side * 60, by - forward * 60);
  }

  async turn(yaw: number, pitch = 0) {
    const rate = SPAN / this.w;
    let px = -yaw / rate;
    let py = -pitch / rate;
    while (Math.hypot(px, py) >= 1) {
      const k = Math.min(1, 160 / Math.hypot(px, py));
      await this.drag(px * k, py * k);
      px -= px * k;
      py -= py * k;
    }
  }

  private async drag(px: number, py: number) {
    const steps = Math.max(1, Math.ceil(Math.hypot(px, py) / 20));
    let x = this.w * 0.75 - px / 2;
    let y = this.h * 0.4 - py / 2;
    await this.down(2, x, y);
    for (let i = 0; i < steps; i++) {
      x += px / steps;
      y += py / steps;
      await this.move(2, x, y);
      await this.page.waitForTimeout(16);
    }
    await this.up(2);
  }

  async jump(hold = 160) {
    const b = (await this.page.getByTestId("touch-jump").boundingBox())!;
    await this.down(4, b.x + b.width / 2, b.y + b.height / 2);
    await this.page.waitForTimeout(hold);
    await this.up(4);
  }
}

const clock = { start: Date.now(), last: Date.now(), worst: 0 };
async function mark(page: Page, step: string) {
  const now = Date.now();
  const gap = await page.evaluate(() => {
    const g = (window as unknown as { __gap: { worst: number } }).__gap;
    const w = g.worst;
    g.worst = 0;
    return w;
  });
  clock.worst = Math.max(clock.worst, gap);
  say(`STEP ${step} at ${((now - clock.start) / 1000).toFixed(1)} s (+${((now - clock.last) / 1000).toFixed(1)} s), worst frame gap ${Math.round(gap)} ms`);
  clock.last = now;
}

async function moonErrors(page: Page, target: V) {
  const d = await page.getByTestId("moon-world").evaluate((el) => ({ pos: (el as HTMLElement).dataset.pos!, look: (el as HTMLElement).dataset.look! }));
  const pos = d.pos.split(" ").map(Number) as V;
  const look = d.look.split(" ").map(Number) as V;
  const up = norm(pos);
  const f = norm(flat(look, up));
  const t = norm(flat(sub(target, pos), up));
  return { pos, yaw: Math.atan2(dot(cross(f, t), up), dot(f, t)), dist: Math.hypot(...flat(sub(target, pos), up)) };
}

async function moonWalk(page: Page, thumbs: Thumbs, target: V, within: number, done: () => Promise<boolean>, limit: number, speed = 1) {
  const start = Date.now();
  let stall = { at: Date.now(), pos: null as V | null };
  let stalls = 0;
  let turns = 0;
  try {
    while (Date.now() - start < limit) {
      if (await done()) return { ok: true, stalls, turns };
      const e = await moonErrors(page, target);
      if (e.dist < within) return { ok: true, stalls, turns };
      if (Math.abs(e.yaw) > 0.07) {
        turns++;
        await thumbs.turn(e.yaw * 0.9);
      }
      await thumbs.stick(e.dist < 2.5 ? Math.min(speed, 0.6) : speed);
      await page.waitForTimeout(150);
      if (Date.now() - stall.at > 2000) {
        say("MOON", ((Date.now() - start) / 1000).toFixed(0), e.dist.toFixed(1), e.yaw.toFixed(2));
        if (stall.pos && Math.hypot(...sub(e.pos, stall.pos)) < 0.4) {
          stalls++;
          say("STALL on the moon at", fmt(e.pos), "dist", e.dist.toFixed(1));
          await thumbs.jump();
        }
        stall = { at: Date.now(), pos: e.pos };
      }
    }
    return { ok: false, stalls, turns };
  } finally {
    await thumbs.stick(0);
  }
}

const yaw = (page: Page) => page.evaluate(() => window.__look!.yaw);
const concert = (page: Page): Promise<ConcertState> => page.evaluate(() => window.__concert!.state());

const uncovered = (page: Page) =>
  page.evaluate(() => {
    const button = document.querySelector("[data-testid=concert-clap]")!;
    const r = button.getBoundingClientRect();
    const i = 4;
    const points = [
      [r.left + r.width / 2, r.top + r.height / 2],
      [r.left + i, r.top + i],
      [r.right - i, r.top + i],
      [r.left + i, r.bottom - i],
      [r.right - i, r.bottom - i],
    ];
    return points.filter(([x, y]) => !button.contains(document.elementFromPoint(x, y))).map(([x, y]) => {
      const e = document.elementFromPoint(x, y) as HTMLElement | null;
      return `${Math.round(x)},${Math.round(y)} under ${e?.dataset.testid ?? e?.tagName}`;
    });
  });

async function tapAlong(page: Page, last: number, at: { x: number; y: number }) {
  let taps = 0;
  for (let guard = 0; guard < 400; guard++) {
    const [s, now] = await page.evaluate(() => [window.__concert!.state(), performance.now()] as const);
    if (s.phase !== "play" || s.section > last) break;
    if (s.next === null || s.next - now > 400) {
      await page.waitForTimeout(s.next === null ? 50 : Math.min(300, s.next - now - 350));
      continue;
    }
    await page.waitForTimeout(Math.max(0, s.next - now - 20));
    await page.touchscreen.tap(at.x, at.y);
    taps++;
    await page.waitForTimeout(120);
  }
  return taps;
}

async function flatWalk(page: Page, thumbs: Thumbs, feet: () => Promise<V>, path: Flat[], within: number, done: () => Promise<boolean>, limit: number) {
  const start = Date.now();
  let i = 0;
  let stall = { at: Date.now(), pos: await feet() };
  let stalls = 0;
  let turns = 0;
  try {
    while (Date.now() - start < limit) {
      if (await done()) return { ok: true, stalls, turns };
      const p = await feet();
      const [tx, tz] = path[i];
      const dist = Math.hypot(tx - p[0], tz - p[2]);
      const last = i === path.length - 1;
      if (dist < (last ? within : 0.6)) {
        if (last) return { ok: true, stalls, turns };
        i++;
        continue;
      }
      const err = wrap(yawOf(tx - p[0], tz - p[2]) - (await yaw(page)));
      if (Math.abs(err) > 0.07) {
        turns++;
        await thumbs.turn(err * 0.9);
      }
      await thumbs.stick(dist < 1.5 ? 0.55 : 0.9);
      await page.waitForTimeout(150);
      if (Date.now() - stall.at > 2000) {
        say("WALK", i, dist.toFixed(2), fmt(p), "yaw", (await yaw(page)).toFixed(2), "err", err.toFixed(2));
        if (Math.hypot(p[0] - stall.pos[0], p[2] - stall.pos[2]) < 0.4) {
          stalls++;
          say("STALL at", fmt(p), "toward", path[i].join(" "));
          await thumbs.jump();
        }
        stall = { at: Date.now(), pos: p };
      }
    }
    return { ok: false, stalls, turns };
  } finally {
    await thumbs.stick(0);
  }
}

test("on a phone, holding the postcard, you walk from where the moon puts you to the concert stage on Hush", { tag: "@realtime" }, async ({ page }) => {
  test.setTimeout(300_000);
  await page.addInitScript(
    ([count, found]) => {
      const gap = { worst: 0, last: performance.now() };
      (window as unknown as { __gap: typeof gap }).__gap = gap;
      const tick = (t: number) => {
        gap.worst = Math.max(gap.worst, t - gap.last);
        gap.last = t;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      if (localStorage.getItem("high-fives") !== null) return;
      localStorage.setItem("high-fives", String(count));
      localStorage.setItem("high-fives-seal", ((Number(count) + 1) * 7919).toString(36));
      localStorage.setItem("pocket", JSON.stringify({ v: 1, items: found, found, held: "neighbor-postcard" }));
      localStorage.setItem("quiet-mittens", "off");
    },
    [COUNT, FOUND] as const,
  );

  await page.goto("/moon");
  const moon = page.getByTestId("moon-world");
  await expect(moon).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await page.waitForFunction(() => !!(window as unknown as { __moon?: unknown }).__moon);
  clock.start = clock.last = Date.now();
  await mark(page, "moon loaded");
  clock.worst = 0;
  const thumbs = await Thumbs.on(page);
  await thumbs.stick(0.9);
  await expect(moon).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
  await thumbs.stick(0);
  await expect(moon).toHaveAttribute("data-grounded", "true", { timeout: 20_000 });
  await mark(page, "moon play, on the ground");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("pocket")!).held)).toBe("neighbor-postcard");

  const base = await page.evaluate(() => (window as unknown as { __moon: { neighbor(): { front: V; inside: V } } }).__moon.neighbor());
  say("moon spawn to the base stoop", (await moonErrors(page, base.front)).dist.toFixed(1), "m");
  const never = () => Promise.resolve(false);
  const across = await moonWalk(page, thumbs, base.front, 0.6, never, 120_000);
  say("moon walk", JSON.stringify(across));
  if (!across.ok && SHOTS) await page.screenshot({ path: `${SHOTS}/moon-stuck.png` });
  expect(across.ok, "walked to the base stoop").toBe(true);
  await mark(page, "at the neighbor's base");
  await expect(moon).toHaveAttribute("data-neighbor-door", "open");

  const inside = await moonWalk(page, thumbs, base.inside, 0.1, () => Promise.resolve(page.url().endsWith("/neighbor")), 20_000, 0.3);
  say("moon door at a gentle push", JSON.stringify(inside));
  await expect(page).toHaveURL(/\/neighbor$/, { timeout: 15_000 });
  expect(inside.stalls, "the stoop climbs without a jump").toBe(0);
  await mark(page, "through the moon door into the empty house");

  const house = page.getByTestId("neighbor-house");
  await page.waitForFunction(() => !!window.__house, null, { timeout: 20_000 });
  await expect(house).toHaveAttribute("data-house", "empty");
  const houseFeet = () => page.evaluate(() => window.__house!.feet());
  const arrived = await houseFeet();
  say("house arrival", fmt(arrived));
  expect(arrived[1], "arrives on the house floor").toBeLessThan(0.3);
  const onHush = () => Promise.resolve(page.url().endsWith("/hush"));
  const room = await flatWalk(page, thumbs, houseFeet, [[0.6, 5.2], [3.5, 1.2], [3.6, -3.6], [0.25, -5.6], [0, -6.3], [0, -9]], 0.2, onHush, 90_000);
  say("house walk", JSON.stringify(room));
  expect(room.stalls).toBe(0);
  await expect(page).toHaveURL(/\/hush$/, { timeout: 15_000 });
  await mark(page, "through the back doorway to Hush");

  const root = page.getByTestId("hush");
  await page.waitForFunction(() => !!window.__far && !!window.__concert, null, { timeout: 20_000 });
  const farFeet = () => page.evaluate(() => window.__far!.feet());
  say("hush arrival", fmt(await farFeet()));
  const out = await flatWalk(page, thumbs, farFeet, [[0, 12.2]], 0.4, never, 20_000);
  say("crate exit", JSON.stringify(out));
  await mark(page, "out of the crate");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/crate-exit.png` });

  await expect(root).toHaveAttribute("data-concert", "wait");
  const [sx, , sz] = (await page.evaluate(() => window.__concert!.state())).stage;
  const onStage = async () => (await root.getAttribute("data-concert")) !== "wait";
  const toStage = await flatWalk(page, thumbs, farFeet, [[0, 8], [-1.6, 3], [sx, sz]], 0.3, onStage, 60_000);
  say("stage walk", JSON.stringify(toStage));
  expect(out.stalls + toStage.stalls).toBe(0);
  await expect(root).not.toHaveAttribute("data-concert", "wait", { timeout: 5_000 });
  await mark(page, `on the stage (${await root.getAttribute("data-concert")})`);
  expect(clock.worst, "no pause over 5 s once the moon started").toBeLessThan(5_000);
  expect(await page.evaluate(() => [window.visualViewport!.scale, scrollX, scrollY])).toEqual([1, 0, 0]);

  await expect
    .poll(
      async () => {
        await page.evaluate(() => window.__far!.skip());
        return (await concert(page)).phase;
      },
      { timeout: 20_000, intervals: [300] },
    )
    .toBe("play");
  const clap = page.getByTestId("concert-clap");
  await expect(clap, "walked in, the concert still has its Clap button").toBeInViewport();
  await expect(page.getByTestId("pocket-held")).toBeVisible();
  expect(await uncovered(page), "nothing sits over the Clap button").toEqual([]);
  const box = (await clap.boundingBox())!;
  const taps = await tapAlong(page, 1, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  expect(taps).toBeGreaterThan(5);
  await expect.poll(async () => (await concert(page)).section, { timeout: 15_000 }).toBe(2);
  const played = await concert(page);
  expect(played.take, "the first section lands without his waiting lines").toBe(0);
  expect(played.total).toBeGreaterThanOrEqual(4);
  await expect(clap).toBeInViewport();
  expect(await uncovered(page), "nothing sits over the Clap button").toEqual([]);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/walked-in-concert.png` });
  await mark(page, "first section clapped by tapping");
});
