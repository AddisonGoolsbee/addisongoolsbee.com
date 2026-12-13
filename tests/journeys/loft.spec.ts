import type { Page, TestInfo } from "@playwright/test";
import { test as site, expect } from "../support/fixtures";
import { Hand, add, cross, dot, flat, found, items, norm, sub, type P } from "./drive";

site.use({ access: "none" });

const WIDE = { w: 190, h: (190 * 960) / 1600 };
const LINE_END = 9.2;

async function start(page: Page, info: TestInfo) {
  await page.goto("/moon");
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-mode", "play", { timeout: 60_000 });
  const hand = await Hand.on(page, info);
  return { hand, map: await hand.map() };
}

async function rideUp(hand: Hand, foot: P) {
  expect(await hand.walkTo(foot, 2.2, { run: true, limit: 90_000 })).toBe(true);
  expect(await hand.sweepFor(/^line-foot$/, [0.1, -0.2, 0.4, 0.7])).toBe(true);
  await hand.snap("line-foot");
  await hand.tap();
  await expect(hand.page.getByTestId("moon-world")).toHaveAttribute("data-mode", "line", { timeout: 3_000 });
  await hand.page.waitForTimeout(1500);
  await hand.snap("riding-the-line");
  await expect(hand.page.getByTestId("moon-world")).toHaveAttribute("data-place", "loft", { timeout: 30_000 });
  await expect(hand.page.getByTestId("moon-world")).toHaveAttribute("data-mode", "play", { timeout: 15_000 });
  await expect(hand.page.getByTestId("moon-world")).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
  await hand.page.waitForTimeout(500);
  const p0 = await hand.vec("pos");
  await hand.jump(200);
  await hand.page.waitForTimeout(180);
  const up = norm(sub(await hand.vec("pos"), p0));
  await expect(hand.page.getByTestId("moon-world")).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
  hand.up = () => up;
  const f = norm(flat(await hand.vec("look"), up));
  const right = cross(f, up);
  const at = (x: number, s: number, h = 0) => add(add(add(p0, f, LINE_END - s), right, -x), up, h);
  const height = async () => dot(sub(await hand.vec("pos"), p0), up);
  await hand.snap("loft");
  console.log("LOFT up", up.map((n) => n.toFixed(2)).join(" "));
  return { at, height };
}

async function knockDoor(hand: Hand, at: (x: number, s: number, h?: number) => P) {
  expect(await hand.walkTo(at(0, 1.6), 0.5, { limit: 20_000 })).toBe(true);
  await hand.face(at(0, -1), 0.1);
  if ((await hand.state()).hover !== "stage-door") await hand.sweepFor(/^stage-door$/, [0.1, 0.3, -0.1]);
  expect((await hand.state()).hover).toBe("stage-door");
  await hand.snap("door");
  await hand.tap();
  await hand.page.waitForTimeout(90);
  await hand.snap("door-knocked");
}

