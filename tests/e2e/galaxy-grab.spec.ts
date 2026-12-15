import { test, expect } from "../support/fixtures";
import { SMALL, backOff, centreOn, click, face, frame, label, lookAt, pitch, probe, turn, wait, walkTo, world, type P, type Probe } from "./galaxy-moves";

test.use({ viewport: SMALL });

test("a visitor picks up a tiny planet on Tick with a click, throws it with the next click, and drops another with Q", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.removeItem("galaxy:v1");
    sessionStorage.removeItem("galaxy:here");
  });
  await page.goto("/galaxy");
  await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
  await page.mouse.move(SMALL.width / 2, SMALL.height / 2);
  await page.keyboard.press("KeyS");
  await page.waitForFunction(() => !!document.pointerLockElement);
  await probe(page, (g) => g.start("tick"));
  await wait(page, 0.8);
  const T = (await page.evaluate(async () => {
    const m = (await import("/src/worlds/galaxy/planets/tick.ts" as string)) as typeof import("../../src/worlds/galaxy/planets/tick");
    const s = m.TOWER.tiny[1];
    return { ball: s.at.clone().addScaledVector(s.up, 0.32).toArray(), on: m.TOWER.frame.spot(0.87, 0).at.toArray() };
  })) as { ball: P; on: P };

  const pickUp = async () => {
    await walkTo(page, T.ball, 1.8);
    await expect(async () => {
      await walkTo(page, T.ball, 1.8);
      await lookAt(page, T.ball);
      await expect(label(page)).toHaveText("Tiny planet", { timeout: 1500 });
      await expect(label(page)).toHaveCSS("opacity", "1", { timeout: 1500 });
    }).toPass({ timeout: 30_000 });
    await click(page);
    await expect(world(page)).toHaveAttribute("data-held", "tiny-planet");
  };

  await walkTo(page, T.on, 1.2);
  await pickUp();
  await turn(page, 0, -(0.35 - (await pitch(page))) / 0.0022);
  await frame(page);
  await click(page);
  await expect(world(page)).toHaveAttribute("data-held", "");
  await wait(page, 1.5);
  await lookAt(page, T.ball);
  await expect(label(page)).toHaveCSS("opacity", "0");

  await probe(page, (g) => g.start("tick"));
  await wait(page, 0.8);
  await walkTo(page, T.on, 1.2);
  await pickUp();
  await page.keyboard.press("KeyQ");
  await expect(world(page)).toHaveAttribute("data-held", "");
});

test("the gnome turns see-through over a tiny planet he hides, and a click through him picks it up", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.removeItem("galaxy:v1");
    sessionStorage.removeItem("galaxy:here");
  });
  await page.goto("/galaxy");
  await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
  await page.mouse.move(SMALL.width / 2, SMALL.height / 2);
  await page.keyboard.press("KeyS");
  await page.waitForFunction(() => !!document.pointerLockElement);
  await probe(page, (g) => g.start("tick"));
  await wait(page, 0.8);
  const T = (await page.evaluate(async () => {
    const m = (await import("/src/worlds/galaxy/planets/tick.ts" as string)) as typeof import("../../src/worlds/galaxy/planets/tick");
    return { on: m.TOWER.frame.spot(0.87, 0).at.toArray() };
  })) as { on: P };
  const gnome = async () => Number(await world(page).getAttribute("data-gnome"));
  const ball = async () => (await page.evaluate(() => (window as unknown as { __galaxy: Probe }).__galaxy.bodies("tiny-planet")))[1];

  const aimed = async () => {
    await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", /^tick:Tiny planet-/, { timeout: 1500 });
    await expect(label(page)).toHaveText("Tiny planet");
    await expect(label(page)).toHaveCSS("opacity", "1");
  };

  await walkTo(page, T.on, 1.2);
  await walkTo(page, await ball(), 1.5);
  await expect(async () => {
    await walkTo(page, await ball(), 1.5);
    await backOff(page, await ball(), 1.1);
    await face(page, await ball());
    await turn(page, 0, (await pitch(page)) / 0.0022);
    await expect.poll(gnome).toBe(1);
    await centreOn(page, await ball());
    await aimed();
  }).toPass({ timeout: 40_000 });
  await expect.poll(gnome).toBeLessThan(0.5);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect.poll(gnome).toBeLessThan(0.5);
  await aimed();
  await wait(page, 0.3);
  await page.screenshot({ path: test.info().outputPath("gnome-fade-1280.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(gnome).toBeLessThan(0.5);
  await aimed();
  await wait(page, 0.3);
  await page.screenshot({ path: test.info().outputPath("gnome-fade-390.png") });
  await click(page);
  await expect(world(page)).toHaveAttribute("data-held", "tiny-planet");
});
