import type { Page, TestInfo } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { Hand, add, cross, dot, flat, found, norm, sub, type P } from "./drive";

test.use({ access: "none" });

async function start(page: Page, info: TestInfo) {
  await page.goto("/moon");
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-mode", "play", { timeout: 60_000 });
  const hand = await Hand.on(page, info);
  return { hand, map: await hand.map() };
}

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

async function eta(page: Page, dip: P) {
  const m = await page.evaluate(() => (window as unknown as { __moon: { moonlet(): number[] } }).__moon.moonlet());
  const at = m.slice(0, 3) as P;
  const vel = m.slice(3, 6);
  const up = norm(dip);
  const to = flat(sub(dip, at), up);
  const v = flat(vel, up);
  const d = Math.hypot(...to);
  const closing = dot(to, v) / Math.max(d, 1e-6);
  return { at, d, coming: closing > 0.2 && d < 12 && dot(norm(at), up) > 0.9, t: d / Math.max(closing, 1e-6) };
}

async function landed(hand: Hand) {
  await expect(hand.page.getByTestId("moon-world")).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
}

async function onStep(hand: Hand) {
  await landed(hand);
  return (await hand.lift()) >= 1.1 && (await hand.state()).riding !== "true";
}

async function climbStep(hand: Hand, map: { step: P; dip: P }) {
  const back = add(map.step, sub(map.step, map.dip), 0.9);
  for (let k = 0; k < 10 && !(await onStep(hand)); k++) {
    await hand.walkTo(back, 0.8, { limit: 20_000 });
    await hand.walkTo(map.step, 0.5, { hop: true, limit: 8_000 });
  }
  return onStep(hand);
}

test("board the little moon with a plain run and jump off the boulder, five passes, and plant the flag on it", async ({ page }, info) => {
  test.setTimeout(900_000);
  const { hand, map } = await start(page, info);
  const t0 = Date.now();
  await hand.snap("start");
  const passes: string[] = [];
  let claimed = false;
  for (let pass = 0; pass < 5; pass++) {
    expect(await climbStep(hand, map)).toBe(true);
    await hand.face(map.dip, -0.1);
    await hand.snap(`pass-${pass}-on-step`);
    console.log("STEP", (await hand.lift()).toFixed(2), Math.hypot(...flat(sub(await hand.vec("pos"), map.step), norm(map.step))).toFixed(2));
    const t1 = Date.now();
    let e = await eta(page, map.dip);
    while (Date.now() - t1 < 90_000 && !(e.coming && e.t < 1.2)) {
      if (e.coming && e.t < 6) await hand.face(e.at, undefined, 0.15);
      await page.waitForTimeout(150);
      e = await eta(page, map.dip);
    }
    console.log("GO", e.t.toFixed(2), e.d.toFixed(2), Math.hypot(...sub(e.at, await hand.vec("pos"))).toFixed(2));
    const seen = () =>
      page.evaluate(() => {
        const el = document.querySelector("[data-testid=moon-world]") as HTMLElement;
        const m = (window as unknown as { __moon: { moonlet(): number[] } }).__moon.moonlet();
        return { m: m.slice(0, 3), pos: el.dataset.pos!.split(" ").map(Number), look: el.dataset.look!.split(" ").map(Number), riding: el.dataset.riding, grounded: el.dataset.grounded };
      });
    const yawTo = (o: { m: number[]; pos: number[]; look: number[] }) => {
      const up = norm(o.pos);
      const f = norm(flat(o.look, up));
      const t = norm(flat(sub(o.m, o.pos), up));
      return Math.atan2(dot(cross(f, t), up), dot(f, t));
    };
    await hand.stick(0.9);
    const ran = Date.now();
    let jumpedAt = 0;
    let o = await seen();
    while (Date.now() - ran < 3500 && o.riding !== "true") {
      await hand.steer(yawTo(o));
      if (!jumpedAt && Date.now() - ran > 200) {
        await hand.jump(50);
        jumpedAt = Date.now();
      }
      o = await seen();
      if (jumpedAt && Date.now() - jumpedAt > 700 && o.grounded === "true" && o.riding !== "true") break;
    }
    await hand.stick(0);
    const rode = o.riding === "true";
    for (let k = 0; rode && !claimed && k < 8 && (await hand.state()).flag !== "moonlet"; k++) {
      await page.keyboard.press("KeyE");
      await page.waitForTimeout(250);
    }
    passes.push(rode ? "rode" : "missed");
    console.log("PASS", pass, rode ? "RODE" : "MISSED", ((Date.now() - t0) / 1000).toFixed(1));
    await hand.snap(`pass-${pass}-${rode ? "riding" : "missed"}`);
    if (rode && !claimed) {
      await expect(page.getByTestId("moon-world")).toHaveAttribute("data-flag", "moonlet", { timeout: 3_000 });
      claimed = true;
      await page.waitForTimeout(800);
      await hand.snap("flag-on-moonlet");
    }
    if (rode) await page.waitForTimeout(2500);
  }
  console.log("PASSES", JSON.stringify(passes));
  expect(passes.filter((x) => x === "rode").length).toBeGreaterThanOrEqual(4);
  const f = await found(page);
  console.log("FOUND", JSON.stringify(f));
  expect(f).toContain("moon-orbit-tag");
  expect(f).toContain("moon-claimed");
});

test("with nothing under the crosshair, E plants the flag in the ground and E on the flag pulls it up", async ({ page }, info) => {
  const { hand } = await start(page, info);
  await hand.turn(0, -1.0);
  await page.waitForTimeout(300);
  await hand.snap("looking-down");
  expect((await hand.state()).hover).toBe("");
  await page.keyboard.press("KeyE");
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-flag", "planted", { timeout: 3_000 });
  await page.waitForTimeout(600);
  await hand.snap("flag-planted-with-e");
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-hover", "flag", { timeout: 3_000 });
  await page.keyboard.press("KeyE");
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-flag", "held", { timeout: 3_000 });
  await hand.snap("flag-back-in-hand");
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
    await page.waitForTimeout(250);
    const h = await hand.gold();
    const lead = h.share > 0.01 ? h.x + (h.x - g!.x) * 1.5 : g!.x;
    await hand.turn((0.5 - lead) * (hand.desk ? 1.7 : 0.9), (0.5 - (h.share > 0.01 ? h.y : g!.y)) * 1.2);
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
