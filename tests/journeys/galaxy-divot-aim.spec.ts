import type { Page } from "@playwright/test";
import { test, expect, type Player } from "./play";
import { galaxy, type V } from "./galaxy-b";

type Where = { distance: number; ahead: number; right: number; above: number };
const hook = <T,>(page: Page, fn: string, ...args: unknown[]) => page.evaluate(([f, a]) => ((window as unknown as { __galaxy: Record<string, (...x: unknown[]) => unknown> }).__galaxy[f as string] as (...x: unknown[]) => unknown)(...(a as unknown[])), [fn, args] as const) as Promise<T>;
const data = (page: Page) => page.getByTestId("galaxy-world").evaluate((el) => ({ ...(el as HTMLElement).dataset }) as Record<string, string>);
const vec = (s: string) => s.split(" ").map(Number) as V;
const OUT = process.env.DIVOT_AIM_OUT;
const shot = (page: Page, name: string) => page.screenshot({ path: OUT ? `${OUT}/${name}.png` : test.info().outputPath(`${name}.png`) });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon", "galaxy"] })));
});

async function onScreen(page: Page, p: V) {
  const w = await hook<Where>(page, "where", p);
  if (w.ahead < -1) return null;
  const [x, y] = await hook<number[]>(page, "screen", p);
  const [W, H] = await page.evaluate(() => [innerWidth, innerHeight]);
  return x >= 0 && x <= W && y >= 0 && y <= H ? [x, y] : null;
}

function aimer(page: Page, play: Player, cups: V[]) {
  const look = async () => {
    await play.sleep(100);
    let d = await data(page);
    for (let same = 0, k = 0; same < 5 && k < 30; k++) {
      await play.sleep(60);
      const next = await data(page);
      same = next.divotLine !== "part" && next.divotLineEnd === d.divotLineEnd && next.divotLine === d.divotLine ? same + 1 : 0;
      d = next;
    }
    if (!d.divotLineEnd) return { score: Infinity, gold: false };
    const end = await onScreen(page, vec(d.divotLineEnd));
    if (!end) return { score: Infinity, gold: false };
    let score = Infinity;
    const onDisc = d.divotCups.startsWith("11");
    for (let i = 0; i < cups.length; i++) {
      if (d.divotCups[i] === "1" || (i === 2) !== onDisc) continue;
      const c = await onScreen(page, cups[i]);
      if (c) score = Math.min(score, Math.hypot(end[0] - c[0], end[1] - c[1]));
    }
    const gold = d.divotLine.startsWith("cup");
    return { score: gold ? 0 : score, gold };
  };
  return async function aim() {
    let at = 0;
    let best = { yaw: 0, ...(await look()) };
    for (let k = 1; k < 24; k++) {
      await play.look(15, 0, 90);
      at += 15;
      const r = await look();
      if (r.score < best.score) best = { yaw: at, ...r };
    }
    await play.look(best.yaw - at - 360, 0, 200);
    at = best.yaw;
    for (const step of [8, 4, 2, 1, 0.5]) {
      for (const dir of [1, -1]) {
        await play.look(dir * step, 0, 60);
        const r = await look();
        if (r.score < best.score) {
          best = { yaw: at + dir * step, ...r };
          at += dir * step;
          break;
        }
        await play.look(-dir * step, 0, 60);
      }
    }
    if (!best.gold) return best;
    const edge = async (dir: number) => {
      let n = 0;
      while (n < 16) {
        await play.look(dir * 0.5, 0, 40);
        n++;
        if (!(await look()).gold) break;
      }
      await play.look(-dir * 0.5 * n, 0, 60);
      return n - 1;
    };
    const left = await edge(-1);
    const right = await edge(1);
    await play.look(((right - left) / 2) * 0.5, 0, 60);
    return { ...best, ...(await look()), gold: true, spread: (left + right) * 0.5 };
  };
}

