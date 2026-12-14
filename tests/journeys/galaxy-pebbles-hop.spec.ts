import { test, expect } from "./play";
import { galaxy, type V } from "./galaxy-b";

const shots = (name: string) => test.info().outputPath(`${name}.png`);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon", "galaxy"] })));
});

test("pebbles: straight hops at the thorny pebble from where you land on the second pebble and from its near edge land on it, and no hop there leaves the Pebbles", async ({ page, play }) => {
  test.setTimeout(600_000);
  const g = galaxy(page, play);
  await g.open("pebbles");
  const cs = await g.points<V[]>("/src/worlds/galaxy/planets/pebbles.ts", "mod.pebbleCenters()");
  const radii = await g.points<number[]>("/src/worlds/galaxy/planets/pebbles.ts", "mod.RADII");
  const top = (i: number) => [cs[i][0], cs[i][1] + radii[i], cs[i][2]] as V;
  const ahead = [cs[2][0] - cs[1][0], 0, cs[2][2] - cs[1][2]];
  const n = Math.hypot(...ahead);
  const edge = [0, 1, 2].map((i) => cs[1][i] + radii[1] * (i === 1 ? Math.cos(0.6) : (Math.sin(0.6) * ahead[i]) / n)) as V;
  await g.calibrate();
  const results: string[] = [];
  const plan: [string, number, boolean][] = [];
  for (let k = 0; k < 4; k++) plan.push(["arrival walk-up", 120, false]);
  for (let k = 0; k < 2; k++) plan.push(["arrival hop", 0, false], ["arrival run", 200, true], ["edge walk-up", 120, false]);
  for (const [k, [stance, lead, run]] of plan.entries()) {
    if (k) await g.open("pebbles");
    expect(await g.walk(top(0))).toBe(true);
    expect((await g.hop(top(1), { tries: 1 })).deaths).toBe(0);
    if (stance.startsWith("edge")) expect(await g.walk(edge, { near: 0.3 })).toBe(true);
    const before = await g.face(cs[2]);
    const first = !results.some((r) => r.startsWith(stance));
    if (first && k < 4) await g.shot(shots(`hop-${stance.replace(" ", "-")}-facing`));
    await page.keyboard.down("KeyW");
    if (run) await page.keyboard.down("ShiftLeft");
    await play.sleep(lead);
    await page.keyboard.down("Space");
    await play.sleep(350);
    await page.keyboard.up("Space");
    await g.until((x) => !x.grounded, 1000);
    const s = await g.until((x) => x.deaths > before.s.deaths || x.grounded, 4000);
    await page.keyboard.up("KeyW");
    await page.keyboard.up("ShiftLeft");
    const after = s ?? (await g.seen());
    const onThorny = Math.hypot(...after.pos.map((c, i) => c - cs[2][i])) < radii[2] + 1.2;
    const onSecond = Math.hypot(...after.pos.map((c, i) => c - cs[1][i])) < radii[1] + 1.2;
    results.push(`${stance} ${k}: ${after.deaths > before.s.deaths ? "died " + after.events.filter((e) => e.startsWith("died:")).join(",") : onThorny ? "landed on the thorny pebble" : onSecond ? "landed back on the second pebble" : after.planet === "pebbles" ? "landed on another pebble" : "landed on " + after.planet}`);
    if (first && onThorny && k < 4) await g.shot(shots(`hop-${stance.replace(" ", "-")}-landed`));
  }
  console.log(results.join("\n"));
  expect(results.filter((r) => r.startsWith("edge") && !r.endsWith("landed on the thorny pebble"))).toEqual([]);
  expect(results.filter((r) => r.endsWith("landed on the thorny pebble")).length).toBeGreaterThanOrEqual(8);
  expect(results.filter((r) => r.includes("died") || !r.includes("pebble"))).toEqual([]);
});
