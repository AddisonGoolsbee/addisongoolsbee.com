import type { Page } from "@playwright/test";
import { test, expect, type Player } from "./play";
import { galaxy, type V } from "./galaxy-b";

const data = (page: Page) => page.getByTestId("galaxy-world").evaluate((el) => ({ ...(el as HTMLElement).dataset }) as Record<string, string>);
const hook = <T,>(page: Page, fn: string, ...args: unknown[]) => page.evaluate(([f, a]) => ((window as unknown as { __galaxy: Record<string, (...x: unknown[]) => unknown> }).__galaxy[f as string] as (...x: unknown[]) => unknown)(...(a as unknown[])), [fn, args] as const) as Promise<T>;
const vec = (s: string) => s.split(" ").map(Number) as V;
const OUT = process.env.DIVOT_DISC_OUT;
const shot = (page: Page, name: string) => page.screenshot({ path: OUT ? `${OUT}/${name}.png` : test.info().outputPath(`${name}.png`) });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon", "galaxy"] })));
});

async function gold(page: Page, cup: string, ms: number) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if ((await data(page)).divotLine === cup) return true;
    await page.waitForTimeout(16);
  }
  return false;
}

async function sink(page: Page, play: Player, cup: number) {
  const name = `cup${cup}`;
  for (const step of [0, 0.5, -1, 1.5, -2, 2.5, -3, 3.5, -4, 4.5, -5]) {
    await play.look(step, 0, 60);
    if (await gold(page, name, 4000)) break;
  }
  expect((await data(page)).divotLine, `turning near the cup finds a gold line into cup ${cup + 1}`).toBe(name);
  const cups = (await data(page)).divotCups;
  await page.keyboard.down("Space");
  await expect.poll(async () => (await data(page)).grounded, { timeout: 3000, intervals: [16] }).toBe("false");
  await page.keyboard.up("Space");
  await gold(page, name, 450);
  await page.keyboard.down("Space");
  await page.waitForTimeout(120);
  await page.keyboard.up("Space");
  await expect.poll(async () => (await data(page)).divotCups, { message: `the putt sinks cup ${cup + 1}`, timeout: 20_000, intervals: [100] }).not.toBe(cups);
}

test("Divot cup 3: once cups 1 and 2 are in, gold motes rise from the pad beside the disc, and a jump there lands you on top by the ball", async ({ page, play }) => {
  test.setTimeout(600_000);
  const g = galaxy(page, play);
  await g.open("divot:tee");
  const at = await g.points<{ cups: V[]; pad: V; up: V; under: V }>("/src/worlds/galaxy/planets/divot.ts", "({ cups: [0, 1].map((i) => mod.cupSpot(i).at), pad: mod.boardPad().at, up: mod.DISC.up, under: mod.underDisc().at })");
  const along = (s: { up: V }) => s.up.reduce((a, c, i) => a + c * at.up[i], 0);
  const lift = async () => (await hook<{ shown: boolean }[]>(page, "named", "divot-lift"))[0].shown;
  expect(await lift(), "no motes before cup 3 is next").toBe(false);
  await play.look(0, -18, 200);
  for (const cup of [0, 1]) {
    await g.walk(vec((await data(page)).divotAt), { near: 0.9 });
    await g.face(at.cups[cup]);
    await sink(page, play, cup);
    await play.sleep(1600);
  }
  expect((await data(page)).divotCups).toBe("110");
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
