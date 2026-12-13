import { test, expect } from "../support/fixtures";
import { changelog, liveChangelogCard, navButton, openHome, portraits } from "../support/site";

for (const [query, copies] of [
  ["", 1],
  ["?recursion=0", 1],
  ["?recursion=3", 4],
  ["?recursion=10", 11],
  ["?recursion=100", 101],
  ["?recursion=500", 101],
  ["?recursion=-2", 1],
] as const) {
  test(`/${query} stacks ${copies} portrait${copies > 1 ? "s" : ""}`, async ({ page }) => {
    await openHome(page, `/${query}`, copies === 101 ? null : undefined);
    await expect(portraits(page)).toHaveCount(copies);
  });
}

test("clicking the current version's card recurses one level deeper", async ({ page }) => {
  await openHome(page);
  for (const level of [1, 2]) {
    await navButton(page, "changelog").click();
    await Promise.all([
      page.waitForURL(`/?recursion=${level}`),
      liveChangelogCard(page).click(),
    ]);
    await expect(portraits(page)).toHaveCount(level + 1);
    await expect(changelog(page)).toHaveCount(0);
  }
});

test("recursion stops at a hundred levels", async ({ page }) => {
  await openHome(page, "/?recursion=100", null);
  await navButton(page, "changelog").click();
  await Promise.all([
    page.waitForEvent("load"),
    liveChangelogCard(page).click(),
  ]);
  await expect(page).toHaveURL("/?recursion=100");
  await expect(portraits(page)).toHaveCount(101);
});

test("recursion survives a trip to another page and back", async ({ page }) => {
  await openHome(page, "/?recursion=3");
  await page.goto("/projects");
  await page.goto("/");
  await expect(portraits(page)).toHaveCount(4);
  await expect(page).toHaveURL("/?recursion=3");
});

test("a deep stack stays inside the frame", async ({ page }) => {
  await openHome(page, "/?recursion=100", null);
  await expect(page.locator('img[alt="Addison"][data-settled]')).toHaveCount(101, { timeout: 15_000 });
  const last = await portraits(page).last().boundingBox();
  const first = await portraits(page).first().boundingBox();
  expect(last!.x - first!.x).toBeLessThanOrEqual(410);
  expect(first!.y - last!.y).toBeLessThanOrEqual(410);
});

test("a deep stack settles once every copy has slid in", async ({ page }) => {
  await openHome(page, "/?recursion=100", null);
  await expect(page.locator('img[alt="Addison"][data-settled]')).toHaveCount(101, { timeout: 15_000 });
});

test("a portrait swap waits for the back copy to leave", async ({ page }) => {
  await openHome(page, "/?recursion=10");
  await expect(page.locator('img[alt="Addison"][data-settled]')).toHaveCount(11);
  await page.evaluate(() => {
    const last = [...document.querySelectorAll('img[alt="Addison"]')].at(-1)!;
    new MutationObserver(() => ((window as any).__leftAt ??= getComputedStyle(last).opacity)).observe(last, { attributeFilter: ["src"] });
  });
  await page.getByTestId("name").click();
  await expect.poll(() => page.evaluate(() => (window as any).__leftAt)).toBe("0");
});
