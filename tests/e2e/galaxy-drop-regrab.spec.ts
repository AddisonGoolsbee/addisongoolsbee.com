import { test, expect } from "../support/fixtures";
import type { Page } from "@playwright/test";
import { backOff, click, hold, label, lookAt, probe, wait, walkTo, where, world, type P } from "./galaxy-moves";

const shown = async (page: Page) => (await label(page).textContent()) === "Tiny planet" && (await label(page).evaluate((e) => getComputedStyle(e).opacity)) === "1";

async function nearest(page: Page) {
  let best: { at: P; d: number } | null = null;
  for (const at of await probe(page, (g) => g.bodies("tiny-planet"))) {
    const d = (await where(page, at)).distance;
    if (!best || d < best.d) best = { at, d };
  }
  return best!.at;
}

test("a tiny planet dropped with Q picks up again with a click once its name shows", async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.removeItem("galaxy:v1");
    sessionStorage.removeItem("galaxy:here");
  });
  await page.goto("/galaxy");
  await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
  await page.mouse.move(640, 400);
  await page.keyboard.press("KeyS");
  await page.waitForFunction(() => !!document.pointerLockElement);
  await probe(page, (g) => g.start("tick"));
  await wait(page, 0.8);
  const home = (await page.evaluate(async () => {
    const m = await import(/* @vite-ignore */ "/src/worlds/galaxy/planets/tick.ts");
    const s = m.TOWER.tiny[2];
    return s.at.clone().addScaledVector(s.up, 0.32).toArray();
  })) as P;

  await walkTo(page, home, 2);
  await expect(async () => {
    await walkTo(page, home, 2);
    await lookAt(page, home);
    expect(await shown(page)).toBe(true);
  }).toPass({ timeout: 30_000 });
  await click(page);
  await expect(world(page)).toHaveAttribute("data-held", "tiny-planet");
  await wait(page, 0.3);
  await page.keyboard.press("KeyQ");
  await expect(world(page)).toHaveAttribute("data-held", "");
  await wait(page, 2.5);

  const ball = await nearest(page);
  await backOff(page, ball, 3.8);
  await wait(page, 0.5);
  let named = false;
  for (let i = 0; i < 80 && !named; i++) {
    const at = await nearest(page);
    await lookAt(page, at);
    await wait(page, 0.15);
    named = await shown(page);
    if (!named) await hold(page, "KeyW", 0.04);
  }
  expect(named).toBe(true);
  await click(page);
  await expect(world(page)).toHaveAttribute("data-held", "tiny-planet");
});
