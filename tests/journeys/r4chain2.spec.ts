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

site("r4 chain v2: far rock, full mast, locked wheel and pad, henge to the brass key, stage door, star", async ({ page }, info) => {
  site.setTimeout(2_100_000);
  const t0 = Date.now();
  const at = () => Math.round((Date.now() - t0) / 1000);
  const { hand, map, ears } = await cold(page, info);
  console.log("KEYS start", JSON.stringify(await keysHeld(hand)), "FOUND", JSON.stringify(await found(page)));

  let rockAt: P = map.rock;
  for (const [k, pitch] of [0.6, 0.75, 0.5, 0.7].entries()) {
    if ((await found(page)).includes("moon-over-the-horizon")) break;
    await hand.walkTo(rockAt, 2.2, { run: true, limit: 60_000 });
    await hand.face(rockAt, -0.5);
    const lit = await seek(hand, /^rock-/, new Set(), [-0.6, -0.35, -0.1, -0.8]);
    if (!lit) {
      console.log("ROCK none near", k);
      rockAt = k % 2 ? map.rock : map.rock2;
      continue;
    }
    await hand.tap();
    await expect(world(page)).toHaveAttribute("data-held", "rock", { timeout: 5_000 }).catch(() => null);
    const pos = await hand.vec("pos");
    const away = norm(flat(sub(pos, map.henge), norm(pos)));
    await hand.face(add(pos, away, 10), 0);
    await hand.stick(1);
    await page.waitForTimeout(1500);
    const now = (await hand.errors(add(await hand.vec("pos"), await hand.vec("look")))).pitch;
    await hand.turn(0, pitch - now);
    await hand.tap();
    await hand.stick(0);
    const from = await hand.vec("pos");
    await page.waitForTimeout(7000);
    console.log("THROW", k, "pitch", pitch, "running", JSON.stringify(await toast(hand)), "found", JSON.stringify(await found(page)), at());
    rockAt = add(from, norm(flat(await hand.vec("look"), norm(from))), 14);
  }

  let seen = false;
  for (let k = 0; k < 6 && !seen; k++) {
    const up = norm(map.hatch);
    const side = norm(cross(up, [0, 0, 1]));
    const round = add(map.hatch, add(scale(side, Math.cos(k)), scale(cross(up, side), Math.sin(k))), 2.8);
    await hand.walkTo(round, 0.8, { run: true, limit: 90_000 });
    await hand.face(map.hatch, -0.1);
    seen = await hand.sweepFor(/^mast$/, [0.1, 0.4, -0.2]);
  }
  console.log("MAST seen", seen, at());
  if (seen) {
    await hand.tap();
    await page.waitForTimeout(1500);
    await hand.snap("full-mast");
    console.log("MAST flag", (await hand.state()).flag, JSON.stringify(await found(page)));
  }

  await hand.walkTo(map.hatch, 1.9, { limit: 30_000 });
  await hand.face(map.hatch, -0.7);
  const wheel = await seek(hand, /^wheel$/, new Set(), [-0.9, -0.6, -1.1]);
  console.log("WHEEL hover", wheel);
  if (wheel) {
    const f0 = (await fired(page)).length;
    await ears.mark("grip and turn the locked wheel");
    for (let d = 0; d < 3; d++) {
      await page.mouse.down();
      for (let i = 0; i < 10; i++) {
        await hand.turn(-0.05, 0);
        await page.waitForTimeout(40);
      }
      await page.mouse.up();
      await page.waitForTimeout(300);
    }
    await ears.mark("quiet after wheel");
    await page.waitForTimeout(1500);
    console.log("WHEEL cues", JSON.stringify((await fired(page)).slice(f0)), "hatch", await world(page).getAttribute("data-hatch"));
    await hand.snap("wheel-locked");
  }

  const pad = [-7.24, 35.1, -3.22] as P;
  const onPad = await hand.walkTo(pad, 0.7, { run: true, limit: 90_000 });
  await hand.snap("on-pad");
  for (let j = 0; j < 2; j++) {
    await hand.jump(250);
    await page.waitForTimeout(3500);
  }
  console.log("PAD reached", onPad, "url", new URL(page.url()).pathname, "place", (await hand.state()).place, at());
  await hand.snap("pad-after-jumps");
  await ears.report(info, "chain-locks");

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
        const jug = await seek(hand, /jug/, thrown, [-1.1, -0.8, -0.5, -0.2]);
        if (!jug) {
          console.log("JUG none at", i);
          break;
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
  await hand.stick(0.9);
  await page.waitForTimeout(2500);
  await hand.stick(0);
  console.log("BACK room", (await hand.state()).place, new URL(page.url()).pathname, "keys", JSON.stringify(await keysHeld(hand)));
  await hand.snap("dressing-room-back");
  await ears.report(info, "chain-door");
  console.log("FINAL items", JSON.stringify(await items(page)), "found", JSON.stringify(await found(page)), at());
});
