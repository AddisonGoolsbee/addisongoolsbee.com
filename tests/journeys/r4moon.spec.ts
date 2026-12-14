import { test as site, expect } from "../support/fixtures";
import { Hand, add, cross, dot, flat, found, items, norm, sub } from "./drive";
import { LINE_END, cold, fired, walkFor, world } from "./r4ears";

site.use({ access: "none" });

site("r4 flag E, dust steps, metal steps, dust mound from 2 m", async ({ page }, info) => {
  site.setTimeout(600_000);
  const { hand, map, ears } = await cold(page, info);
  const s0 = await hand.state();
  console.log("FLAG arrival", s0.flag);
  await hand.snap("arrived");
  await hand.turn(0, 0.9);
  await page.waitForTimeout(400);
  console.log("HOVER at sky", JSON.stringify((await hand.state()).hover));
  await ears.mark("E with sky under the crosshair");
  await page.keyboard.down("KeyE");
  await page.waitForTimeout(90);
  await page.keyboard.up("KeyE");
  await page.waitForTimeout(1500);
  const s1 = await hand.state();
  console.log("FLAG after E", s1.flag);
  await hand.turn(0, -1.3);
  await page.waitForTimeout(400);
  await hand.snap("after-E-sky");
  console.log("HOVER at ground", JSON.stringify((await hand.state()).hover), "flag", (await hand.state()).flag);
  await ears.mark("E with ground under the crosshair");
  await page.keyboard.down("KeyE");
  await page.waitForTimeout(90);
  await page.keyboard.up("KeyE");
  await page.waitForTimeout(1500);
  console.log("FLAG after E at ground", (await hand.state()).flag);
  await hand.snap("after-E-ground");
  await hand.turn(0, 0.4);
  await ears.mark("standing still");
  await page.waitForTimeout(2000);
  await ears.mark("walk on dust");
  await walkFor(hand, 4000);
  await ears.mark("quiet after dust");
  await page.waitForTimeout(1500);
  expect(await hand.walkTo(map.hatch, 1.2, { limit: 120_000 })).toBe(true);
  await hand.snap("on-hatch");
  console.log("HATCH state", JSON.stringify(await hand.state()));
  await ears.mark("walk on the hatch lid");
  await hand.stick(0.5);
  await page.waitForTimeout(900);
  await hand.stick(0);
  await hand.turn(Math.PI, 0);
  await hand.stick(0.5);
  await page.waitForTimeout(1300);
  await hand.stick(0);
  await ears.mark("quiet after metal");
  await page.waitForTimeout(1500);
  const r = await ears.report(info, "flag-steps");
  console.log("ROWS1", JSON.stringify(r));
  const toDust = await hand.walkTo(map.dust, 2.1, { run: true, limit: 240_000 });
  console.log("DUST reached", toDust, (await hand.errors(map.dust)).dist.toFixed(2));
  await hand.face(map.dust, -0.6);
  await hand.snap("dust-2m");
  let taps = 0;
  const before = (await items(page)).length;
  for (const dy of [0, -0.1, 0.1, -0.2]) {
    await hand.face(map.dust, -0.6 + dy);
    console.log("DUST hover", JSON.stringify((await hand.state()).hover), "dist", (await hand.errors(map.dust)).dist.toFixed(2));
    await hand.tap();
    taps++;
    await page.waitForTimeout(1200);
    if ((await items(page)).length > before) break;
  }
  console.log("DUST taps", taps, JSON.stringify(await items(page)), "dist", (await hand.errors(map.dust)).dist.toFixed(2));
  await hand.snap("dust-tapped");
});

