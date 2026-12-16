import type { Page } from "@playwright/test";
import { test, expect } from "./play";
import { galaxy, type V } from "./galaxy-b";
import { data, twoIn, vec } from "./galaxy-divot-kit";

const hook = <T,>(page: Page, fn: string, ...args: unknown[]) => page.evaluate(([f, a]) => ((window as unknown as { __galaxy: Record<string, (...x: unknown[]) => unknown> }).__galaxy[f as string] as (...x: unknown[]) => unknown)(...(a as unknown[])), [fn, args] as const) as Promise<T>;
const OUT = process.env.DIVOT_DISC_OUT;
const shot = (page: Page, name: string) => page.screenshot({ path: OUT ? `${OUT}/${name}.png` : test.info().outputPath(`${name}.png`) });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon", "galaxy"] })));
});

test("Divot cup 3: once cups 1 and 2 are in, gold motes rise from the pad beside the disc, and a jump there lands you on top by the ball", async ({ page, play }) => {
  test.setTimeout(600_000);
  const g = galaxy(page, play);
  await g.open("divot:tee");
  const at = await g.points<{ pad: V; up: V; under: V }>("/src/worlds/galaxy/planets/divot.ts", "({ pad: mod.boardPad().at, up: mod.DISC.up, under: mod.underDisc().at })");
  const along = (s: { up: V }) => s.up.reduce((a, c, i) => a + c * at.up[i], 0);
  const lift = async () => (await hook<{ shown: boolean }[]>(page, "named", "divot-lift"))[0].shown;
  expect(await lift(), "no motes before cup 3 is next").toBe(false);
  await twoIn(page, play, g);
  await expect.poll(lift, { message: "gold motes rise from the boarding pad", timeout: 5000 }).toBe(true);
  await g.face(at.pad);
  await play.look(0, 14, 300);
  await play.sleep(600);
  await shot(page, "motes-from-the-tee");
  await play.look(0, -14, 300);
  expect(await g.walk(at.under, { near: 0.6 })).toBe(true);
  await g.face(at.pad);
  await play.look(0, 22, 300);
  await play.sleep(600);
  await shot(page, "under-disc-motes-from-pad");
  await play.look(0, -22, 300);
  expect(await g.walk(at.pad, { near: 0.45 }), "walked onto the gold pad the motes rise from").toBe(true);
  await play.sleep(1300);
  await play.hold("Space", 120);
  await g.until((s) => s.grounded && along(s) > 0.99, 8000);
  const ball = vec((await data(page)).divotAt);
  const near = await hook<{ distance: number }>(page, "where", ball);
  console.log(`on the disc ${near.distance} m from the ball`);
  expect(near.distance, "landed on top of the disc beside the teed ball").toBeLessThan(1.8);
  expect(await lift(), "motes stop once you are on top").toBe(false);
  await play.sleep(600);
  await shot(page, "on-disc-by-ball");
});
