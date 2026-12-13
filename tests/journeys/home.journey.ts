import { test, expect } from "./play";

test("party mode in and out three times leaves the page as it was", async ({ page, play }) => {
  test.setTimeout(90_000);
  await page.goto("/");
  await expect(page.getByTestId("blurb")).toBeVisible();
  await play.settle();
  const calm = await play.confettiPixels();
  const party = page.getByRole("button", { name: "party", exact: true });
  for (let round = 0; round < 3; round++) {
    await play.click(6, 790);
    await play.type("party");
    await expect(page.getByTestId("blurb")).toBeHidden({ timeout: 10_000 });
    await play.sleep(3000);
    const box = await party.boundingBox();
    await play.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect(page.getByTestId("blurb")).toBeVisible({ timeout: 10_000 });
    await play.sleep(2500);
    const leftover = await play.confettiPixels();
    expect.soft(leftover, `round ${round + 1}: no more colour in the bare star margins than before the party, 2.5 s after leaving`).toBeLessThanOrEqual(calm + 20);
  }
});

test("arcade: in through the deep link, a cabinet answers, out by the Home pill", async ({ page, play }) => {
  await page.goto("/arcade");
  await expect(page.locator("canvas").first()).toBeVisible({ timeout: 30_000 });
  await play.sleep(6000);
  await play.capture();
  await play.look(180, -10);
  await play.hold("KeyW", 3500);
  expect(await play.sweepForHot([-40, 40], [-20, 10]), "the claw machine lights the crosshair").toBe(true);
  await play.goHomeByPill();
});