async function doubleJump(page: Page, play: Player, waitGold: boolean, hold = false) {
  const putts = Number((await data(page)).divotPutts);
  await page.keyboard.down("Space");
  await expect.poll(async () => (await data(page)).grounded, { timeout: 3000, intervals: [16] }).toBe("false");
  await play.sleep(220);
  await page.keyboard.up("Space");
  const t0 = Date.now();
  while (waitGold && Date.now() - t0 < 450) {
    const d = await data(page);
    if (d.divotLine.startsWith("cup") || d.grounded === "true") break;
    await play.sleep(16);
  }
  if (hold && !(await data(page)).divotLine.startsWith("cup")) {
    await g0(page);
    return "held";
  }
  await play.sleep(40);
  const pre = await data(page);
  await page.keyboard.down("Space");
  const t1 = Date.now();
  while (Date.now() - t1 < 1500 && Number((await data(page)).divotPutts) === putts) await play.sleep(16);
  await page.keyboard.up("Space");
  const post = await data(page);
  if (Number(post.divotPutts) === putts) console.log("no putt", JSON.stringify({ pre: [pre.grounded, pre.move, pre.divotLine, pre.pos, pre.divotAt], post: [post.grounded, post.move, post.jumps, post.pos] }));
  return Number(post.divotPutts) > putts ? pre.divotLine || "hidden" : "";
}

const g0 = (page: Page) => expect.poll(async () => (await data(page)).grounded, { timeout: 4000, intervals: [16] }).toBe("true");

async function goldEdge(page: Page, play: Player) {
  const gold = async () => (await data(page)).divotLine.startsWith("cup");
  let was = await gold();
  const t0 = Date.now();
  while (Date.now() - t0 < 3600) {
    await play.sleep(16);
    const now = await gold();
    if (now && !was) return true;
    was = now;
  }
  return was;
}

async function openAt(page: Page, play: Player, spot: string) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.removeItem("galaxy:v1");
    sessionStorage.removeItem("galaxy:here");
  });
  await page.goto("/galaxy");
  await expect(page.getByTestId("galaxy-world")).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
  await page.waitForFunction(() => !!(window as unknown as { __galaxy?: unknown }).__galaxy);
  const [W, H] = await page.evaluate(() => [innerWidth, innerHeight]);
  await play.click(W / 2, H / 2);
  await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(true);
  await hook(page, "stand", spot);
  await play.sleep(900);
}

async function settle(page: Page, play: Player) {
  let last = "";
  let still = 0;
  for (let k = 0; k < 120 && still < 4; k++) {
    await play.sleep(150);
    const d = await data(page);
    still = d.divotAt === last && d.divotBack === "0" ? still + 1 : 0;
    last = d.divotAt;
  }
}

