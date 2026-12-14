import { test, expect } from "./play";
import { galaxy, type V } from "./galaxy-b";

const shots = (name: string) => test.info().outputPath(`${name}.png`);
const KEYS = (keys: string[]) => JSON.stringify({ v: 1, keys });

test("from a cold Wick, walking onto the Perigee bloom and jumping docks you at the station once the station key is held", async ({ page, play }) => {
  test.setTimeout(300_000);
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
  await play.hold("Space", 200);
  await play.sleep(3500);
  const stayed = await g.seen();
  expect(stayed.planet, "a jump on the shut bloom keeps you on Wick").toBe("wick");
  expect(stayed.deaths).toBe(0);
  expect(stayed.events).not.toContain("fly:wick-perigee");

  await page.evaluate((keys) => {
    localStorage.setItem("keys", keys);
    dispatchEvent(new StorageEvent("storage", { key: "keys" }));
  }, KEYS(["moon", "galaxy", "station"]));
  expect(await g.walk(pad, { near: 0.4 })).toBe(true);
  await play.sleep(600);
  await g.shot(shots("2-the-bloom-opens"));
  await play.hold("Space", 200);
  let deaths = 0;
  await expect
    .poll(
      async () => {
        deaths = Math.max(deaths, Number(await page.evaluate(() => document.querySelector("[data-testid=galaxy-world]")?.getAttribute("data-deaths") ?? 0)));
        return page.url();
      },
      { timeout: 90_000, intervals: [250] },
    )
    .toMatch(/\/station$/);
  expect(deaths, "the ride and the wait at the gate cost no lives").toBe(0);
  const station = page.getByTestId("station");
  await expect(station).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
  await expect(station).toHaveAttribute("data-area", "airlock");
  await g.shot(shots("3-docked"));
});
