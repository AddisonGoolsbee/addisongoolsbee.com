import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { click, face, label, pitch, probe, turn, wait, walkTo, backOff, where, world, type P } from "./galaxy-moves";

test.use({ viewport: { width: 1280, height: 800 } });

const shot = (name: string) => test.info().outputPath(`${name}.png`);

async function open(page: Page, planet: string) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.removeItem("galaxy:v1");
    sessionStorage.removeItem("galaxy:here");
  });
  await page.goto("/galaxy");
  await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
  await page.mouse.move(640, 400);
  await page.keyboard.press("KeyS");
  await page.waitForFunction(() => !!document.pointerLockElement);
  await probe(page, (g, a) => g.start(["hoop", "puffball"][a[0]]), [planet === "hoop" ? 0 : 1]);
  await wait(page, 0.8);
}

const nearest = async (page: Page, to: P) => {
  const all = (await probe(page, (g) => g.bodies("jug"))) as P[];
  return all.sort((a, b) => Math.hypot(...a.map((x, i) => x - to[i])) - Math.hypot(...b.map((x, i) => x - to[i])))[0];
};

const settles = (page: Page, p: P, within: number, seconds: number) =>
  page.evaluate(
    ([p, within, seconds]) =>
      new Promise<boolean>((done) => {
        const d = document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset;
        const g = (window as unknown as { __galaxy: { where(p: number[]): { distance: number } } }).__galaxy;
        const end = Number(d.t) + seconds;
        const step = () => {
          if (d.grounded === "true" && g.where(p).distance < within) return done(true);
          if (Number(d.t) > end) return done(false);
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    [p, within, seconds] as const,
  );

const runJump = (page: Page, hold: number) =>
  page.evaluate(
    (hold) =>
      new Promise<void>((done) => {
        const d = document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset;
        const press = (type: string, code: string) => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
        const end = Number(d.t) + hold;
        press("keydown", "KeyW");
        press("keydown", "Space");
        let first = true;
        const step = () => {
          if (first) press("keyup", "Space");
          first = false;
          if (Number(d.t) < end) return requestAnimationFrame(step);
          press("keyup", "KeyW");
          done();
        };
        requestAnimationFrame(step);
      }),
    hold,
  );

const level = async (page: Page) => {
  await turn(page, 0, (await pitch(page)) / 0.0022);
  await wait(page, 0.3);
};

const named = async (page: Page) => {
  await expect(label(page)).toHaveText("Water jug", { timeout: 1500 });
  await expect(label(page)).toHaveCSS("opacity", "1", { timeout: 1500 });
};

test("puffball: one jump onto the near cap hops you cap to cap into the jug's cup, where the jug names itself and picks up", async ({ page }) => {
  test.setTimeout(300_000);
  await open(page, "puffball");
  const C = (await page.evaluate(async () => {
    const m = (await import("/src/worlds/galaxy/planets/puffball.ts" as string)) as typeof import("../../src/worlds/galaxy/planets/puffball");
    const l = (await import("/src/worlds/galaxy/layout.ts" as string)) as typeof import("../../src/worlds/galaxy/layout");
    const isle = m.islandFrame();
    const spot = (k: keyof typeof m.CAPS) => {
      const up = isle.at(m.CAPS[k].k, m.CAPS[k].side);
      return { at: l.PUFFBALL.center.clone().addScaledVector(up, l.PUFFBALL.radius), up };
    };
    return { near: m.capTop(spot("near"), m.CAPS.near).at.toArray(), floor: m.cupFloor(spot("jug"), m.CAPS.jug, spot("step").at, 0).at.toArray() };
  })) as { near: P; floor: P };
  await page.screenshot({ path: shot("puffball-arrival") });
  await walkTo(page, C.near, 1.8);
  await backOff(page, C.near, 1.5);
  await wait(page, 0.5);
  await face(page, C.near);
  await runJump(page, 0.4);
  expect(await settles(page, C.floor, 1.2, 8), "in the cup within 8 s of game time").toBe(true);
  await wait(page, 3);
  expect((await where(page, C.floor)).distance).toBeLessThan(1.2);
  expect(Number(await world(page).getAttribute("data-deaths"))).toBe(0);
  expect(Number(await world(page).getAttribute("data-glints")), "the glint over the first hop").toBe(1);
  const jug = await nearest(page, C.floor);
  await face(page, jug);
  await level(page);
  await named(page);
  await page.screenshot({ path: shot("puffball-cup") });
  await click(page);
  await expect(world(page)).toHaveAttribute("data-held", "jug");
});

test("hoop: walking onto the teal mushroom tosses you onto the ring, and the jug names itself at grab reach with a level view", async ({ page }) => {
  test.setTimeout(300_000);
  await open(page, "hoop");
  const H = (await page.evaluate(async () => {
    const m = (await import("/src/worlds/galaxy/planets/hoop.ts" as string)) as typeof import("../../src/worlds/galaxy/planets/hoop");
    const MID = (m.RING.inside + m.RING.outside) / 2;
    return { land: m.ringAt(m.BOUNCE.at, MID).at.toArray(), jug: m.ringAt(-0.4, MID - 1.3).at.toArray(), mid: m.ringAt(0, MID).at.toArray() };
  })) as { land: P; jug: P; mid: P };
  const pad = (await probe(page, (g) => g.bodies("hoop-shroom")))[0] as P;
  await walkTo(page, pad, 0.2);
  expect(await settles(page, H.land, 1.5, 6), "on the ring within 6 s of game time").toBe(true);
  await walkTo(page, H.mid, 0.6);
  const jug = await nearest(page, H.jug);
  const bg: string[] = [];
  for (const d of [2.1, 1.5, 0.9]) {
    await walkTo(page, jug, d);
    await backOff(page, jug, d);
    await face(page, jug);
    await level(page);
    await named(page);
    bg.push(await label(page).evaluate((e) => getComputedStyle(e).backgroundColor));
    if (d === 1.5) await page.screenshot({ path: shot("hoop-prompt") });
  }
  for (const c of bg) expect(c).toMatch(/^rgb\(/);
  expect(Number(await world(page).getAttribute("data-deaths"))).toBe(0);
  await click(page);
  await expect(world(page)).toHaveAttribute("data-held", "jug");
});