for (let n = 1; n <= 5; n++)
  test(`Divot play ${n}: aim each putt by turning until the putt line ends on a cup on screen, then double jump`, async ({ page, play }) => {
    test.setTimeout(900_000);
    const g = galaxy(page, play);
    await g.open("divot:tee");
    const cups = await g.points<V[]>("/src/worlds/galaxy/planets/divot.ts", "[0, 1, 2].map((i) => mod.cupSpot(i).at)");
    const disc = await g.points<{ under: V; out: V; up: V }>("/src/worlds/galaxy/planets/divot.ts", "({ under: mod.underDisc().at, out: mod.discRim(3).at, up: mod.DISC.up })");
    await play.look(0, -18, 200);
    const aim = aimer(page, play, cups);
    const log: string[] = [];
    let putts = 0;
    for (let k = 0; k < 20; k++) {
      const d = await data(page);
      if (d.pieces.split(" ").includes("divot")) break;
      const ball = vec(d.divotAt);
      const onDisc = d.divotCups.slice(0, 2) === "11";
      if (onDisc && (await hook<Where>(page, "where", ball)).distance > 2.5) {
        const along = (s: { up: V }) => s.up.reduce((a, c, i) => a + c * disc.up[i], 0);
        let sign = 1;
        const steer = async (p: V) => {
          for (let i = 0; i < 6; i++) {
            const w = await hook<Where>(page, "where", p);
            const a = Math.atan2(w.right, w.ahead);
            if (Math.abs(a) < 0.06) return;
            await play.look((sign * a * 180) / Math.PI, 0, 80);
            await play.sleep(60);
            const w2 = await hook<Where>(page, "where", p);
            if (Math.abs(Math.atan2(w2.right, w2.ahead)) > Math.abs(a)) sign = -sign;
          }
        };
        let top = false;
        for (let route = 0; route < 4 && !top; route++) {
          const s0 = await g.seen();
          if (!(along(s0) < -0.5)) {
            expect(await g.walk(disc.under, { near: 0.4 })).toBe(true);
            await play.hold("Space", 250);
            if (!(await g.until((s) => s.grounded && along(s) < -0.9, 5000))) continue;
          }
          await steer(disc.out);
          await page.keyboard.down("KeyW");
          const rim = await g.until((s) => along(s) > 0.3, 3000);
          await page.keyboard.up("KeyW");
          await g.until((s) => s.grounded, 1500);
          top = !!rim && (await g.walk(ball, { near: 0.9, pulse: 160, maxMs: 15_000 }));
          console.log(`play ${n} disc route ${route + 1}: on top ${top}`);
        }
        expect(top, "walked over the rim onto the top by the ball").toBe(true);
        await play.look(0, -18, 200);
      }
      const far = await hook<Where>(page, "where", ball);
      if (Math.hypot(far.ahead, far.right) > 1.1) expect(await g.walk(ball, { near: 0.9, ...(onDisc ? { pulse: 160 } : {}) })).toBe(true);
      const best = await aim();
      const target = (await data(page)).divotCups;
      if (putts === 0 && n === 1) await shot(page, "play1-first-aim");
      let gold = false;
      let pressed = "held";
      for (let tries = 0; pressed === "held"; tries++) {
        gold = await goldEdge(page, play);
        pressed = await doubleJump(page, play, gold, gold && tries < 3);
      }
      expect(pressed, "the double jump struck the putt").not.toBe("");
      putts++;
      await settle(page, play);
      const after = await data(page);
      log.push(`putt ${putts}: aim score ${best.score.toFixed(0)} px spread ${"spread" in best ? best.spread : "-"} deg gold edge ${gold} line at press ${pressed} cups ${target} -> ${after.divotCups} pieces ${after.pieces.includes("divot")}`);
      console.log(`play ${n} ${log[log.length - 1]}`);
    }
    const d = await data(page);
    console.log(`play ${n}: ${putts} putts, finished ${d.pieces.split(" ").includes("divot")}, line ${d.divotLineMs} ms/frame avg over ${d.divotLineFrames} frames, peak ${d.divotLinePeak} ms`);
    expect(d.pieces.split(" ")).toContain("divot");
    expect(Number(d.divotLinePeak), "no frame spends 4 ms or more on the putt line").toBeLessThan(4);
  });

test.describe("frames", () => {
  test("1280: a gold putt line into the first cup, and the two jump sign", async ({ page, play }) => {
    test.setTimeout(300_000);
    const g = galaxy(page, play);
    await g.open("divot:tee");
    const cups = await g.points<V[]>("/src/worlds/galaxy/planets/divot.ts", "[0, 1, 2].map((i) => mod.cupSpot(i).at)");
    await play.look(0, -18, 200);
    const best = await aimer(page, play, cups)();
    expect(best.gold).toBe(true);
    await play.look(0, -14, 200);
    await play.sleep(300);
    await shot(page, "divot-line-1280-gold");
    const sign = await g.points<V>("/src/worlds/galaxy/planets/divot.ts", "mod.signSpot().at");
    await g.walk(sign, { near: 1.5 });
    await g.face(sign);
    await play.look(28, 26, 300);
    await play.sleep(400);
    await shot(page, "divot-sign-1280");
  });

  test.describe("phone", () => {
    test.use({ viewport: { width: 390, height: 844 } });
    test("390: the putt line toward the gated cup", async ({ page, play }) => {
      test.setTimeout(300_000);
      const g = galaxy(page, play);
      await openAt(page, play, "divot:tee");
      const cup = await g.points<V>("/src/worlds/galaxy/planets/divot.ts", "mod.cupSpot(1).at");
      await g.face(cup);
      await play.look(0, -22, 200);
      await play.sleep(500);
      await shot(page, "divot-line-390");
      const t0 = Date.now();
      while (Date.now() - t0 < 4000 && !(await data(page)).divotLine.startsWith("cup")) await play.sleep(30);
      if ((await data(page)).divotLine.startsWith("cup")) await shot(page, "divot-line-390-gold");
    });
  });
});