site("r4 loft: wood steps, locked door clunk, crates to the price tag", async ({ page }, info) => {
  site.setTimeout(720_000);
  const { hand, map, ears } = await cold(page, info);
  expect(await hand.walkTo(map.feet[0], 2.2, { run: true, limit: 120_000 })).toBe(true);
  expect(await hand.sweepFor(/^line-foot$/, [0.1, -0.2, 0.4, 0.7])).toBe(true);
  await hand.tap();
  await expect(world(page)).toHaveAttribute("data-mode", "line", { timeout: 5_000 });
  await expect(world(page)).toHaveAttribute("data-place", "loft", { timeout: 40_000 });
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
  const at = (x: number, s: number, h = 0) => add(add(add(p0, f, LINE_END - s), right, -x), up, h);
  const height = async () => dot(sub(await hand.vec("pos"), p0), up);
  await hand.snap("loft");
  await ears.mark("walk on the loft");
  expect(await hand.walkTo(at(0, 1.6), 0.5, { limit: 20_000 })).toBe(true);
  await ears.mark("quiet at the door");
  await page.waitForTimeout(1200);
  await hand.face(at(0, -1), 0.1);
  if ((await hand.state()).hover !== "stage-door") await hand.sweepFor(/^stage-door$/, [0.1, 0.3, -0.1]);
  console.log("DOOR hover", (await hand.state()).hover);
  await hand.snap("door");
  const f0 = (await fired(page)).length;
  await ears.mark("tap the locked door");
  await hand.tap();
  await page.waitForTimeout(1500);
  await ears.mark("quiet after door");
  await page.waitForTimeout(1000);
  console.log("DOOR cues", JSON.stringify((await fired(page)).slice(f0)));
  await hand.snap("door-after-tap");
  await ears.report(info, "loft");
  expect(await hand.walkTo(at(0, 3.7), 0.4, { limit: 20_000 })).toBe(true);
  expect(await hand.walkTo(at(-0.85, 3.7), 0.3, { limit: 20_000 })).toBe(true);
  let jumps = 0;
  for (const [s, h] of [
    [2.72, 0.6],
    [1.92, 1.4],
    [1.12, 2.1],
  ] as const) {
    for (let k = 0; k < 6 && (await height()) <= h; k++) {
      await hand.face(at(-0.85, s), 0);
      await hand.stick(0.9);
      await page.waitForTimeout(80);
      await hand.jump(150);
      jumps++;
      await page.waitForTimeout(150 + 100 * k);
      await hand.stick(0);
      await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
      await page.waitForTimeout(300);
    }
    console.log("CRATE", s, (await height()).toFixed(2), "jumps", jumps);
    await hand.snap(`climb-${s}`);
  }
  for (let k = 0; k < 4 && (await height()) > 1; k++) {
    await hand.face(at(-0.85, -4), 0);
    await hand.stick(0.9);
    await page.waitForTimeout(80);
    await hand.jump(150);
    jumps++;
    await page.waitForTimeout(500);
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
    await hand.stick(0);
    await page.waitForTimeout(300);
    console.log("ROOF", k, (await height()).toFixed(2));
  }
  await hand.walkTo(at(-0.85, -4.2), 0.6, { limit: 20_000 });
  await hand.snap("on-the-card-back");
  const ok = await hand.walkTo(at(-1.95, -4.05), 0.5, { limit: 30_000 });
  console.log("NEAR TAG", ok, (await hand.state()).place);
  await hand.snap("near-the-tag");
  await hand.face(at(-1.95, -2.95), -0.6);
  if ((await hand.state()).hover !== "price-tag") await hand.sweepFor(/^price-tag$/, [-1.1, -0.8, -0.5, -0.2]);
  console.log("TAG hover", (await hand.state()).hover);
  await hand.tap();
  await page.waitForTimeout(1500);
  console.log("TAG items", JSON.stringify(await items(page)), "jumps", jumps);
  await hand.snap("tag-taken");
});

