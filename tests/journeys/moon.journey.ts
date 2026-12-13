import { test, expect, MOON } from "./play";

test("home to the moon and back keeps the pocket", async ({ page, play }) => {
  test.setTimeout(120_000);
  await page.goto("/");
  await expect(page.getByTestId("name")).toBeVisible();
  await play.settle();
  await play.highFives(26);
  await expect.poll(async () => (await play.pocket())?.found ?? [], { timeout: 15_000 }).toContain("high-five-25");
  await play.typeMoonAndFly();
  const before = await play.pocket();
  await play.capture();
  await play.hold("KeyW", 2500);
  await play.hold("Space", 300);
  await play.sleep(2500);
  await play.goHomeByPill();
  await expect(page.getByTestId("name")).toBeVisible();
  const after = await play.pocket();
  for (const id of before!.found) expect(after!.found, `pocket still holds ${id}`).toContain(id);
  expect(after!.items.length).toBeGreaterThanOrEqual(before!.items.length);
});

test("moon hatch: turn the wheel, drop down the shaft into the vault", async ({ page, play }) => {
  test.setTimeout(150_000);
  await page.goto("/");
  await play.typeMoonAndFly();
  await play.capture();
  await play.look(34, 0);
  await play.walkTo(MOON.hatch, 1.8, 90_000);
  expect(await play.sweepForHot([-50, 50], [-70, -10]), "the wheel lights the crosshair").toBe(true);
  const world = page.getByTestId("moon-world");
  const wheel0 = await world.getAttribute("data-wheel");
  await page.mouse.down();
  for (let i = 0; i < 160; i++) {
    const a = (i / 40) * Math.PI * 2;
    await page.mouse.move(640 + 90 * Math.cos(a), 400 + 90 * Math.sin(a));
    await play.sleep(40);
  }
  await page.mouse.up();
  expect.soft(await world.getAttribute("data-wheel"), "the wheel turns under the hand").not.toBe(wheel0);
  await expect.poll(() => page.getByTestId("moon-world").getAttribute("data-hatch"), { message: "the hatch opens once the wheel is turned", timeout: 10_000 }).not.toBe("closed");
  await play.look(0, 30);
  await play.hold("KeyW", 3000);
  await expect(page, "walking into the open shaft drops you into the vault").toHaveURL(/\/vault$/, { timeout: 25_000 });
});

test("moon pad launches into the galaxy, and the Home pill brings you back", async ({ page, play }) => {
  test.setTimeout(120_000);
  await page.goto("/");
  await play.typeMoonAndFly();
  await play.capture();
  await play.look(-66, 0);
  await play.walkTo(MOON.pad, 0.9);
  await expect(page.getByTestId("moon-world"), "standing on the pad arms the launch").toHaveAttribute("data-armed", "1", { timeout: 5_000 });
  await play.hold("Space", 400);
  await expect(page, "a jump on the armed pad launches you to the galaxy").toHaveURL(/\/galaxy$/, { timeout: 30_000 });
  await play.sleep(3000);
  await play.goHomeByPill();
});
