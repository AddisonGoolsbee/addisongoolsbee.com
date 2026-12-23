import { test as site, expect } from "../support/fixtures";
import { Hand, add, found, sub } from "./drive";
import { cold, world } from "./r4ears";

site.use({ access: "none" });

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
    const cols = new Uint16Array(320);
    for (let i = 0; i < px.length; i += 4) {
      const [r, gg, b] = [px[i], px[i + 1], px[i + 2]];
      if (r > 150 && gg > 100 && r - b > 80 && r >= gg && gg - b > 30) {
        n++;
        cols[(i / 4) % 320]++;
        sx += (i / 4) % 320;
        sy += Math.floor(i / 4 / 320);
      }
    }
    let best = 0;
    let run = 0;
    let gap = 0;
    let bestEnd = 0;
    for (let c = 0; c < 320; c++) {
      if (cols[c] > 2) {
        run += gap + 1;
        gap = 0;
        if (run > best) {
          best = run;
          bestEnd = c;
        }
      } else if (run && gap < 2) gap++;
      else {
        run = 0;
        gap = 0;
      }
    }
    const mid = best ? (bestEnd - best / 2) / 320 : 0.5;
    return { share: n / (320 * 140), x: best ? mid : n ? sx / n / 320 : 0.5, y: n ? sy / n / 140 : 0.5, width: best };
  }, jpg);
}

async function onStep(hand: Hand) {
  await expect(world(hand.page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
  return (await hand.lift()) >= 1.1 && (await hand.state()).riding !== "true";
}

site("r4 board v5: go when it looks about 4 m away, builder timing, steer by eye", async ({ page }, info) => {
  site.setTimeout(1_080_000);
  const { hand, map, ears } = await cold(page, info);
  const t0 = Date.now();
  const back = add(map.step, sub(map.step, map.dip), 0.9);
  const passes: { pass: number; climbs: number; go: number; x: number; rode: boolean; sec: number }[] = [];
  let claimed = false;
  const goAt = [100, 120, 90, 110, 130, 80, 105, 115];
  const runFor = [200, 200, 150, 250, 200, 200, 300, 100];
  const turnTo = [0.7, 0.9, 0.5, 0.7, 0.9, 0.6];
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
    await hand.turn(-turnTo[pass % turnTo.length], 0);
    await hand.snap(`pass-${pass}-on-boulder`);
    const t1 = Date.now();
    const hist: number[] = [];
    let g = await eye(hand);
    let lag = 0;
    while (Date.now() - t1 < 75_000) {
      const a = Date.now();
      g = await eye(hand);
      lag = Date.now() - a;
      hist.push(g.width);
      const rising = hist.length > 2 && g.width > hist[hist.length - 3];
      if (g.width >= goAt[pass % goAt.length] && rising) break;
      if (g.share > 0.003 && Math.abs(g.x - 0.5) > 0.06) await hand.steer((0.5 - g.x) * 1.0);
    }
    console.log("GO", pass, "width", g.width, g.share.toFixed(3), g.x.toFixed(2), g.y.toFixed(2), "eye ms", lag, "watch", ((Date.now() - t1) / 1000).toFixed(1), "widths", hist.slice(-6).join(","));
    await hand.snap(`pass-${pass}-go`);
    if (pass === 0) await ears.mark("run and jump onto the little moon");
    await hand.turn((0.5 - g.x) * 1.5, 0);
    await hand.stick(0.9);
    const ran = Date.now();
    let jumped = false;
    let rode = false;
    while (Date.now() - ran < 3000) {
      if (!jumped && Date.now() - ran > runFor[pass % runFor.length]) {
        await hand.jump(50);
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

