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
}

const world = (page: Page) => page.getByTestId("galaxy-world");
const stat = async (page: Page, key: string) => (await world(page).getAttribute(`data-${key}`)) ?? "";
const vec = async (page: Page, key: string) => (await stat(page, key)).split(" ").map(Number);
const stand = (page: Page, spot: string) => page.evaluate((s) => (window as unknown as { __galaxy: DivotProbe }).__galaxy.stand(s), spot);
const toPad = (page: Page) => page.evaluate(() => (window as unknown as { __galaxy: DivotProbe }).__galaxy.pad("divot-home"));
const where = (page: Page, p: number[]) => page.evaluate((q) => (window as unknown as { __galaxy: DivotProbe }).__galaxy.where(q), p);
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

const RAF = { polling: "raf", timeout: 10_000 } as const;
const HOLD = 0.46;

async function doubleJump(page: Page) {
  const putts = Number(await stat(page, "divot-putts"));
  await page.keyboard.down("Space");
  const off = await page.evaluate(
    (hold) =>
      new Promise<number>((resolve) => {
        const d = document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset;
        let from = -1;
        const check = () => {
          if (from < 0 && d.grounded === "false") from = Number(d.t);
          if (from >= 0 && Number(d.t) >= from + hold) resolve(from);
          else requestAnimationFrame(check);
        };
        check();
      }),
    HOLD,
  );
  await page.keyboard.up("Space");
  const air = await page.evaluate(() => new Promise<string>((resolve) => requestAnimationFrame(() => resolve(document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset.grounded!))));
  const release = await stat(page, "t");
  expect(air, "still in the air for the second press").toBe("false");
  await page.keyboard.down("Space");
  await page.waitForFunction(
    (n) => {
      const d = document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset;
      return Number(d.divotPutts) > n || d.grounded === "true";
    },
    putts,
    RAF,
  );
  await page.keyboard.up("Space");
  expect(Number(await stat(page, "divot-putts")), `the double jump struck the putt (off ${off}, released by ${release})`).toBe(putts + 1);
}

async function inReach(page: Page) {
  const ball = await where(page, await vec(page, "divot-at"));
  expect(Math.hypot(ball.ahead, ball.right), "the gnome stands within reach of the ball").toBeLessThan(1.3);
}

test.describe("Divot after it's finished", () => {
  test.slow();

  test.describe("in a small window, so frames keep pace under load", () => {
    test.use({ viewport: { width: 480, height: 300 } });

    test("tees the ball back up, takes a double jump putt from real keys, and the pad clears the ball and still launches you", async ({ page }) => {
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
      await expect(world(page)).toHaveAttribute("data-divot-gold", "3");
      const tee = await vec(page, "divot-at");
      expect(Number(await stat(page, "divot-ball"))).toBeLessThan(0.4);

      await face(page, tee, pad);
      await inReach(page);
      await doubleJump(page);
      let closest = Infinity;
      let moved = 0;
      await expect
        .poll(
          async () => {
            const at = await vec(page, "divot-at");
            closest = Math.min(closest, gap(at, pad));
            moved = Math.max(moved, gap(at, tee));
            return moved;
          },
          { timeout: 10_000, intervals: [30] },
        )
        .toBeGreaterThan(1);
      await expect
        .poll(
          async () => {
            const at = await vec(page, "divot-at");
            closest = Math.min(closest, gap(at, pad));
            await settle(page, 0.3);
            return gap(at, await vec(page, "divot-at"));
          },
          { timeout: 20_000, intervals: [0] },
        )
        .toBeLessThan(0.01);
      const rest = await vec(page, "divot-at");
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
