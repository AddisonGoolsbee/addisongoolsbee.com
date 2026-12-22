import type { Page } from "@playwright/test";
import { test, expect, type Player } from "./play";
import { galaxy, type V } from "./galaxy-b";
import { twoIn } from "./galaxy-divot-kit";

const dot = (a: number[], b: number[]) => a.reduce((s, c, i) => s + c * b[i], 0);
const gap = (a: number[], b: number[]) => Math.hypot(...a.map((c, i) => c - b[i]));
const STRATEGY = process.env.DIVOT_BOARD ?? "pad";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon", "galaxy"] })));
});

async function doubleJump(page: Page, play: Player, g: ReturnType<typeof galaxy>) {
  await page.keyboard.down("Space");
  await g.until((s) => !s.grounded, 2000);
  await play.sleep(220);
  await page.keyboard.up("Space");
  await play.sleep(60);
  await play.hold("Space", 120);
}

for (let n = 1; n <= 3; n++)
  test(`Divot disc boarding ${n}: with cups 1 and 2 in, get onto the disc's top by its tee from the green, counting tries (${STRATEGY})`, async ({ page, play }) => {
    test.setTimeout(600_000);
    const g = galaxy(page, play);
    await g.open("divot:tee");
    const p = await g.points<{ under: V; tee: V; up: V; pad: V | null }>("/src/worlds/galaxy/planets/divot.ts", "({ under: mod.underDisc().at, tee: mod.discTee().at, up: mod.DISC.up, pad: mod.boardPad ? mod.boardPad().at : null })");
    const onTop = async () => {
      const s = await g.seen();
      return s.grounded && dot(s.up, p.up) > 0.9 && gap(s.pos, p.tee) < 1.6;
    };
    await twoIn(page, play, g);
    let tries = 0;
    let top = false;
    while (!top && tries < 6) {
      tries++;
      await page.evaluate(() => (window as unknown as { __galaxy: { stand(s: string): void } }).__galaxy.stand("divot:tee"));
      await play.sleep(600);
      if (STRATEGY === "pad" && p.pad) {
        expect(await g.walk(p.pad, { near: 0.45 })).toBe(true);
        await play.sleep(1300);
        await play.hold("Space", 120);
        await g.until((s) => s.grounded && dot(s.up, p.up) > 0.5, 5000);
        await play.sleep(300);
        top = await onTop();
      } else {
        expect(await g.walk(p.under, { near: 0.5 })).toBe(true);
        await doubleJump(page, play, g);
        await g.until((s) => s.grounded, 5000);
        await play.sleep(300);
        const s = await g.seen();
        if (dot(s.up, p.up) < -0.5 || dot(s.up, p.up) > 0.5) await g.walk(p.tee, { near: 0.9, pulse: 160, maxMs: 15_000 });
        top = await onTop();
      }
      const s = await g.seen();
      console.log(`board ${STRATEGY} ${n} try ${tries}: on top ${top} up.disc ${dot(s.up, p.up).toFixed(2)} to tee ${gap(s.pos, p.tee).toFixed(2)}`);
    }
    console.log(`board ${STRATEGY} ${n}: ${top ? `on top after ${tries} tries` : `not on top after ${tries} tries`}`);
  });
