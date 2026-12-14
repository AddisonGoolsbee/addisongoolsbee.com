import { test as site, expect } from "../support/fixtures";
import { Hand, add, cross, flat, found, items, norm, scale, sub, type P } from "./drive";
import { LINE_END, cold, fired, world } from "./r4ears";

site.use({ access: "none" });

const keysHeld = (hand: Hand) => hand.page.evaluate(() => document.documentElement.dataset.keys ?? "");
const toast = (hand: Hand) => hand.page.getByText(/went \d+ m/).last().innerText({ timeout: 1500 }).catch(() => "");

async function seek(hand: Hand, re: RegExp, skip: Set<string>, pitches: number[]) {
  for (const p of pitches) {
    const now = (await hand.errors(add(await hand.vec("pos"), await hand.vec("look")))).pitch;
    await hand.turn(0, p - now);
    for (let i = 0; i < 24; i++) {
      const hv = (await hand.state()).hover;
      if (re.test(hv) && !skip.has(hv)) return hv;
      await hand.turn(0.26, 0);
      await hand.page.waitForTimeout(90);
    }
  }
  return "";
}

site("r4 chain v3: far rock, full mast, locked wheel and pad, henge to the brass key, stage door, star", async ({ page }, info) => {
  site.setTimeout(2_100_000);
  const t0 = Date.now();
  const at = () => Math.round((Date.now() - t0) / 1000);
  const { hand, map, ears } = await cold(page, info);
  page.on("framenavigated", (f) => { if (f === page.mainFrame()) console.log("NAV", at(), new URL(f.url()).pathname); });
  console.log("KEYS start", JSON.stringify(await keysHeld(hand)), "FOUND", JSON.stringify(await found(page)));

  await hand.turn(0, -1.0);
  await page.waitForTimeout(300);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(900);
  console.log("FLAG left at spawn", (await hand.state()).flag);
  await hand.walkTo(map.henge, 3, { run: true, limit: 240_000 });
  console.log("HENGE reached", at(), "lit", (await hand.state()).lit);
  const thrown = new Set<string>();
  const done = new Set<number>();
  for (let pass = 0; pass < 4 && !(await items(page)).includes("moon-key") && Date.now() - t0 < 1_700_000; pass++) {
    for (const [i, tower] of map.towers.entries()) {
      if ((await items(page)).includes("moon-key")) break;
      if (done.has(i)) continue;
      for (const pitch of [0.15, 0.35, 0.0]) {
        await hand.walkTo(tower, 2.2, { limit: 45_000 });
        let jug = await seek(hand, /jug/, new Set(), [-1.1, -0.8, -0.5, -0.2]);
        if (!jug) {
          await hand.walkTo(map.henge, 1.5, { limit: 30_000 });
          jug = await seek(hand, /jug/, new Set(), [-1.1, -0.8, -0.5, -0.2]);
          console.log("JUG none at", i, "so from the middle", jug);
          if (!jug) break;
        }
        await hand.tap();
        await page.waitForTimeout(700);
        if ((await hand.state()).held !== "jug") {
          thrown.add(jug);
          console.log("JUG no grab", i, jug);
          continue;
        }
        const lit0 = Number((await hand.state()).lit);
        await hand.walkTo(tower, 2.0, { limit: 10_000 });
        await hand.face(tower, pitch);
        await hand.tap();
        await page.waitForTimeout(2500);
        const lit1 = Number((await hand.state()).lit);
        console.log("JUG", pass, i, jug, "pitch", pitch, "lit", lit0, "->", lit1, at());
        if (lit1 > lit0) {
          done.add(i);
          break;
        }
      }
    }
  }
  await page.waitForTimeout(2500);
  const key = (await items(page)).includes("moon-key");
  console.log("BRASS KEY", key, "jugs", thrown.size, at());
  await hand.snap("after-henge");
  if (!key) return;

  expect(await hand.walkTo(map.feet[0], 2.2, { run: true, limit: 240_000 })).toBe(true);
  expect(await hand.sweepFor(/^line-foot$/, [0.1, -0.2, 0.4, 0.7])).toBe(true);
  await hand.tap();
  await expect(world(page)).toHaveAttribute("data-place", "loft", { timeout: 45_000 });
  await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
  await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
  await page.waitForTimeout(500);
  const p0 = await hand.vec("pos");
  await hand.jump(200);
  let rise = sub(await hand.vec("pos"), p0);
  for (let k = 0; k < 20 && Math.hypot(...rise) < 0.3; k++) {
    await page.waitForTimeout(50);
    rise = sub(await hand.vec("pos"), p0);
  }
  const up = norm(rise);
  await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
  hand.up = () => up;
  const f = norm(flat(await hand.vec("look"), up));
  const right = cross(f, up);
  const spot = (x: number, s: number, h = 0) => add(add(add(p0, f, LINE_END - s), right, -x), up, h);
  expect(await hand.walkTo(spot(0, 1.6), 0.5, { limit: 20_000 })).toBe(true);
  await hand.face(spot(0, -1), 0.1);
  if ((await hand.state()).hover !== "stage-door") await hand.sweepFor(/^stage-door$/, [0.1, 0.3, -0.1]);
  const f1 = (await fired(page)).length;
  await ears.mark("tap the door with the brass key");
  await hand.tap();
  await page.waitForTimeout(3000);
  await ears.mark("quiet after door");
  await page.waitForTimeout(800);
  console.log("DOOR with key cues", JSON.stringify((await fired(page)).slice(f1)), "items", JSON.stringify(await items(page)), "found", JSON.stringify(await found(page)));
  await hand.snap("door-with-key");
  for (let i = 0; i < 4; i++) {
    await hand.stick(0.6);
    await page.waitForTimeout(600);
    await hand.stick(0);
    await page.waitForTimeout(300);
  }
  await hand.snap("in-room");
  const star = await seek(hand, /star|billing/, new Set(), [0.1, 0.3, -0.1]);
  console.log("STAR hover", star);
  if (star) {
    await hand.tap();
    await page.waitForTimeout(2000);
    await hand.snap("star");
  }
  await hand.snap("before-back");
  await hand.stick(0.9);
  for (let i = 0; i < 10; i++) {
    await page.waitForTimeout(250);
    console.log("BACK walk", i, new URL(page.url()).pathname, await page.evaluate(() => document.querySelector("h1")?.textContent ?? "").catch(() => "ctx gone"));
  }
  await hand.stick(0);
  await page.waitForTimeout(1500);
  console.log("BACK room", (await hand.state()).place, new URL(page.url()).pathname, "keys", JSON.stringify(await keysHeld(hand)));
  await hand.snap("dressing-room-back");
  await ears.report(info, "chain-door");
  console.log("FINAL items", JSON.stringify(await items(page)), "found", JSON.stringify(await found(page)), at());
});
