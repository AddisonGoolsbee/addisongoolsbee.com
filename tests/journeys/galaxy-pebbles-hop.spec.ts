import { test, expect } from "./play";
import { galaxy, type V } from "./galaxy-b";

const shots = (name: string) => test.info().outputPath(`${name}.png`);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon", "galaxy"] })));
});

test("pebbles: straight hops at the thorny pebble from where you land on the second pebble and from its near edge never die, and the edge hops land on it", async ({ page, play }) => {
  test.setTimeout(480_000);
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
  for (const stance of ["arrival", "edge"])
    for (let k = 0; k < 4; k++) {
      if (k || stance === "edge") await g.open("pebbles");
      expect(await g.walk(top(0))).toBe(true);
      expect((await g.hop(top(1))).deaths).toBe(0);
      if (stance === "edge") expect(await g.walk(edge, { near: 0.3 })).toBe(true);
      const before = await g.face(cs[2]);
      if (k === 0) await g.shot(shots(`hop-${stance}-facing`));
      const off = (x: { pos: V }) => Math.hypot(...x.pos.map((c, i) => c - cs[1][i])) > radii[1] + 1.2;
      await page.keyboard.down("KeyW");
      let s = null;
      for (let j = 0; j < 3 && !s; j++) {
        await play.sleep(120);
        await page.keyboard.down("Space");
        await play.sleep(350);
        await page.keyboard.up("Space");
        await g.until((x) => !x.grounded, 1000);
        const down = await g.until((x) => x.deaths > before.s.deaths || x.grounded, 2500);
        if (down && (down.deaths > before.s.deaths || off(down))) s = down;
      }
      await page.keyboard.up("KeyW");
      const after = s ?? (await g.seen());
      const onThorny = Math.hypot(...after.pos.map((c, i) => c - cs[2][i])) < radii[2] + 1.2;
      results.push(`${stance} ${k}: ${after.deaths > before.s.deaths ? "died " + after.events.filter((e) => e.startsWith("died:")).join(",") : onThorny ? "landed on the thorny pebble" : "landed on " + after.planet}`);
      if (k === 0 && onThorny) await g.shot(shots(`hop-${stance}-landed`));
    }
  console.log(results.join("\n"));
  expect(results.filter((r) => r.includes("died"))).toEqual([]);
  expect(results.filter((r) => r.startsWith("edge") && !r.endsWith("landed on the thorny pebble"))).toEqual([]);
});
