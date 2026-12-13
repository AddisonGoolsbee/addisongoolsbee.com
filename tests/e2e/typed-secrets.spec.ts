import { test, expect } from "../support/fixtures";
import { DEFAULT_NAME, changelog, expectPortrait, SANDWICH_PORTRAIT, nameEl, navButton, openHome, portraits, typeSecret } from "../support/site";

const emojiDrawn = (page: import("@playwright/test").Page) =>
  page.evaluate(() => [...new Set([...document.querySelectorAll("[data-testid=starfield] .star[data-sprite]")].map((e) => e.textContent ?? ""))]);

for (const spelling of ["bicycle man", "BICYCLE MAN", "bicycleman"]) {
  test(`typing '${spelling}' turns the stars into emoji`, async ({ page }) => {
    await openHome(page);
    expect(await emojiDrawn(page)).toEqual([]);
    await typeSecret(page, spelling);
    await expect(page.getByTestId("secret-unlock-pulse")).toBeAttached();
    await expect.poll(() => emojiDrawn(page)).toHaveLength(1);
    expect((await emojiDrawn(page))[0].trim()).not.toBe("");
    await expect(page.getByTestId("secret-typing-text")).toHaveCount(0, { timeout: 2_000 });
  });
}

test("typing 'reset' restores the default state", async ({ page }) => {
  await openHome(page, "/?recursion=2#somewhere");
  await typeSecret(page, "bicycle man");
  await expect.poll(() => emojiDrawn(page)).toHaveLength(1);
  await nameEl(page).click();
  await expect(nameEl(page)).toHaveText("Sandwich");
  await expectPortrait(page, SANDWICH_PORTRAIT);
  await navButton(page, "party").click();
  await expect(page.getByTestId("party-container")).toBeAttached();
  await page.evaluate(() => {
    document.title = "changed";
  });
  await page.getByText("past versions of the site", { exact: true }).click({ force: true });
  await expect(changelog(page)).toBeVisible();

  await typeSecret(page, "reset");
  await expect(page.getByTestId("party-container")).toHaveCount(0);
  await expect(changelog(page)).toHaveCount(0);
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
  await expectPortrait(page, "/images/profile.webp");
  await expect(portraits(page)).toHaveCount(1);
  await expect(page).toHaveTitle(DEFAULT_NAME);
  expect(new URL(page.url()).hash).toBe("");

  await expect(page.getByTestId("planet-ring")).toHaveCount(0);
  await expect(page.getByTestId("pocket")).toHaveCount(0);
  expect(await page.evaluate(() => [localStorage.getItem("keys"), localStorage.getItem("pocket") ?? "", sessionStorage.length])).toEqual([null, expect.not.stringContaining("word:"), 0]);

  const drawsBefore = await page.evaluate(() => window.__probe.arcs);
  await expect.poll(() => page.evaluate(() => window.__probe.arcs)).toBeGreaterThan(drawsBefore + 50);
});

test("reset sends a thrown moon home", async ({ page }) => {
  await openHome(page);
  const moon = page.getByTestId("moon");
  const center = async () => {
    const b = (await moon.boundingBox())!;
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const settled = async () => {
    const a = await center();
    await page.waitForTimeout(400);
    return JSON.stringify(a) === JSON.stringify(await center());
  };
  await expect.poll(settled).toBe(true);
  const home = await center();
  await page.mouse.move(home.x, home.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(home.x - i * 40, home.y + i * 10);
  await page.mouse.up();
  await expect.poll(async () => Math.hypot((await center()).x - home.x, (await center()).y - home.y)).toBeGreaterThan(100);
  await typeSecret(page, "reset");
  await expect(page.getByTestId("secret-unlock-pulse")).toBeAttached();
  await expect.poll(async () => Math.hypot((await center()).x - home.x, (await center()).y - home.y), { timeout: 15_000 }).toBeLessThan(3);
});
