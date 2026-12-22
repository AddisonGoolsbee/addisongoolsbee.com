import { test, expect } from "./play";
import { galaxy, type V } from "./galaxy-b";

const shots = (name: string) => test.info().outputPath(`${name}.png`);
const norm = (a: number[]) => a.map((c) => c / Math.hypot(...a)) as V;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon", "galaxy"] })));
});

test("pebbles: a straight hop from the second pebble lands on the thorny one, and its Divot bloom flies you to Divot", async ({ page, play }) => {
  test.setTimeout(240_000);
  const g = galaxy(page, play);
  await g.open("pebbles");
  const cs = await g.points<V[]>("/src/worlds/galaxy/planets/pebbles.ts", "mod.pebbleCenters()");
  const radii = await g.points<number[]>("/src/worlds/galaxy/planets/pebbles.ts", "mod.RADII");
  const divot = await g.points<V>("/src/worlds/galaxy/layout.ts", "mod.DIVOT.center");
  const top = (i: number) => [cs[i][0], cs[i][1] + radii[i], cs[i][2]] as V;
  const toDivot = norm(norm(divot.map((c, i) => c - cs[2][i])).map((c, i) => c + (i === 1 ? 0.6 : 0)));
  const pad = cs[2].map((c, i) => c + toDivot[i] * radii[2]) as V;
  await g.calibrate();
  expect(await g.walk(top(0))).toBe(true);
  expect((await g.hop(top(1))).deaths).toBe(0);
  expect(await g.walk(top(1), { near: 0.3 })).toBe(true);
  await g.shot(shots("pebbles-1-second-pebble"));
  const landed = await g.hop(top(2), { tries: 1 });
  expect(landed.deaths, "the straight hop misses the thistles").toBe(0);
  expect(landed.grounded).toBe(true);
  await g.shot(shots("pebbles-2-thorny-pebble"));
  expect(await g.walk(pad, { near: 0.4 })).toBe(true);
  expect((await g.seen()).deaths).toBe(0);
  await play.hold("Space", 200);
  expect(await g.until((s) => s.planet === "divot" && s.grounded, 12_000), "the bloom lands you on Divot").not.toBeNull();
  expect((await g.seen()).deaths).toBe(0);
  await g.shot(shots("pebbles-3-divot"));
});

test("blink: it shivers as it nears the edge of the view, and after it jumps a fading trail leads from where you saw it", async ({ page, play }) => {
  test.setTimeout(180_000);
  const g = galaxy(page, play);
  await g.open("sprig");
  const world = page.getByTestId("galaxy-world");
  const blinkNow = async () => g.points<V>("/src/worlds/galaxy/planets/blink.ts", `mod.blinkAt(${Number(await world.getAttribute("data-blink-phase"))})`);
  const where = (p: V) => page.evaluate((q) => (window as unknown as { __galaxy: { where(p: number[]): { ahead: number; right: number; above: number }; screen(p: number[]): number[] } }).__galaxy.where(q), p);
  const onScreen = (p: V) => page.evaluate((q) => (window as unknown as { __galaxy: { screen(p: number[]): number[] } }).__galaxy.screen(q), p);
  const hops = async () => Number(await world.getAttribute("data-blink-hops"));
  const aim = async (at?: V) => {
    const w = await where(at ?? (await blinkNow()));
    const look = (await g.seen()) as unknown as { look: { pitch: number } };
    return { yaw: (Math.atan2(w.right, w.ahead) * 180) / Math.PI, pitch: (Math.atan2(w.above, Math.hypot(w.ahead, w.right)) * 180) / Math.PI - look.look.pitch };
  };
  const turnBy = async (yaw: number, pitch: number) => {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(yaw), Math.abs(pitch)) / 30));
    for (let i = 0; i < n; i++) {
      await play.look(yaw / n, pitch / n, 0);
      await g.game(1 / 60);
    }
    await g.game(1 / 30);
  };
  const fixed = await blinkNow();
  const a0 = await aim(fixed);
  await turnBy(5, 5);
  const a1 = await aim(fixed);
  const swing = (d: number) => ((((d + 540) % 360) + 360) % 360) - 180;
  const sign = { yaw: swing(a1.yaw - a0.yaw) < 0 ? 1 : -1, pitch: a1.pitch - a0.pitch < 0 ? 1 : -1 };
  const until = (await g.seen()).t + 4;
  for (;;) {
    const a = await aim();
    if (Math.abs(a.yaw) < 3 && Math.abs(a.pitch) < 3) break;
    if ((await g.seen()).t > until) break;
    await turnBy(sign.yaw * a.yaw, sign.pitch * a.pitch);
  }
  const before = await hops();
  console.log("blink at screen x", Math.round((await onScreen(await blinkNow()))[0]), "hops", before);
  await g.shot(shots("blink-1-in-view"));
  let turned = 0;
  let edgeShots = 0;
  let shiver = 0;
  while (Math.abs(turned) < 300 && (await hops()) === before) {
    await play.look(turned > -150 ? -3 : 0, turned > -150 ? 0 : -3, 60);
    turned -= 3;
    const [x, y] = await onScreen(await blinkNow());
    const gap = Math.min(x, 1280 - x, y, 800 - y);
    shiver = Math.max(shiver, Number(await world.getAttribute("data-blink-edge")));
    if (gap < 90 && gap > 0 && edgeShots < 3) {
      console.log("near the edge at", Math.round(x), Math.round(y), "after", turned, "deg, shiver", await world.getAttribute("data-blink-edge"));
      await g.shot(shots(`blink-2-at-the-edge-${edgeShots++}`));
    }
  }
  console.log("turned", turned, "deg, hops", await hops());
  expect(edgeShots, "it came near the edge before it went").toBeGreaterThan(0);
  expect(shiver, "it shivers as it nears the edge").toBeGreaterThan(0.3);
  expect(await hops(), "out of view, it jumps").toBeGreaterThan(before);
  const screenSign = { x: 1, y: 1 };
  const centre = async (at: V) => {
    for (let i = 0; i < 8; i++) {
      const [x, y] = await onScreen(at);
      const ex = ((x - 640) * 62) / 800;
      const ey = ((400 - y) * 62) / 800;
      if (Math.abs(ex) < 4 && Math.abs(ey) < 4) return;
      const dx = Math.max(-40, Math.min(40, ex));
      const dy = Math.max(-40, Math.min(40, ey));
      await play.look(screenSign.x * dx, screenSign.y * dy, 120);
      const [x2, y2] = await onScreen(at);
      if (Math.abs(x2 - 640) > Math.abs(x - 640) + 5) screenSign.x = -screenSign.x;
      if (Math.abs(y2 - 400) > Math.abs(y - 400) + 5) screenSign.y = -screenSign.y;
    }
  };
  const [from, arc] = (await world.getAttribute("data-blink-trail"))!.split(" ").map(Number);
  for (const k of [0, 0.1, 0.3]) {
    const at = await g.points<V>("/src/worlds/galaxy/planets/blink.ts", `mod.blinkAt(${from + arc * k})`);
    await centre(at);
    const left = (await world.getAttribute("data-blink-trail"))!.split(" ").map(Number)[2];
    console.log("trail", k, "at screen", (await onScreen(at)).map(Math.round), "left", left, "hops", await hops());
    await g.shot(shots(`blink-3-trail-${k}`));
  }
  await play.sleep(600);
  await g.shot(shots("blink-4-trail-later"));
});
