import { test, expect } from "../support/fixtures";
import { openHome, secretMessage } from "../support/site";
import type { Page } from "@playwright/test";

const highFive = (page: Page) => page.getByRole("button", { name: "Clap", exact: true });
const fired = (page: Page) => page.evaluate(() => (window as any).__sfx.fired as string[]);
const heard = async (page: Page, id: string) => (await fired(page)).filter((s) => s === id).length;
const RUNGS = [25, 100, 400, 1600, 6400, 25_600].map((n) => `high-five-${n}`);
const from = (page: Page, n: number, items: string[] = []) =>
  page.addInitScript(
    ([n, items, rungs]) => {
      if (localStorage.getItem("high-fives") !== null) return;
      localStorage.setItem("high-fives", String(n));
      localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
      if (items.length) localStorage.setItem("pocket", JSON.stringify({ v: 1, items, found: [...items, ...rungs], held: null }));
    },
    [n, items, RUNGS] as const,
  );

test("25,600 puts an arrow beside Clap that steps through fifty skins, and a press uses the one picked", async ({ page }) => {
  await from(page, 25_599);
  await openHome(page);
  const next = page.getByTestId("clap-skin-next");
  await expect(next).toHaveCount(0);
  await highFive(page).click();
  await expect(secretMessage(page).filter({ hasText: "Clap Skins" })).toHaveText("You got Clap Skins");
  await expect(next).toHaveAttribute("data-skin", "confetti");
  await expect(page.getByTestId("clap-skins")).toHaveCount(0);
  await page.getByTestId("auto-clapper").click();

  await next.click();
  await expect(next).toHaveAttribute("data-skin", "sparks");
  await expect(page.getByTestId("clap-skin-name")).toHaveText("Sparks 2/50");
  await expect(page.getByTestId("clap-skin-name")).not.toHaveClass(/opacity-0/);
  await expect.poll(() => heard(page, "clap.sparks")).toBe(1);
  await expect(page.getByTestId("clap-skin-burst")).toHaveAttribute("data-effect", "sparks");
  await expect(page.getByTestId("clap-skin-name")).toHaveClass(/opacity-0/, { timeout: 4000 });

  await next.click();
  await next.click();
  await expect(next).toHaveAttribute("data-skin", "stars");
  await next.press("ArrowLeft");
  await expect(next).toHaveAttribute("data-skin", "petals");
  await expect(next).toHaveAccessibleName("Next clap skin, now Petals, 3 of 50");

  await page.reload();
  await expect(next).toHaveAttribute("data-skin", "petals");
  await page.waitForTimeout(150);
  const before = await heard(page, "clap.petals");
  await highFive(page).click();
  await expect.poll(() => heard(page, "clap.petals")).toBeGreaterThan(before);
  expect(await fired(page)).not.toContain("/sounds/clap.mp3");
  const burst = page.getByTestId("clap-skin-burst");
  await expect(burst).toHaveAttribute("data-effect", "petals");
  await expect.poll(async () => Number(await burst.getAttribute("data-pieces"))).toBeGreaterThan(0);
});

test("owned Quiet Mittens are on without holding them: mitten cursors, a soft clap that counts ten, and a switch to take them off", async ({ page }) => {
  await from(page, 30_000, ["quiet-power-mittens"]);
  await openHome(page, "/", null);
  const mittens = page.getByTestId("mittens-toggle");
  await expect(mittens).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("style[data-mitten-cursors]")).toHaveCount(1);
  await highFive(page).hover();
  const dressed = page.locator('[data-high-five][data-mitten-cursor="pointer"], [data-high-five] [data-mitten-cursor="pointer"]');
  await expect(dressed).toHaveCount(1);
  expect(await dressed.evaluate((el) => getComputedStyle(el).cursor)).toMatch(/^url\("data:image\/svg\+xml,.*"\) 17 3, pointer$/);
  await page.getByText(/global claps$/).hover();
  await expect(page.getByText(/global claps$/)).toHaveAttribute("data-mitten-cursor", "default");

  await highFive(page).click();
  await expect(page.getByTestId("my-high-fives")).toContainText("30,010 yours ×10");
  await expect.poll(() => heard(page, "clap.confetti.soft")).toBe(1);
  expect(await heard(page, "/sounds/clap.mp3")).toBe(0);

  await mittens.click();
  await expect(mittens).toHaveAttribute("aria-checked", "false");
  await expect(page.locator("style[data-mitten-cursors]")).toHaveCount(0);
  await expect(page.locator("[data-mitten-cursor]")).toHaveCount(0);
  await highFive(page).click();
  await expect(page.getByTestId("my-high-fives")).toContainText("30,011 yours");
  await expect.poll(() => heard(page, "/sounds/clap.mp3")).toBeGreaterThan(0);

  await page.reload();
  await expect(mittens).toHaveAttribute("aria-checked", "false");
  await mittens.click();
  await expect(mittens).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("style[data-mitten-cursors]")).toHaveCount(1);
});
