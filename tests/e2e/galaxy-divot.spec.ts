import { test, expect } from "../support/fixtures";
import type { Page } from "@playwright/test";
import { facing, on, perpendicular, rotateDir } from "../../src/worlds/galaxy/kit/place";
import { DIVOT, WICK } from "../../src/worlds/galaxy/layout";

type Local = { distance: number; ahead: number; right: number; above: number };

interface DivotProbe {
  stand(spot: string): void;
  pad(id: string): boolean;
  where(p: number[]): Local;
  act(steps: { turn?: number; pitch?: number }[]): unknown;
  observe(): { t: number };
  inView(p: number[]): { frame: boolean; camera: boolean };
}

const world = (page: Page) => page.getByTestId("galaxy-world");
const stat = async (page: Page, key: string) => (await world(page).getAttribute(`data-${key}`)) ?? "";
const vec = async (page: Page, key: string) => (await stat(page, key)).split(" ").map(Number);
const stand = (page: Page, spot: string) => page.evaluate((s) => (window as unknown as { __galaxy: DivotProbe }).__galaxy.stand(s), spot);
const toPad = (page: Page) => page.evaluate(() => (window as unknown as { __galaxy: DivotProbe }).__galaxy.pad("divot-home"));
const where = (page: Page, p: number[]) => page.evaluate((q) => (window as unknown as { __galaxy: DivotProbe }).__galaxy.where(q), p);
const sight = (page: Page, p: number[]) => page.evaluate((q) => (window as unknown as { __galaxy: DivotProbe }).__galaxy.inView(q), p);
const turn = (page: Page, deg: number) => page.evaluate((d) => (window as unknown as { __galaxy: DivotProbe }).__galaxy.act([{ turn: d }]), deg);
const gap = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const SHOT = process.env.DIVOT_SIGN_SHOT;
const TEE = facing(DIVOT.center, WICK.center, 0.2);
const SIGN = on(DIVOT.center, DIVOT.radius, rotateDir(TEE, rotateDir(perpendicular(TEE), TEE, 1.5), 1.3 / DIVOT.radius)).at.toArray();

async function finishedVisit(page: Page) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem("galaxy:v1", JSON.stringify({ lit: [], glints: [], seen: [], pieces: ["divot"] }));
    sessionStorage.removeItem("galaxy:here");
  });
  await page.goto("/galaxy");
  await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
  await page.waitForFunction(() => !!(window as unknown as { __galaxy?: unknown }).__galaxy);
}

async function settle(page: Page, seconds: number) {
  const t = () => page.evaluate(() => (window as unknown as { __galaxy: DivotProbe }).__galaxy.observe().t);
  const from = await t();
  await expect.poll(t, { timeout: 60_000 }).toBeGreaterThanOrEqual(from + seconds);
}

async function bearing(page: Page, from: number[], to: number[]) {
  const a = await where(page, from);
  const b = await where(page, to);
  return Math.atan2(b.right - a.right, b.ahead - a.ahead);
}

async function face(page: Page, from: number[], to: number[]) {
  let sign = 1;
  let angle = await bearing(page, from, to);
  for (let k = 0; k < 6 && Math.abs(angle) > 0.02; k++) {
    await turn(page, (sign * angle * 180) / Math.PI);
    const next = await bearing(page, from, to);
    if (Math.abs(next) > Math.abs(angle)) sign = -sign;
    angle = next;
  }
  expect(Math.abs(angle)).toBeLessThan(0.05);
}

const HOLD = 0.46;

async function doubleJump(page: Page) {
  const jumps = Number(await stat(page, "jumps"));
  const putts = Number(await stat(page, "divot-putts"));
  await page.evaluate(
    ([hold, n]) => {
      (window as unknown as { __jump: Promise<Record<string, string>> }).__jump = new Promise<Record<string, string>>((resolve, reject) => {
        const d = document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset;
        const key = (type: string) => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(type, { code: "Space", key: " ", bubbles: true, cancelable: true }));
        const log: Record<string, string> = {};
        let upFrame = -1;
        const quit = setTimeout(() => reject(new Error(`double jump timed out ${JSON.stringify(log)}`)), 10_000);
        const step = () => {
          if (!log.off && d.grounded === "false") log.off = d.t!;
          if (log.off && !log.up && Number(d.t) >= Number(log.off) + hold) {
            key("keyup");
            log.up = d.t!;
            upFrame = Number(d.frame);
          } else if (log.up && !log.down && Number(d.frame) > upFrame) {
            log.air = d.grounded!;
            key("keydown");
            log.down = d.t!;
          } else if (log.down && (Number(d.divotPutts) > n || d.grounded === "true")) {
            key("keyup");
            log.end = d.t!;
            log.landed = d.grounded!;
            clearTimeout(quit);
            resolve(log);
            return;
          }
          requestAnimationFrame(step);
        };
        step();
      });
    },
    [HOLD, putts] as const,
  );
  await page.keyboard.down("Space");
  const log = await page.evaluate(() => (window as unknown as { __jump: Promise<Record<string, string>> }).__jump);
  await page.keyboard.up("Space");
  expect(log.air, `still in the air for the second press ${JSON.stringify(log)}`).toBe("false");
  expect(Number(await stat(page, "divot-putts")), `the double jump struck the putt (${JSON.stringify(log)}, jumps +${Number(await stat(page, "jumps")) - jumps})`).toBe(putts + 1);
}

