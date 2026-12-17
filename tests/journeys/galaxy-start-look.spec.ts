import { test, expect } from "./play";
import { galaxy } from "./galaxy-b";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon", "galaxy"] })));
});

test("a seeded start on any planet lands with the arrival's look, whatever pitch you had", async ({ page, play }) => {
  test.setTimeout(120_000);
  const g = galaxy(page, play);
  await g.open("divot:tee");
  const pitch = () => page.evaluate(() => window.__look!.pitch);
  const start = (p: string) => page.evaluate((x) => (window as unknown as { __galaxy: { start(p: string): unknown } }).__galaxy.start(x), p);
  await start("rusk");
  const landed = await pitch();
  expect(landed).toBeCloseTo(-0.25, 2);
  for (const planet of ["rusk", "pebbles", "divot"]) {
    await play.look(0, -25, 200);
    await play.look(0, -25, 200);
    expect(await pitch()).toBeLessThan(landed - 0.3);
    await start(planet);
    expect(await pitch(), planet).toBeCloseTo(landed, 3);
  }
});
