import { test, expect } from "../support/fixtures";
import { openHome } from "../support/site";

const SONG_LEAVES = [1, 3, 4, 4, 3, 2, 4, 3, 2, 1];

test("playing the plant's song on its leaves finds Green Thumb and two new songs", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    if (localStorage.getItem("high-fives") !== null) return;
    localStorage.setItem("high-fives", "100");
    localStorage.setItem("high-fives-seal", (101 * 7919).toString(36));
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: ["high-five-25", "high-five-100"], held: null }));
  });
  await openHome(page);
  await page.getByTestId("blurb").evaluate((el) => (el.style.visibility = "hidden"));
  await expect(page.getByTestId("plant")).toHaveAttribute("data-leaves", "4");
  await expect(page.getByTestId("plant")).toHaveAttribute("data-invited", "4");
  const jukebox = () => page.evaluate(() => ({ songs: (window as any).__jukebox.songs() as string[], fresh: (window as any).__jukebox.fresh() as string[] }));
  expect((await jukebox()).songs).not.toContain("the-plant");
  const found = () => page.evaluate(() => (window as any).__pocket.found("green-thumb") as boolean);
  for (const k of SONG_LEAVES) {
    expect(await found()).toBe(false);
    const at = await page.waitForFunction((k) => (window as any).__plant?.point("leaf", k), k).then((h) => h.jsonValue() as Promise<[number, number]>);
    await page.mouse.click(at[0], at[1]);
  }
  await expect.poll(found).toBe(true);
  expect(await page.evaluate(() => (window as any).__sfx.fired)).toContain("plant.leaf");
  expect((await jukebox()).fresh).toEqual(["the-plant", "sprout", "hothouse"]);
  await expect(page.getByTestId("jukebox")).toHaveAttribute("data-fresh", "3");
  await expect(page.getByTestId("message")).toHaveText("2 new songs on the jukebox");
  await expect(page.getByTestId("message")).toHaveText("Green Thumb", { timeout: 8000 });
});