async function roll(page: Page, tee: number[], pad: number[]) {
  return page.evaluate(
    ([tee, pad]) =>
      new Promise<{ closest: number; rest: number[] }>((resolve, reject) => {
        const d = document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset;
        const at = () => d.divotAt!.split(" ").map(Number);
        const gap = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        const start = Number(d.t);
        let closest = Infinity;
        let moved = false;
        let still = { at: at(), t: start };
        const step = () => {
          const p = at();
          const t = Number(d.t);
          closest = Math.min(closest, gap(p, pad));
          moved ||= gap(p, tee) > 1;
          if (gap(p, still.at) > 0.01) still = { at: p, t };
          if (moved && t - still.t >= 0.3) return resolve({ closest, rest: p });
          if (t - start > 30) return reject(new Error(`the ball was still rolling 30 s of game time after the putt (moved ${moved}, at ${p})`));
          requestAnimationFrame(step);
        };
        step();
      }),
    [tee, pad] as const,
  );
}

async function inReach(page: Page) {
  const ball = await where(page, await vec(page, "divot-at"));
  expect(Math.hypot(ball.ahead, ball.right), "the gnome stands within reach of the ball").toBeLessThan(1.3);
}

test.describe("Divot after it's finished", () => {
  test.slow();

  test.describe("in a small window, so frames keep pace under load", () => {
    test.use({ viewport: { width: 480, height: 300 } });

    test("tees the ball back up, takes a double jump putt from a real Space press and a frame-timed second press, and the pad clears the ball and still launches you", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await finishedVisit(page);
      await expect(world(page)).toHaveAttribute("data-pieces", /(^| )divot( |$)/);

      await toPad(page);
      await expect(world(page)).toHaveAttribute("data-planet", "divot", { timeout: 5_000 });
      await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 5_000 });
      const pad = await vec(page, "pos");

      await stand(page, "divot:tee");
      await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 5_000 });
      await settle(page, 0.5);
      await expect(world(page)).toHaveAttribute("data-divot-cups", "000");
      await expect(world(page)).toHaveAttribute("data-divot-gold", "0");
      const tee = await vec(page, "divot-at");
      expect(Number(await stat(page, "divot-ball"))).toBeLessThan(0.4);

      await face(page, tee, pad);
      await inReach(page);
      await doubleJump(page);
      const { closest, rest } = await roll(page, tee, pad);
      expect(closest, "the putt ran onto the pad").toBeLessThan(0.95);
      expect(gap(rest, pad), "the ball rolled clear of the pad").toBeGreaterThan(0.95);
      expect(gap(rest, pad)).toBeLessThan(1.8);
      await expect(world(page)).toHaveAttribute("data-divot-back", "0");
      await expect(world(page)).toHaveAttribute("data-pieces", /(^| )divot( |$)/);

      await toPad(page);
      await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 5_000 });
      await settle(page, 0.3);
      await page.keyboard.down("Space");
      await expect.poll(async () => (await stat(page, "flown")).split(" "), { timeout: 10_000 }).toContain("divot-home");
      await page.keyboard.up("Space");
      expect(errors).toEqual([]);
    });
  });

  test("keeps a long putt in view while it rolls round the planet, then eases back to the gnome once it rests", async ({ page }) => {
    await finishedVisit(page);
    await stand(page, "divot:tee");
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 5_000 });
    await settle(page, 0.5);
    await turn(page, 90);
    await expect(world(page)).toHaveAttribute("data-divot-watch", "aim", { timeout: 5_000 });
    await settle(page, 1);
    const ball = await vec(page, "divot-at");
    expect(await sight(page, ball)).toMatchObject({ frame: true, camera: true });
    const rolling = page.evaluate(
      () =>
        new Promise<{ frames: number; lost: string[]; far: number }>((resolve, reject) => {
          const d = document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset;
          const g = (window as unknown as { __galaxy: DivotProbe }).__galaxy;
          const from = d.divotAt!.split(" ").map(Number);
          const quit = setTimeout(() => reject(new Error("the roll never ended")), 50_000);
          let frames = 0;
          let far = 0;
          const lost: string[] = [];
          const step = () => {
            if (d.divotWatch === "roll") {
              const at = d.divotAt!.split(" ").map(Number);
              const v = g.inView(at);
              frames++;
              far = Math.max(far, Math.hypot(at[0] - from[0], at[1] - from[1], at[2] - from[2]));
              if (!v.frame || !v.camera) lost.push(`${d.t} ${v.frame ? "behind something" : "out of frame"}`);
            } else if (frames) {
              clearTimeout(quit);
              return resolve({ frames, lost, far });
            }
            requestAnimationFrame(step);
          };
          step();
        }),
    );
    await doubleJump(page);
    const roll = await rolling;
    expect(roll.far, "a long putt").toBeGreaterThan(4.5);
    expect(roll.frames).toBeGreaterThan(20);
    expect(roll.lost, `${roll.frames} frames watched`).toEqual([]);
    await expect(world(page)).toHaveAttribute("data-divot-watch", "");
    await settle(page, 1);
    expect(await sight(page, await vec(page, "pos")), "back on the gnome").toMatchObject({ frame: true, camera: true });
    const left = await sight(page, await vec(page, "divot-at"));
    expect(left.frame && left.camera, "the ball rolled out of the gnome's view").toBe(false);
  });

  test("stands a double jump sign by the tee", async ({ page }) => {
    await finishedVisit(page);
    await stand(page, "divot:tee");
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 5_000 });
    await settle(page, 0.3);
    const feet = await vec(page, "pos");
    await face(page, feet, SIGN);
    await turn(page, 30);
    await settle(page, 1);
    const at = await where(page, SIGN);
    expect(at.distance).toBeLessThan(3);
    if (SHOT) await page.screenshot({ path: SHOT });
  });
});
