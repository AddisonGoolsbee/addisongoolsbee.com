import type { Page } from "@playwright/test";
import { test, expect } from "./play";

test.describe.configure({ timeout: 300_000 });

const SIZES = [
  { width: 1280, height: 800 },
  { width: 2560, height: 1080 },
  { width: 390, height: 844 },
];

const KEYS = ["key:vault", "key:galaxy", "key:arcade", "key:moon", "moon-key", "spare-key"];

function seed(page: Page) {
  return page.addInitScript(() => {
    if (sessionStorage.getItem("__bowsSeeded")) return;
    sessionStorage.setItem("__bowsSeeded", "1");
    localStorage.clear();
    localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["vault", "galaxy", "arcade", "moon"] }));
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["moon-key", "spare-key"], found: ["moon-key", "spare-key"], held: null }));
  });
}

async function shots(page: Page, name: string, open: () => Promise<void>) {
  for (const s of SIZES) {
    await page.setViewportSize(s);
    await page.waitForTimeout(600);
    if (!(await page.getByTestId("pocket-panel").count())) await open();
    await expect(page.getByTestId("pocket-panel")).toBeVisible();
    for (const k of KEYS) await expect(page.getByTestId(`pocket-item-${k}`)).toBeVisible();
    for (const t of [0, 900, 1800]) {
      await page.waitForTimeout(t ? 900 : 1200);
      await page.screenshot({ path: test.info().outputPath(`${name}-${s.width}x${s.height}-${t}.png`) });
    }
  }
}

test("every key shows its bow in the pocket on a page and in a world", async ({ page, play }) => {
  await seed(page);
  await page.goto("/");
  await expect(page.getByTestId("pocket-pouch")).toBeVisible({ timeout: 30_000 });
  await shots(page, "bows-home", () => play.clickIn("pocket-pouch"));
  await page.keyboard.press("Escape");
  await page.setViewportSize(SIZES[0]);
  await page.goto("/moon");
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await page.keyboard.press("KeyA");
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
  await play.capture();
  await shots(page, "bows-moon", () => page.keyboard.press("KeyI"));
});
