import { test, expect, readProbe } from "../support/fixtures";
import { DEFAULT_NAME, changelog, expectPortrait, nameEl, navButton, openHome, portraits, typeSecret } from "../support/site";

const emojiDrawn = async (page: import("@playwright/test").Page) => (await readProbe(page)).canvasText;

for (const spelling of ["bicycle man", "BICYCLE MAN", "bicycleman"]) {
  test(`typing '${spelling}' unlocks emoji particles`, async ({ page }) => {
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
  await expectPortrait(page, "/images/sandwich.webp");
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

  const drawsBefore = await page.evaluate(() => window.__probe.arcs);
  await expect.poll(() => page.evaluate(() => window.__probe.arcs)).toBeGreaterThan(drawsBefore + 50);
});
