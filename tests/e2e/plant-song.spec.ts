import { test, expect } from "../support/fixtures";
import { openHome } from "../support/site";

const SONG_LEAVES = [1, 3, 4, 4, 3, 2, 4, 3, 2, 1];

test("playing the plant's song on its leaves finds Green Thumb", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    if (localStorage.getItem("high-fives") !== null) return;
    localStorage.setItem("high-fives", "100");
    localStorage.setItem("high-fives-seal", (101 * 7919).toString(36));
  });
  await openHome(page);
  await page.getByTestId("blurb").evaluate((el) => (el.style.visibility = "hidden"));
  await expect(page.getByTestId("plant")).toHaveAttribute("data-leaves", "4");
  const found = () => page.evaluate(() => (window as any).__pocket.found("green-thumb") as boolean);
  for (const k of SONG_LEAVES) {
    expect(await found()).toBe(false);
    const at = await page.waitForFunction((k) => (window as any).__plant?.point("leaf", k), k).then((h) => h.jsonValue() as Promise<[number, number]>);
    await page.mouse.click(at[0], at[1]);
  }
  await expect.poll(found).toBe(true);
  expect(await page.evaluate(() => (window as any).__sfx.fired)).toContain("plant.leaf");
  expect(await page.evaluate(() => (window as any).__jukebox.songs())).toContain("the-plant");
});
