import { test, expect } from "../support/fixtures";
import { changelog, liveChangelogCard, navButton, openHome, portraits } from "../support/site";

for (const [query, copies] of [
  ["", 1],
  ["?recursion=0", 1],
  ["?recursion=3", 4],
  ["?recursion=10", 11],
  ["?recursion=50", 11],
  ["?recursion=-2", 1],
] as const) {
  test(`/${query} stacks ${copies} portrait${copies > 1 ? "s" : ""}`, async ({ page }) => {
    await openHome(page, `/${query}`, copies === 11 ? null : undefined);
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

test("recursion stops at ten levels", async ({ page }) => {
  await openHome(page, "/?recursion=10", null);
  await navButton(page, "changelog").click();
  await Promise.all([
    page.waitForEvent("load"),
    liveChangelogCard(page).click(),
  ]);
  await expect(page).toHaveURL("/?recursion=10");
  await expect(portraits(page)).toHaveCount(11);
});
