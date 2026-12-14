import type { Page, TestInfo } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { Hand, add, cross, dot, flat, found, items, norm, sub, type P } from "./drive";

const LINE_END = 9.2;
const PAD = [-7.24, 35.1, -3.22] as P;
const PHONE = !!process.env.PHONE;
const ONLY = process.env.STEPS?.split(",");
test.use(PHONE ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 800 } });
test.use({ access: "none" });

const world = (page: Page) => page.getByTestId("moon-world");
const stat = (page: Page, k: string) => world(page).getAttribute(`data-${k}`);
const call = <T,>(page: Page, src: string, arg?: unknown) => page.evaluate(([s, a]) => new Function("m", "a", `return (${s})(m, a)`)((window as unknown as { __moon: unknown }).__moon, a), [src, arg] as const) as Promise<T>;

async function toMoon(page: Page) {
  await expect(page.getByTestId("moon").first()).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(1500);
  for (let i = 0; i < 8 && !page.url().includes("/moon"); i++) {
    const b = await page.getByTestId("moon").first().boundingBox();
    if (!b) break;
    if (PHONE) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    else {
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
      await page.mouse.down();
      await page.waitForTimeout(80);
      await page.mouse.up();
    }
    await page.waitForTimeout(700);
  }
  await expect(page).toHaveURL(/\/moon$/, { timeout: 20_000 });
  await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 90_000 });
  await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 30_000 });
  await page.waitForTimeout(1000);
}

async function press(hand: Hand, code: string) {
  await hand.page.keyboard.down(code);
  await hand.page.waitForTimeout(90);
  await hand.page.keyboard.up(code);
}

