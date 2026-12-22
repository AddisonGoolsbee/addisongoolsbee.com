import type { Page } from "@playwright/test";
import { expect, type Player } from "./play";
import { galaxy, type V } from "./galaxy-b";

export const data = (page: Page) => page.getByTestId("galaxy-world").evaluate((el) => ({ ...(el as HTMLElement).dataset }) as Record<string, string>);
export const vec = (s: string) => s.split(" ").map(Number) as V;

async function gold(page: Page, cup: string, ms: number) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if ((await data(page)).divotLine === cup) return true;
    await page.waitForTimeout(16);
  }
  return false;
}

export async function sink(page: Page, play: Player, cup: number) {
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

export async function twoIn(page: Page, play: Player, g: ReturnType<typeof galaxy>) {
  const cups = await g.points<V[]>("/src/worlds/galaxy/planets/divot.ts", "[0, 1].map((i) => mod.cupSpot(i).at)");
  await play.look(0, -18, 200);
  for (const cup of [0, 1]) {
    await g.walk(vec((await data(page)).divotAt), { near: 0.9 });
    await g.face(cups[cup]);
    await sink(page, play, cup);
    await play.sleep(1600);
  }
  expect((await data(page)).divotCups).toBe("110");
}