async function eye(hand: Hand) {
  const jpg = (await hand.page.screenshot({ type: "jpeg", quality: 40, scale: "css", clip: { x: 0, y: 160, width: 1280, height: 560 } })).toString("base64");
  return hand.page.evaluate(async (data) => {
    const img = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${data}`)).blob(), { resizeWidth: 320, resizeHeight: 140 });
    const c = new OffscreenCanvas(320, 140);
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0);
    const px = g.getImageData(0, 0, 320, 140).data;
    let n = 0;
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < px.length; i += 4) {
      const [r, gg, b] = [px[i], px[i + 1], px[i + 2]];
      if (r > 150 && gg > 100 && r - b > 80 && r >= gg && gg - b > 30) {
        n++;
        sx += (i / 4) % 320;
        sy += Math.floor(i / 4 / 320);
      }
    }
    return { share: n / (320 * 140), x: n ? sx / n / 320 : 0.5, y: n ? sy / n / 140 : 0.5 };
  }, jpg);
}

async function onStep(hand: Hand) {
  await expect(world(hand.page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
  return (await hand.lift()) >= 1.1 && (await hand.state()).riding !== "true";
}

site("r4 board the little moon from the boulder by eye and plant the flag on it", async ({ page }, info) => {
  site.setTimeout(1_080_000);
  const { hand, map, ears } = await cold(page, info);
  const t0 = Date.now();
  const back = add(map.step, sub(map.step, map.dip), 0.9);
  const passes: { pass: number; climbs: number; go: number; x: number; rode: boolean; sec: number }[] = [];
  let claimed = false;
  const goAt = [0.02, 0.03, 0.012, 0.04, 0.016, 0.025];
  const runFor = [150, 250, 100, 300, 200, 150];
  for (let pass = 0; pass < 8 && Date.now() - t0 < 900_000 && !(claimed && passes.filter((p) => p.rode).length >= 2); pass++) {
    let climbs = 0;
    for (; climbs < 10 && !(await onStep(hand)); climbs++) {
      await hand.walkTo(back, 0.8, { limit: 20_000 });
      await hand.walkTo(map.step, 0.5, { hop: true, limit: 8_000 });
    }
    if (!(await onStep(hand))) {
      console.log("PASS", pass, "no climb after", climbs);
      await hand.snap(`pass-${pass}-no-climb`);
      continue;
    }
    if (pass === 0) {
      await ears.mark("stand on the boulder");
      await page.waitForTimeout(1500);
    }
    await hand.face(map.dip, -0.12);
    await hand.snap(`pass-${pass}-on-boulder`);
    const t1 = Date.now();
    const hist: number[] = [];
    let g = await eye(hand);
    let lag = 0;
    while (Date.now() - t1 < 75_000) {
      const a = Date.now();
      g = await eye(hand);
      lag = Date.now() - a;
      hist.push(g.share);
      const rising = hist.length > 2 && g.share > hist[hist.length - 3] * 1.05;
      if (g.share > goAt[pass % goAt.length] && rising) break;
    }
    console.log("GO", pass, g.share.toFixed(3), g.x.toFixed(2), g.y.toFixed(2), "eye ms", lag, "watch", ((Date.now() - t1) / 1000).toFixed(1), "shares", hist.slice(-6).map((s) => s.toFixed(3)).join(","));
    await hand.snap(`pass-${pass}-go`);
    if (pass === 0) await ears.mark("run and jump onto the little moon");
    await hand.turn((0.5 - g.x) * 1.5, 0);
    await hand.stick(1);
    const ran = Date.now();
    let jumped = false;
    let rode = false;
    while (Date.now() - ran < 3000) {
      if (!jumped && Date.now() - ran > runFor[pass % runFor.length]) {
        await hand.jump(160);
        jumped = true;
      }
      const e = await eye(hand);
      if (e.share > 0.004) await hand.steer((0.5 - e.x) * 1.2);
      const s = await hand.state();
      if (s.riding === "true") {
        rode = true;
        break;
      }
      if (jumped && Date.now() - ran > 900 && s.grounded === "true") break;
    }
    await hand.stick(0);
    if (rode && !claimed) {
      if (pass === 0) await ears.mark("riding");
      await hand.turn(0, -0.8);
      await page.waitForTimeout(200);
      for (let k = 0; k < 6 && (await hand.state()).flag !== "moonlet"; k++) {
        await page.keyboard.down("KeyE");
        await page.waitForTimeout(80);
        await page.keyboard.up("KeyE");
        await page.waitForTimeout(300);
      }
      claimed = (await hand.state()).flag === "moonlet";
      await page.waitForTimeout(800);
      await hand.snap("flag-on-moonlet");
    }
    passes.push({ pass, climbs, go: +g.share.toFixed(3), x: +g.x.toFixed(2), rode, sec: Math.round((Date.now() - t0) / 1000) });
    console.log("PASS", JSON.stringify(passes[passes.length - 1]), "flag", (await hand.state()).flag);
    await hand.snap(`pass-${pass}-${rode ? "riding" : "missed"}`);
    if (rode) await page.waitForTimeout(3000);
    if (pass === 0) await ears.report(info, "moonlet");
  }
  console.log("PASSES", JSON.stringify(passes));
  console.log("FOUND", JSON.stringify(await found(page)), "claimed", claimed);
});

site("r4 rock thrown far versus dropped at the feet", async ({ page }, info) => {
  site.setTimeout(420_000);
  const { hand, map, ears } = await cold(page, info);
  expect(await hand.walkTo(map.rock, 2.4, { limit: 60_000 })).toBe(true);
  const lit = await hand.sweepFor(/^rock-/, [-0.4, -0.2, 0, 0.2]);
  console.log("ROCK lit", lit, (await hand.state()).hover);
  await hand.tap();
  await expect(world(page)).toHaveAttribute("data-held", "rock", { timeout: 5_000 });
  await ears.mark("quiet holding the rock");
  await page.waitForTimeout(1500);
  await hand.turn(0, -1.2);
  await page.waitForTimeout(500);
  await ears.mark("near: rock dropped at the feet");
  await hand.tap();
  await page.waitForTimeout(3500);
  await ears.mark("quiet");
  await page.waitForTimeout(1500);
  await hand.turn(0, 1.0);
  let again = await hand.sweepFor(/^rock-/, [-1.0, -0.8, -0.6, -0.4]);
  if (!again) {
    await hand.stick(-0.6);
    await page.waitForTimeout(400);
    await hand.stick(0);
    again = await hand.sweepFor(/^rock-/, [-1.1, -0.9, -0.7, -0.5]);
  }
  console.log("ROCK again", again);
  await hand.tap();
  await expect(world(page)).toHaveAttribute("data-held", "rock", { timeout: 5_000 });
  const now = (await hand.errors(add(await hand.vec("pos"), await hand.vec("look")))).pitch;
  await hand.turn(0, 0.6 - now);
  await page.waitForTimeout(500);
  await ears.mark("far: throw up and away");
  await hand.tap();
  await page.waitForTimeout(600);
  await ears.mark("far: in flight and landing");
  await page.waitForTimeout(8000);
  console.log("ROCK finds", JSON.stringify(await found(page)));
  await ears.report(info, "rock");
});