site("ride the line, find the stage door locked, climb the crates onto the back of the sign and take the price tag", async ({ page }, info) => {
  site.setTimeout(600_000);
  const { hand, map } = await start(page, info);
  const { at, height } = await rideUp(hand, map.feet[0]);
  await knockDoor(hand, at);
  await page.waitForTimeout(1500);
  await hand.snap("door-still-shut");
  expect((await hand.state()).hover).toBe("stage-door");
  for (const [s, h] of [
    [2.72, 0.7],
    [1.92, 1.5],
    [1.12, 2.3],
    [-0.9, 2.6],
  ] as const) {
    const ok = await hand.walkTo(at(-0.85, s), 0.35, { hop: true, limit: 25_000 });
    console.log("CRATE", s, ok, (await height()).toFixed(2));
    await hand.snap(`climb-${s}`);
    expect(await height()).toBeGreaterThan(h);
  }
  await hand.walkTo(at(-0.85, -5), 0.6, { limit: 20_000 });
  await hand.snap("on-the-card-back");
  const r = Math.min(WIDE.w, WIDE.h) * 0.04;
  const tagX = -WIDE.w / 2 + r + 0.95;
  const tagS = -WIDE.h / 2 - (WIDE.h / 2 - r - 0.75);
  expect(await hand.walkTo(at(tagX + 1.2, tagS + 1.6), 0.8, { hop: true, run: true, limit: 240_000 })).toBe(true);
  expect((await hand.state()).place).toBe("loft");
  await hand.snap("near-the-tag");
  if (process.env.DIAG) console.log("TAG", JSON.stringify(await page.evaluate(() => (window as unknown as { __moon: { finds(): { tag: number[] } } }).__moon.finds().tag)), JSON.stringify(at(tagX, tagS)), JSON.stringify(await hand.vec("pos")));
  await hand.face(at(tagX, tagS), -0.6);
  if ((await hand.state()).hover !== "price-tag") await hand.sweepFor(/^price-tag$/, [-1.1, -0.8, -0.5, -0.2]);
  if ((await hand.state()).hover !== "price-tag") {
    await hand.snap("no-tag-this-corner");
    expect(await hand.walkTo(at(-tagX - 1.2, tagS + 1.6), 0.8, { hop: true, run: true, limit: 120_000 })).toBe(true);
    await hand.face(at(-tagX, tagS), -0.6);
    if ((await hand.state()).hover !== "price-tag") await hand.sweepFor(/^price-tag$/, [-1.1, -0.8, -0.5, -0.2]);
  }
  expect((await hand.state()).hover).toBe("price-tag");
  await hand.tap();
  await expect.poll(() => items(page)).toContain("moon-price-tag");
  await hand.snap("tag-taken");
});

site("ring all seven stones for the brass key, then ride up and open the stage door and take the star", async ({ page }, info) => {
  site.setTimeout(600_000);
  const { hand, map } = await start(page, info);
  expect(await hand.walkTo(map.henge, 7, { run: true, limit: 90_000 })).toBe(true);
  await hand.snap("henge");
  for (let round = 0; round < 4 && Number((await hand.state()).lit) < 7; round++)
    for (const [i, tower] of map.towers.entries()) {
      if (Number((await hand.state()).lit) >= 7) break;
      const before = (await hand.state()).lit;
      await hand.walkTo(round ? add(tower, sub(map.henge, tower), 0.3) : tower, 0.7, { run: true, hop: round > 0, limit: 15_000 });
      if (round > 0 && (await hand.state()).lit === before && (await hand.sweepFor(/^jug-/, [-0.7, -0.4, -0.1]))) {
        await hand.snap(`jug-${i}`);
        await hand.tap();
        await page.waitForTimeout(300);
        if ((await hand.state()).held === "jug") {
          await hand.turn(0, 0.6);
          await hand.tap();
        }
      }
      await page.waitForTimeout(600);
      console.log("TOWER", i, before, "->", (await hand.state()).lit);
      await hand.snap(`tower-${i}`);
    }
  expect((await hand.state()).lit).toBe("7");
  await expect.poll(() => items(page), { timeout: 6_000 }).toContain("moon-key");
  await hand.snap("brass-key");
  const { at } = await rideUp(hand, map.feet[0]);
  await knockDoor(hand, at);
  await expect.poll(() => found(page), { timeout: 6_000 }).toContain("moon-stage-door");
  await page.waitForTimeout(1500);
  await hand.snap("door-open");
  expect(await items(page)).not.toContain("moon-key");
  expect(await hand.walkTo(at(0, -1.0), 0.5, { limit: 20_000 })).toBe(true);
  await hand.snap("dressing-room");
  await hand.face(at(0, -2.5, 1.2), 0);
  for (let k = 0; k < 3 && !(await items(page)).includes("moon-top-billing"); k++) {
    if ((await hand.state()).hover !== "top-billing") await hand.sweepFor(/^top-billing$/, [0, 0.25, -0.25]);
    await hand.tap();
    await page.waitForTimeout(500);
  }
  await expect.poll(() => items(page)).toContain("moon-top-billing");
  await hand.snap("star-taken");
  expect(page.url()).toMatch(/\/moon$/);
});
