import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { face, label, probe, wait, walkTo, world, type P } from "./galaxy-moves";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function onTick(page: Page) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.removeItem("galaxy:v1");
    sessionStorage.removeItem("galaxy:here");
  });
  await page.goto("/galaxy");
  await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
  await probe(page, (g) => g.start("tick"));
  await wait(page, 0.8);
  await page.touchscreen.tap(195, 120);
  return (await page.evaluate(async () => {
    const m = (await import("/src/worlds/galaxy/planets/tick.ts" as string)) as typeof import("../../src/worlds/galaxy/planets/tick");
    const s = m.TOWER.tiny[1];
    return { ball: s.at.clone().addScaledVector(s.up, 0.32).toArray(), on: m.TOWER.frame.spot(0.87, 0).at.toArray() };
  })) as { ball: P; on: P };
}

const putAt = (page: Page, p: P, sx: number, sy: number) =>
  page.evaluate(
    ([p, sx, sy]) =>
      new Promise<void>((done) => {
        const w = window as unknown as { __galaxy: { screen(p: number[]): number[] }; __look: { move(dx: number, dy: number): void } };
        const f = innerHeight / 2 / Math.tan((78 * Math.PI) / 360);
        let n = 0;
        const step = () => {
          const [x, y] = w.__galaxy.screen(p);
          const dx = x - sx;
          const dy = y - sy;
          if (Math.hypot(dx, dy) < 4 || ++n > 30) return done();
          w.__look.move(Math.atan(dx / f) / 0.0022, Math.atan(dy / f) / 0.0022);
          requestAnimationFrame(step);
        };
        step();
      }),
    [p, sx, sy] as const,
  );

const ballOnScreen = (page: Page) => probe(page, (g) => g.screen(g.bodies("tiny-planet").sort((a, b) => g.where(a).distance - g.where(b).distance)[0]));

test("a tap on a tiny planet in reach picks it up on a phone, with the crosshair off it", async ({ page }) => {
  test.setTimeout(120_000);
  const T = await onTick(page);
  await walkTo(page, T.on, 1.2);
  await walkTo(page, T.ball, 1.8);
  await putAt(page, T.ball, 100, 560);
  await wait(page, 0.2);
  const [x, y] = await ballOnScreen(page);
  expect(Math.hypot(x - 195, y - 422)).toBeGreaterThan(120);
  expect(x).toBeGreaterThan(0);
  expect(x).toBeLessThan(390);
  await page.touchscreen.tap(x, y);
  await expect(world(page)).toHaveAttribute("data-held", "tiny-planet", { timeout: 3_000 });
});

test("walking into a tiny planet on a phone offers it with its name and ring, and a tap picks it up", { tag: "@realtime" }, async ({ page }) => {
  test.setTimeout(120_000);
  const T = await onTick(page);
  await walkTo(page, T.on, 1.2);
  await face(page, T.ball);
  await page.keyboard.down("KeyW");
  await expect.poll(() => probe(page, (g, a) => Math.min(...g.bodies("tiny-planet").map((b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]))), T.ball), { timeout: 15_000, intervals: [50] }).toBeGreaterThan(0.15);
  await page.keyboard.up("KeyW");
  await expect(label(page)).toHaveText("Tiny planet", { timeout: 3_000 });
  await expect(label(page)).toHaveCSS("opacity", "1");
  await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", /Tiny planet/);
  await page.touchscreen.tap(195, 120);
  await expect(world(page)).toHaveAttribute("data-held", "tiny-planet", { timeout: 3_000 });
});
