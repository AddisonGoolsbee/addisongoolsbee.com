import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { openHome, pageTime, typeSecret } from "../support/site";

type Said = { text: string; path: string };

const record = (page: Page) =>
  page.addInitScript(() => {
    const said: Said[] = ((window as unknown as { __said: Said[] }).__said = []);
    new MutationObserver(() => {
      const text = document.querySelector<HTMLElement>("[data-testid=message]")?.textContent;
      if (text && said.at(-1)?.text !== text) said.push({ text, path: location.pathname });
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });

const said = (page: Page) => page.evaluate(() => (window as unknown as { __said: Said[] }).__said);
const texts = async (page: Page) => (await said(page)).map((s) => s.text);

test("a find says what it gave or that you found something, never its own name, and the moon trip says nothing about the moon", async ({ page }) => {
  await record(page);
  await page.addInitScript(() => {
    if (localStorage.getItem("high-fives") !== null) return;
    localStorage.setItem("high-fives", "24");
    localStorage.setItem("high-fives-seal", (25 * 7919).toString(36));
  });
  await openHome(page);

  await page.getByRole("button", { name: "Clap", exact: true }).click();
  await expect.poll(() => texts(page)).toContain("You got the Clappy Plant");

  await page.evaluate(() => (window as any).__pocket.give("lint"));
  await expect.poll(() => texts(page)).toContain("You found something.");

  await typeSecret(page, "moon");
  await expect.poll(() => texts(page)).toContain("The moon noticed.");
  const home = (await said(page)).length;
  for (let i = 0; i < 4; i++) await page.getByTestId("destination-moon").evaluate((el: HTMLElement) => el.click());
  await expect(page).toHaveURL("/moon", { timeout: 15_000 });
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  await pageTime(page, 3000);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await pageTime(page, 6000);

  const all = await said(page);
  for (const name of ["Clappy Plant", "Pocket Lint", "The Moon", "Moon Key"]) expect(all.map((s) => s.text), name).not.toContain(name);
  expect(all.slice(home).filter((s) => s.path !== "/" || s.text.includes("new way in")), "lines on the moon or after it").toEqual([]);
});

const SIZES = [
  [2560, 1440],
  [1920, 1080],
  [1680, 1050],
  [1440, 900],
  [1366, 768],
  [1280, 800],
  [1024, 768],
  [1024, 1366],
  [820, 1180],
  [768, 1024],
  [600, 960],
  [430, 932],
  [414, 896],
  [393, 852],
  [390, 844],
  [375, 667],
  [360, 800],
] as const;

const FOUND = ["high-five-25", "high-five-100", "high-five-400", "screenshot", "lint", ...["mirror", "facets", "upside", "moons", "lines", "slow", "gravity", "echo", "highlight", "sketch", "squircle", "invert", "gnome", "choir", "commits", "segments", "eclipse", "howdy"].map((w) => `word:${w}`)];

test("a found secret shows what it gave on hover or tap, inside the page at every size", async ({ page }) => {
  await page.addInitScript((found) => {
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["lint"], found, held: null }));
    localStorage.setItem("find-lines", JSON.stringify({ "high-five-25": "You got the Clappy Plant", "word:howdy": "Nice hat." }));
  }, FOUND);
  await openHome(page);
  await page.getByRole("button", { name: "secrets", exact: true }).click();
  const chips = page.getByTestId("secrets-found").locator("li");
  await expect(chips).toHaveCount(FOUND.length);
  const tip = page.getByTestId("secrets-found-for");
  const out = process.env.TIP_SWEEP;
  const rows: string[] = [];
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.mouse.move(0, 0);
    await expect(tip).toHaveCount(0);
    const wide = await chips.first().evaluate((el) => {
      const scroll = el.closest<HTMLElement>(".blurb-scroll")!;
      return scroll.scrollWidth - scroll.clientWidth;
    });
    for (const [which, chip, line] of [
      ["first", chips.first(), "You got the Clappy Plant"],
      ["last", chips.last(), "Nice hat."],
    ] as const) {
      await chip.click();
      await expect(tip, `${width}x${height} ${which}`).toContainText(line);
      await expect(tip).toHaveCSS("visibility", "visible");
      const m = await tip.evaluate((el) => {
        const scroll = el.closest<HTMLElement>(".blurb-scroll")!;
        const t = el.getBoundingClientRect();
        const s = scroll.getBoundingClientRect();
        return { left: t.left - s.left, right: s.right - t.right, top: t.top - s.top, bottom: s.bottom - t.bottom, wide: scroll.scrollWidth - scroll.clientWidth };
      });
      rows.push(`${width}x${height} ${which}: left ${m.left.toFixed(0)} px, right ${m.right.toFixed(0)} px, top ${m.top.toFixed(0)} px, bottom ${m.bottom.toFixed(0)} px`);
      for (const side of ["left", "right", "top", "bottom"] as const) expect(m[side], `${width}x${height} ${which} ${side}`).toBeGreaterThanOrEqual(0);
      expect(m.wide, `${width}x${height} ${which} pushes the page sideways`).toBe(wide);
      if (out) await page.screenshot({ path: `${out}/${width}x${height}-${which}.png` });
    }
  }
  if (out) console.log(rows.join("\n"));
});
