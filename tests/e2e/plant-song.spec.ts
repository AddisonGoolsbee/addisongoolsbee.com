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
  expect((await jukebox()).songs).toContain("the-plant");
  const found = () => page.evaluate(() => (window as any).__pocket.found("green-thumb") as boolean);
  for (const k of SONG_LEAVES) {
    expect(await found()).toBe(false);
    const at = await page.waitForFunction((k) => (window as any).__plant?.point("leaf", k), k).then((h) => h.jsonValue() as Promise<[number, number]>);
    await page.mouse.click(at[0], at[1]);
  }
  await expect.poll(found).toBe(true);
  expect(await page.evaluate(() => (window as any).__sfx.fired)).toContain("plant.leaf");
  expect((await jukebox()).fresh).toEqual(["sprout", "hothouse"]);
  await expect(page.getByTestId("jukebox")).toHaveAttribute("data-fresh", "2");
  await expect(page.getByTestId("message")).toHaveText("2 new songs on the jukebox");
  await expect(page.getByTestId("message")).toHaveText("Green Thumb", { timeout: 8000 });
});

test("the plant's song is on the jukebox from the start, and Green Thumb's songs found before the jukebox show as new when it arrives at 100, and the jukebox shows them as new when it arrives at 100", async ({ page }) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const seen: string[] = ((window as any).__messages = []);
    new MutationObserver(() => {
      const text = document.querySelector("[data-testid=message]")?.textContent?.trim();
      if (text && seen[seen.length - 1] !== text) seen.push(text);
    }).observe(document, { subtree: true, childList: true, characterData: true });
    if (localStorage.getItem("high-fives") !== null) return;
    localStorage.setItem("high-fives", "97");
    localStorage.setItem("high-fives-seal", (98 * 7919).toString(36));
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: ["high-five-25"], held: null }));
  });
  await openHome(page);
  await page.getByTestId("blurb").evaluate((el) => (el.style.visibility = "hidden"));
  await expect(page.getByTestId("plant")).toHaveAttribute("data-leaves", "4");
  await expect(page.getByTestId("jukebox")).toHaveCount(0);
  const jukebox = () => page.evaluate(() => ({ songs: (window as any).__jukebox.songs() as string[], fresh: (window as any).__jukebox.fresh() as string[] }));
  const messages = () => page.evaluate(() => (window as any).__messages as string[]);
  const leaf = (k: number) => page.waitForFunction((k) => (window as any).__plant?.point("leaf", k), k).then((h) => h.jsonValue() as Promise<[number, number]>);
  const first = await leaf(1);
  await page.mouse.click(first[0], first[1]);
  await expect(page.getByTestId("plant-note")).toHaveCount(1);
  expect((await jukebox()).fresh).toEqual([]);
  await page.waitForTimeout(1000);
  expect(await messages()).toEqual([]);
  for (const k of SONG_LEAVES.slice(1)) {
    const at = await leaf(k);
    await page.mouse.click(at[0], at[1]);
  }
  await expect.poll(() => page.evaluate(() => (window as any).__pocket.found("green-thumb"))).toBe(true);
  await expect(page.getByTestId("message")).toHaveText("Green Thumb", { timeout: 8000 });
  expect((await jukebox()).fresh).toEqual(["sprout", "hothouse"]);
  const fired = await page.evaluate(() => (window as any).__sfx.fired as string[]);
  expect(fired).toContain("plant.leaf");
  expect(fired).not.toContain("jukebox.add");
  await page.getByTestId("blurb").evaluate((el) => (el.style.visibility = ""));
  const clap = page.getByRole("button", { name: "Clap", exact: true });
  for (let i = 0; i < 3; i++) await clap.click();
  await expect(page.getByTestId("jukebox")).toHaveAttribute("data-fresh", "2");
  await page.getByTestId("jukebox").click();
  for (const id of ["sprout", "hothouse"]) await expect(page.locator(`[data-song="${id}"] .jb-new`)).toBeVisible();
  await expect(page.locator(`[data-song="the-plant"]`)).toContainText("Plant Song");
  await expect(page.locator(`[data-song="the-plant"] .jb-new`)).toHaveCount(0);
  expect(await messages()).toEqual(["Green Thumb", "You got the Jukebox"]);
  await page.waitForTimeout(400);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
});
