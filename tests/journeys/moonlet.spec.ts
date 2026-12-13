import type { Page, TestInfo } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { Hand, add, found, sub, type P } from "./drive";

test.use({ access: "none" });

async function start(page: Page, info: TestInfo) {
  await page.goto("/moon");
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-mode", "play", { timeout: 60_000 });
  const hand = await Hand.on(page, info);
  return { hand, map: await hand.map() };
}

const height = (pos: P, ground: P) => Math.hypot(...pos) - Math.hypot(...ground);

async function waitForGold(hand: Hand, share: number, limit: number, each?: () => Promise<boolean>) {
  const t0 = Date.now();
  let seen = 0;
  while (Date.now() - t0 < limit) {
    const g = await hand.gold();
    if (g.share > seen + 0.01) {
      seen = g.share;
      console.log("GOLD", g.share.toFixed(3), g.x.toFixed(2), g.y.toFixed(2), ((Date.now() - t0) / 1000).toFixed(1));
    }
    if (g.share > share) return g;
    if (each && (await each())) return g;
    await hand.page.waitForTimeout(250);
  }
  return null;
}

test("board the little moon from the boulder beside its low pass and plant the flag on it", async ({ page }, info) => {
  const { hand, map } = await start(page, info);
  const t0 = Date.now();
  await hand.snap("start");
  for (let tries = 0; tries < 4; tries++) {
    const back = add(map.step, sub(map.step, map.dip), 0.9);
    expect(await hand.walkTo(back, 0.8, { limit: 45_000 })).toBe(true);
    for (let k = 0; k < 8 && (await hand.lift()) < 1.1; k++) {
      await hand.face(map.step, 0);
      await hand.stick(1);
      await page.waitForTimeout(250);
      await hand.jump(250);
      await page.waitForTimeout(500);
      await hand.stick(0);
      await page.waitForTimeout(400);
      if ((await hand.lift()) < 1.1) await hand.walkTo(back, 0.8, { limit: 15_000 });
    }
    console.log("ON STEP", (await hand.lift()).toFixed(2), ((Date.now() - t0) / 1000).toFixed(1));
    await hand.face(map.dip, -0.1);
    await hand.snap("on-step");
    let g = await waitForGold(hand, 0.18, 70_000);
    for (let k = 0; g && k < 12 && Math.abs(g.x - 0.5) > 0.12; k++) {
      await hand.turn((0.5 - g.x) * (hand.desk ? 1.7 : 0.9), 0);
      g = await hand.gold();
    }
    await hand.snap("moonlet-near");
    if (g) {
      await hand.stick(0.6);
      await hand.jump(300);
      const jumped = Date.now();
      while (Date.now() - jumped < 4500 && (await hand.state()).riding !== "true") {
        if (Date.now() - jumped > 600 && (await hand.state()).grounded === "true") break;
        await page.waitForTimeout(80);
      }
      await hand.stick(0);
      await page.waitForTimeout(300);
    }
    if ((await hand.state()).riding === "true") break;
    console.log("MISSED", (await hand.lift()).toFixed(2), JSON.stringify(await hand.state()).slice(100, 260));
  }
  await hand.snap("riding");
  expect((await hand.state()).riding).toBe("true");
  console.log("BOARDED after", ((Date.now() - t0) / 1000).toFixed(1), "s");
  await hand.tap();
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-flag", "moonlet", { timeout: 3_000 });
  await page.waitForTimeout(1200);
  await hand.snap("flag-on-moonlet");
  await hand.stick(0);
  await page.waitForTimeout(3000);
  await hand.snap("flag-rides-along");
  const f = await found(page);
  console.log("FOUND", JSON.stringify(f));
  expect(f).toContain("moon-orbit-tag");
  expect(f).toContain("moon-claimed");
});

test("stand in the dip and let the little moon bump you", async ({ page }, info) => {
  const { hand, map } = await start(page, info);
  expect(await hand.walkTo(map.dip, 0.8, { limit: 45_000 })).toBe(true);
  await hand.face(map.step, 0.2);
  await hand.snap("in-dip");
  const g = await waitForGold(hand, 1, 75_000, async () => (await found(page)).includes("moon-orbit-tag"));
  void g;
  await hand.snap("bumped");
  const f = await found(page);
  console.log("FOUND", JSON.stringify(f));
  expect(f).toContain("moon-orbit-tag");
});

test("carry a rock to the dip and hit the little moon with it", async ({ page }, info) => {
  const { hand, map } = await start(page, info);
  expect(await hand.walkTo(map.rock, 1.4)).toBe(true);
  await hand.face(map.rock, -0.7);
  if (!/rock/.test((await hand.state()).hover)) await hand.sweepFor(/rock/, [-0.9, -0.7, -0.5]);
  expect((await hand.state()).hover).toMatch(/rock/);
  await hand.tap();
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-held", "rock");
  await hand.snap("rock-in-hand");
  const stand = sub(map.dip, scale3(sub(map.step, map.dip), 2.5 / 3));
  expect(await hand.walkTo(stand, 0.8, { limit: 45_000 })).toBe(true);
  await hand.face(map.dip, 0);
  await hand.snap("waiting-with-rock");
  for (let throws = 0; throws < 1; throws++) {
    const g = await waitForGold(hand, 0.05, 75_000);
    expect(g).not.toBeNull();
    await hand.turn((0.5 - g!.x) * (hand.desk ? 1.7 : 0.9), (0.5 - g!.y) * 1.2);
    await hand.snap("aim");
    await hand.tap();
    await page.waitForTimeout(1500);
  }
  await hand.snap("thrown");
  const f = await found(page);
  console.log("FOUND", JSON.stringify(f));
  expect(f).toContain("moon-orbit-tag");
});

const scale3 = (a: P, k: number) => a.map((c) => c * k) as P;