test("cold play on the moon with real input", async ({ page }, info: TestInfo) => {
  test.setTimeout(1_500_000);
  const verdict: Record<string, string> = {};
  const step = async (name: string, fn: () => Promise<string>) => {
    if (ONLY && !ONLY.some((k) => name.startsWith(k))) return;
    try {
      verdict[name] = await fn();
    } catch (e) {
      verdict[name] = `failed: ${String(e).split("\n")[0].slice(0, 160)}`;
    }
    console.log("STEP", name, verdict[name]);
    await page.screenshot({ path: info.outputPath(`${name}.png`) });
  };
  await page.addInitScript(() => {
    if (sessionStorage.getItem("__coldSeeded")) return;
    sessionStorage.setItem("__coldSeeded", "1");
    localStorage.clear();
    localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon", "vault"] }));
  });
  await page.goto("/");
  await toMoon(page);
  let hand = await Hand.on(page, info);
  const map = await hand.map();
  console.log("LOCKS arrive", await page.evaluate(() => localStorage.getItem("locks")), "ring", await stat(page, "ring"));

  await step("01-plant", async () => {
    const before = await stat(page, "flag");
    if (hand.desk) await press(hand, "KeyE");
    else {
      await hand.turn(0, -0.5);
      await hand.tap();
    }
    await expect.poll(() => stat(page, "flag"), { timeout: 3_000 }).toBe("planted");
    return `played: ${before} -> planted, walked ${await stat(page, "walked")}`;
  });

  await step("02-glint-rock-throw", async () => {
    let on = -1;
    for (let k = 0; k < 20 && on < 0; k++) {
      on = (await call<{ on: number | null }>(page, "(m) => m.glint()")).on ?? -1;
      if (on < 0) await page.waitForTimeout(300);
    }
    expect(on).toBeGreaterThanOrEqual(0);
    const rock = (await call<P>(page, "(m, i) => m.loose('rock', i)", on))!;
    console.log("ROCK", on, "at", (await hand.errors(rock)).dist.toFixed(1), "m");
    expect(await hand.walkTo(rock, 1.7, { limit: 60_000 }), "walked to the glinting rock").toBe(true);
    for (let k = 0; k < 4 && (await hand.state()).held !== "rock"; k++) {
      const e = await hand.errors(rock);
      await hand.face(rock, -Math.atan2(1.4, e.dist));
      if (!/^rock/.test((await hand.state()).hover)) await hand.sweepFor(/^rock/, [-0.9, -0.6, -0.3]);
      await hand.tap();
      await page.waitForTimeout(400);
    }
    expect((await hand.state()).held, "picked up the rock").toBe("rock");
    await hand.snap("rock-held");
    const e = await hand.errors(add(await hand.vec("pos"), await hand.vec("look")));
    await hand.turn(0, 0.35 - e.pitch);
    await hand.tap();
    await page.waitForTimeout(9500);
    return `played: glint on rock ${on}, picked up, thrown about 20 deg up, went ${await stat(page, "thrown")} m, found ${(await found(page)).filter((f) => f.startsWith("moon-")).join(" ")}`;
  });

  await step("03-tag-moonlet", async () => {
    const t0 = Date.now();
    while (Date.now() - t0 < 80_000 && Number(await stat(page, "tags")) === 0) {
      const g = await hand.gold();
      if (g.share > 0.0015) {
        await hand.turn((0.5 - g.x) * 1.2, (0.5 - g.y) * 0.8);
        await page.waitForTimeout(150);
        await hand.tap();
        await page.waitForTimeout(500);
      } else {
        await hand.turn(0.5, 0.3 - (await hand.errors(add(await hand.vec("pos"), await hand.vec("look")))).pitch);
        await page.waitForTimeout(400);
      }
    }
    expect(Number(await stat(page, "tags"))).toBeGreaterThan(0);
    return `played: clicked the moonlet after ${((Date.now() - t0) / 1000).toFixed(0)} s, tags ${await stat(page, "tags")}`;
  });

  let at: ((x: number, s: number, h?: number) => P) | null = null;
  let height = async () => 0;
  await step("04-ride-to-loft", async () => {
    expect(await hand.walkTo(map.feet[0], 2.2, { run: true, limit: 120_000 })).toBe(true);
    expect(await hand.sweepFor(/^line-foot$/, [0.1, -0.2, 0.4, 0.7])).toBe(true);
    await hand.tap();
    await expect(world(page)).toHaveAttribute("data-place", "loft", { timeout: 40_000 });
    await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 15_000 });
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 10_000 });
    await page.waitForTimeout(500);
    const l = await call<{ arrive: P; end: P; up: P }>(page, "(m) => m.loft()");
    const o = await call<P>(page, "(m) => m.card([0, 0, 0])");
    const ex = norm(sub(await call<P>(page, "(m) => m.card([1, 0, 0])"), o));
    const up = norm(l.up);
    hand.up = () => up;
    const f = norm(flat(sub(l.arrive, l.end), up));
    at = (x, s, h = 0) => add(add(add(l.end, f, LINE_END - s), ex, x), up, h);
    height = async () => dot(sub(await hand.vec("pos"), l.end), up);
    console.log("LOFT frame", JSON.stringify({ end: l.end, arrive: l.arrive, up, pos: await hand.vec("pos"), h: await height(), d: (await hand.errors(at(0, LINE_END))).dist }));
    return "played: rode the fly line to the loft";
  });

  await step("05-railing-to-roof", async () => {
    const a = at!;
    expect(await hand.walkTo(a(-0.9, 1.1), 0.3, { limit: 20_000 })).toBe(true);
    const rail = await height();
    for (let k = 0; k < 6 && (await height()) < 2.5 && (await height()) > -1; k++) {
      await hand.face(a(-0.9, 0.2, 3.4), 0);
      await hand.jump(150);
      await page.waitForTimeout(330 + 40 * k);
      await hand.stick(0.7);
      await page.waitForTimeout(380);
      await hand.stick(0);
      await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 15_000 });
      await page.waitForTimeout(300);
      console.log("FACADE try", k, (await height()).toFixed(2));
      if ((await height()) < 2.5 && (await height()) > -1) await hand.walkTo(a(-0.9, 1.1), 0.3, { limit: 10_000 });
    }
    await hand.snap("facade-top");
    const top = await height();
    expect(top).toBeGreaterThan(2.5);
    expect(await hand.walkTo(a(-0.5, -1, 2.85), 0.5, { limit: 20_000 })).toBe(true);
    await hand.walkTo(a(-0.5, -4.2), 0.6, { limit: 20_000 });
    return `played: from the catwalk at ${rail.toFixed(2)} m, facade/roof at ${top.toFixed(2)} m, dropped to the card back (place ${await stat(page, "place")})`;
  });

  await step("06-price-tag", async () => {
    const a = at!;
    expect(await hand.walkTo(a(-1.95, -4.05), 0.5, { limit: 30_000 })).toBe(true);
    await hand.face(a(-1.95, -2.95), -0.6);
    if ((await hand.state()).hover !== "price-tag") await hand.sweepFor(/^price-tag$/, [-1.1, -0.8, -0.5, -0.2]);
    expect((await hand.state()).hover).toBe("price-tag");
    await hand.tap();
    await expect.poll(() => items(page), { timeout: 5_000 }).toContain("moon-price-tag");
    return "played: took the price tag";
  });

  await step("07-four-bulbs", async () => {
    const [w, h] = await call<number[]>(page, "(m) => m.cardSize()");
    const lit: string[] = [];
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const bulb = await call<P>(page, "(m, a) => m.card(a)", [sx * (w / 2 - 3.2), sy * (h / 2 - 3.2), -0.4]);
      const ok = await hand.walkTo(bulb, 1.1, { limit: 60_000 });
      await page.waitForTimeout(600);
      if (!(await found(page)).includes("moon-marquee") && (await stat(page, "lit")) !== "4") {
        await hand.face(bulb, -0.5);
        if (!/^corner-/.test((await hand.state()).hover)) await hand.sweepFor(/^corner-/, [-0.7, -0.4, -0.1]);
        if (/^corner-/.test((await hand.state()).hover)) await hand.tap();
        await page.waitForTimeout(600);
      }
      lit.push(`${sx},${sy}:${ok ? "reached" : "missed"}`);
      console.log("BULB", sx, sy, ok, await stat(page, "place"), await stat(page, "lit"), JSON.stringify(await found(page)));
      await hand.snap(`bulb-${sx}-${sy}`);
    }
    await expect.poll(() => found(page), { timeout: 5_000 }).toContain("moon-marquee");
    return `played: ${lit.join(" ")}, Marquee found`;
  });

  await step("08-fall-off-sign", async () => {
    const [w, h] = await call<number[]>(page, "(m) => m.cardSize()");
    const o = await call<P>(page, "(m) => m.card([0, 0, 0])");
    const ex = sub(await call<P>(page, "(m) => m.card([1, 0, 0])"), o);
    const ey = sub(await call<P>(page, "(m) => m.card([0, 1, 0])"), o);
    const rel = sub(await hand.vec("pos"), o);
    const [x, y] = [dot(rel, ex), dot(rel, ey)];
    const side = w / 2 - Math.abs(x) < h / 2 - Math.abs(y) ? [Math.sign(x) * (w / 2 + 3), y, -0.4] : [x, Math.sign(y) * (h / 2 + 3), -0.4];
    const off = await call<P>(page, "(m, a) => m.card(a)", side);
    console.log("EDGE from", x.toFixed(1), y.toFixed(1), "to", side.map((c) => c.toFixed(1)).join(" "));
    await hand.walkTo(off, 0.5, { limit: 60_000 });
    hand.up = (p: P) => norm(p);
    await expect.poll(() => stat(page, "place"), { timeout: 90_000 }).not.toBe("loft");
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 90_000 });
    return `played: walked off the side, landed on the moon at ${await stat(page, "pos")}, mode ${await stat(page, "mode")}`;
  });

  await step("09-ring-home", async () => {
    expect(await hand.walkTo(map.spawn, 0.6, { run: true, limit: 180_000 })).toBe(true);
    await hand.stick(0);
    await expect(page).not.toHaveURL(/\/moon$/, { timeout: 20_000 });
    return `played: stood still in the landing ring, went to ${new URL(page.url()).pathname}`;
  });

  await step("10-locked-pad-jump", async () => {
    if (page.url().endsWith("/moon")) {
      const home = page.getByText("← Home", { exact: true }).last();
      if (PHONE) await home.tap();
      else await home.click();
      await expect(page).not.toHaveURL(/\/moon$/, { timeout: 20_000 });
    }
    await toMoon(page);
    hand = await Hand.on(page, info);
    expect(await hand.walkTo(PAD, 0.7, { run: true, limit: 120_000 })).toBe(true);
    await expect(world(page)).toHaveAttribute("data-armed", "1", { timeout: 5_000 });
    const r0 = Number(await stat(page, "refusals"));
    console.log("LOCKS pad", await page.evaluate(() => localStorage.getItem("locks")));
    console.log("PAD ring", await stat(page, "ring"), "armed", await stat(page, "armed"), "sputters", await stat(page, "sputters"));
    await hand.jump(250);
    await page.waitForTimeout(3500);
    return `played: jumped on the pad, url ${new URL(page.url()).pathname}, mode ${await stat(page, "mode")}, refusals ${r0} -> ${await stat(page, "refusals")}, sputters ${await stat(page, "sputters")}`;
  });

  await step("11-hatch-wheel", async () => {
    const lock = (await page.evaluate(() => (window as unknown as { __lockAt: Record<string, () => P> }).__lockAt["moon-hatch"]())) as P;
    const wheel = await call<P>(page, "(m) => m.wheel()");
    expect(await hand.walkTo(wheel, 2.2, { run: true, limit: 150_000 })).toBe(true);
    const aimAt = async (p: P, below = 0) => {
      const e = await hand.errors(p);
      const eye = (await call<number[]>(page, "(m) => m.cam()")).slice(0, 3);
      const to = sub(p, eye);
      await hand.face(p, Math.atan2(dot(to, e.up) - below, Math.hypot(...flat(to, e.up))), 0.03);
    };
    if (hand.desk) {
      await press(hand, "KeyI");
      await expect(page.getByTestId("pocket-panel")).toBeVisible();
      await page.waitForTimeout(700);
      await hand.snap("pocket");
      const b = (await page.getByTestId("pocket-item-key:vault").boundingBox())!;
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
      await page.mouse.down();
      await page.waitForTimeout(60);
      await page.mouse.up();
      await expect(page.getByTestId("pocket-panel")).toHaveCount(0);
      if (!(await page.evaluate(() => !!document.pointerLockElement))) {
        await page.mouse.move(hand.width / 2, hand.height / 2, { steps: 6 });
        await page.mouse.down();
        await page.mouse.up();
        await page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 10_000 });
      }
      await aimAt(lock);
      for (let k = 0; k < 6 && !/^lock:moon-hatch/.test((await hand.state()).hover); k++) {
        await hand.turn(0.04 * (k % 2 ? -k : k), -0.03);
        await page.waitForTimeout(80);
      }
      console.log("WHEEL lock hover", (await hand.state()).hover, "held", (await hand.state()).held);
      await press(hand, "KeyE");
    } else {
      await page.getByTestId("pocket-pouch").tap();
      await expect(page.getByTestId("pocket-panel")).toBeVisible();
      await page.waitForTimeout(700);
      await hand.snap("pocket");
      await page.getByTestId("pocket-item-key:vault").tap();
      await expect(page.getByTestId("pocket-panel")).toHaveCount(0);
      await aimAt(lock);
      const [x, y] = await call<number[]>(page, "(m, p) => m.screen(p)", lock);
      await hand.tap(x, y);
    }
    await expect.poll(() => page.evaluate(() => localStorage.getItem("locks") ?? ""), { timeout: 8_000 }).toContain("moon-hatch");
    const t0 = Date.now();
    await aimAt(wheel);
    for (let i = 0; i < 8; i++) {
      await page.waitForTimeout(400);
      await hand.snap(`wheel-cue-${i}`);
    }
    const tries: string[] = [];
    for (let round = 0; round < 4 && (await stat(page, "hatch")) === "closed"; round++) {
      await aimAt(wheel);
      const hover = (await hand.state()).hover;
      const before = await stat(page, "wheel");
      const at = hand.desk ? undefined : ((await call<number[]>(page, "(m, p) => m.screen(p)", wheel)) as [number, number]);
      await hand.circle(hand.desk ? 70 : 45, 2, at);
      await page.waitForTimeout(600);
      tries.push(`grab at ${hover || "nothing"}: two circles ${before} -> ${await stat(page, "wheel")} ${await stat(page, "hatch")}`);
      await hand.snap(`wheel-try-${round}`);
    }
    await expect(world(page)).toHaveAttribute("data-hatch", /swinging|open/, { timeout: 5_000 });
    const took = ((Date.now() - t0) / 1000).toFixed(1);
    await page.waitForTimeout(2500);
    await aimAt(wheel, 2);
    await hand.snap("hatch-open");
    return `played: key on the padlock, wheel open ${took} s after the padlock dropped; ${tries.join("; ")}`;
  });

  console.log("VERDICT", JSON.stringify(verdict, null, 1));
});
