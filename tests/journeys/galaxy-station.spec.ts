import { test, expect } from "./play";
import { galaxy, type V } from "./galaxy-b";

const shots = (name: string) => test.info().outputPath(`${name}.png`);
const KEYS = (keys: string[]) => JSON.stringify({ v: 1, keys });
const STREAM_FRAMES = 3_000;
const RIDE_FRAMES = 900;

test("from a cold Wick, walking onto the Perigee bloom and jumping docks you at the station once the station key is held", async ({ page, play }) => {
  test.setTimeout(900_000);
  await page.addInitScript((seed) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("keys", seed);
  }, KEYS(["moon", "galaxy"]));
  const g = galaxy(page, play);
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.removeItem("galaxy:v1");
    sessionStorage.removeItem("galaxy:here");
  });
  await page.goto("/galaxy");
  const world = page.getByTestId("galaxy-world");
  await expect(world).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
  await page.waitForFunction(() => !!(window as unknown as { __galaxy?: unknown }).__galaxy);
  await play.capture();
  const pad = await g.points<V>("/src/worlds/galaxy/exits.ts", `mod.EXITS.find((x) => x.id === "perigee").dir.clone().multiplyScalar(6.6)`);
  await g.calibrate();
  expect(await g.walk(pad, { near: 0.4 })).toBe(true);
  await g.shot(shots("1-on-the-shut-bloom"));
  const t0 = (await g.seen()).t;
  await play.hold("Space", 200);
  let stayed = await g.seen();
  const events = [...stayed.events];
  await expect
    .poll(
      async () => {
        stayed = await g.seen();
        events.push(...stayed.events);
        return stayed.t;
      },
      { message: "3.5 s of game time pass on the shut bloom", timeout: 60_000, intervals: [250] },
    )
    .toBeGreaterThanOrEqual(t0 + 3.5);
  expect(events, "the press jumped").toContain("jump");
  expect(stayed.planet, "a jump on the shut bloom keeps you on Wick").toBe("wick");
  expect(stayed.deaths).toBe(0);
  expect(events).not.toContain("fly:wick-perigee");

  await page.evaluate((keys) => {
    localStorage.setItem("keys", keys);
    dispatchEvent(new StorageEvent("storage", { key: "keys" }));
  }, KEYS(["moon", "galaxy", "station"]));
  expect(await g.walk(pad, { near: 0.4 })).toBe(true);
  await play.sleep(600);
  await g.shot(shots("2-the-bloom-opens"));
  await play.hold("Space", 200);
  let deaths = 0;
  const until = async (what: string, done: (s: { ready: string[]; current: string }) => boolean, frames: number) => {
    const read = () => page.evaluate(() => ({ realm: window.__realm!.stats(), deaths: Number(document.querySelector("[data-testid=galaxy-world]")?.getAttribute("data-deaths") ?? 0) }));
    let s = await read();
    const first = s.realm.frame;
    while (!done(s.realm)) {
      deaths = Math.max(deaths, s.deaths);
      expect(s.realm.frame - first, `${what} within ${frames} frames`).toBeLessThan(frames);
      await play.sleep(250);
      s = await read();
    }
    deaths = Math.max(deaths, s.deaths);
  };
  await expect(page.getByTestId("galaxy-world"), "the open bloom flies you off Wick").toHaveAttribute("data-mode", "leave", { timeout: 30_000 });
  await until("the station streams in while you ride", (s) => s.ready.includes("station"), STREAM_FRAMES);
  await until("the ride docks you at the station", (s) => s.current === "station", RIDE_FRAMES);
  await expect(page).toHaveURL(/\/station$/);
  expect(deaths, "the ride and the wait at the gate cost no lives").toBe(0);
  const station = page.getByTestId("station");
  await expect(station).toHaveAttribute("data-mode", "play", { timeout: 60_000 });
  await expect(station).toHaveAttribute("data-area", "airlock");
  await g.shot(shots("3-docked"));
});
