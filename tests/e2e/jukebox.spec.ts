import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { navButton, openHome } from "../support/site";

declare global {
  interface Window {
    __sfx: { fired: string[]; state: () => AudioContextState | null };
    __osc: number;
    __jukebox: { songs(): string[]; fresh(): string[] };
  }
}

const jukebox = (page: Page) => page.getByTestId("jukebox");
const panel = (page: Page) => page.getByTestId("jukebox-panel");
const songs = (page: Page) => page.evaluate(() => window.__jukebox.songs());
const seed = (page: Page, found: string[]) =>
  page.addInitScript((found) => {
    if (sessionStorage.getItem("__jukeboxSeeded")) return;
    sessionStorage.setItem("__jukeboxSeeded", "1");
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found, held: null }));
  }, found);

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    window.__osc = 0;
    const make = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      window.__osc++;
      return make.call(this);
    };
  });
});

test("the speaker gives way to a jukebox on the hundred rung", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("high-fives") !== null) return;
    localStorage.setItem("high-fives", "99");
    localStorage.setItem("high-fives-seal", (100 * 7919).toString(36));
  });
  await seed(page, ["high-five-25"]);
  await openHome(page);
  await page.mouse.click(10, 500);
  await expect(page.getByTestId("sound-toggle")).toBeVisible();
  await expect(jukebox(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Clap", exact: true }).click();
  await expect(jukebox(page)).toBeVisible();
  await expect(page.getByTestId("sound-toggle")).toHaveCount(0);
  const j = (await jukebox(page).boundingBox())!;
  const p = (await page.getByTestId("pocket-pouch").boundingBox())!;
  expect(j.x).toBeGreaterThan(p.x + p.width - 2);
  expect(Math.abs(j.y + j.height / 2 - (p.y + p.height / 2))).toBeLessThan(6);
  await page.reload();
  await expect(jukebox(page)).toBeVisible();
});

test.describe("with the jukebox", () => {
  test.beforeEach(async ({ page }) => seed(page, ["high-five-25", "high-five-100"]));

  test("a song heard somewhere else lands in it once, with a shine and a soft ding", async ({ page }) => {
    await openHome(page);
    expect(await songs(page)).toEqual(["low-orbit", "comet-hop", "night-shift", "five-moons", "saucer-lounge", "out-of-phase", "soft-landing", "two-satellites", "tin-parade"]);
    await expect(jukebox(page)).toHaveAttribute("data-shines", "0");
    await expect(jukebox(page).locator(".jb-glint")).toHaveCount(0);
    await navButton(page, "party").click();
    await expect.poll(() => songs(page)).toContain("party");
    await expect(jukebox(page)).toHaveAttribute("data-shines", "1");
    await expect(jukebox(page).locator(".jb-glint")).toHaveCount(1);
    await expect(jukebox(page)).toHaveAttribute("data-fresh", "1");
    expect(await page.evaluate(() => window.__sfx.fired.filter((id) => id === "jukebox.add").length)).toBe(1);
    await navButton(page, "party").click();
    await expect(page.getByTestId("party-container")).toHaveCount(0);
    await navButton(page, "party").click();
    await page.waitForTimeout(800);
    await expect(jukebox(page)).toHaveAttribute("data-shines", "1");
    expect(await page.evaluate(() => window.__sfx.fired.filter((id) => id === "jukebox.add").length)).toBe(1);
    await navButton(page, "party").click();
    await jukebox(page).click();
    await expect(panel(page).locator('[data-song="party"]')).toContainText("Party Mode");
    await expect(panel(page).locator('[data-song="party"] .jb-new')).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await expect(jukebox(page)).toHaveAttribute("data-fresh", "0");
  });

  test("opening it lists the songs, and a song plays until you stop it", async ({ page }) => {
    await openHome(page);
    await jukebox(page).click();
    await expect(panel(page)).toBeVisible();
    await expect(panel(page).getByTestId("jukebox-songs").locator("[data-song]")).toHaveText(["Low Orbit", "Comet Hop", "Night Shift", "Five Moons", "Saucer Lounge", "Out of Phase", "Soft Landing", "Two Satellites", "Tin Parade"]);
    const before = await page.evaluate(() => window.__osc);
    const song = panel(page).locator('[data-song="comet-hop"]');
    await song.click();
    await expect(song).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => page.evaluate(() => window.__osc)).toBeGreaterThan(before + 5);
    await panel(page).locator('[data-song="night-shift"]').click();
    await expect(song).toHaveAttribute("aria-pressed", "false");
    await expect(panel(page).locator('[data-song="night-shift"]')).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("jukebox-close").click();
    await expect(panel(page)).toHaveCount(0);
    await jukebox(page).click();
    const playing = panel(page).locator('[data-song="night-shift"]');
    await expect(playing).toHaveAttribute("aria-pressed", "true");
    await playing.click();
    await expect(playing).toHaveAttribute("aria-pressed", "false");
    const stopped = await page.evaluate(() => window.__osc);
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => window.__osc)).toBe(stopped);
  });

  test("the one mute lives inside it and the choice survives a reload and a trip to the moon", async ({ page }) => {
    await openHome(page);
    await page.mouse.click(10, 500);
    await expect(page.getByTestId("sound-toggle")).toHaveCount(0);
    await jukebox(page).click();
    const mute = page.getByTestId("jukebox-mute");
    await expect(mute).toHaveAttribute("aria-pressed", "false");
    await expect(mute).toHaveText("Sound on");
    await mute.click();
    await expect(mute).toHaveAttribute("aria-pressed", "true");
    await expect(mute).toHaveText("Sound off");
    await expect(jukebox(page)).toHaveAccessibleName(/sound off/);
    await page.keyboard.press("Escape");
    await page.evaluate(() => void (window.__sfx.fired.length = 0));
    await navButton(page, "changelog").click();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => [...window.__sfx.fired])).toEqual([]);
    await page.reload();
    await openHome(page, "/", null);
    await jukebox(page).click();
    await expect(mute).toHaveAttribute("aria-pressed", "true");
    await page.goto("/moon");
    await jukebox(page).click();
    await expect(mute).toHaveAttribute("aria-pressed", "true");
    await mute.click();
    await expect(mute).toHaveAttribute("aria-pressed", "false");
    await page.goto("/");
    await openHome(page, "/", null);
    await jukebox(page).click();
    await expect(mute).toHaveAttribute("aria-pressed", "false");
    await expect(mute).toHaveText("Sound on");
  });

  test("sits in the same corner on the moon and opens there too", async ({ page }) => {
    await page.goto("/moon");
    await expect(jukebox(page)).toBeVisible();
    const j = (await jukebox(page).boundingBox())!;
    expect(j.x).toBeLessThan(120);
    expect(j.y + j.height).toBeGreaterThan(900 - 90);
    await jukebox(page).click();
    await expect(panel(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
  });

  test("fits a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openHome(page);
    await jukebox(page).click();
    const box = (await panel(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(box.y).toBeGreaterThanOrEqual(0);
  });
});
