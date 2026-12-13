import { test, expect } from "../support/fixtures";
import { DEFAULT_NAME, blurb, expectPortrait, SANDWICH_PORTRAIT, nameEl, openHome, portraits } from "../support/site";

test("clicking the name toggles sandwich mode", async ({ page }) => {
  await openHome(page);
  await nameEl(page).click();
  await expect(nameEl(page)).toHaveText("Sandwich");
  await expectPortrait(page, SANDWICH_PORTRAIT);
  await expect(blurb(page)).toContainText("I'm a sandwich");

  await nameEl(page).click();
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
  await expectPortrait(page, "/images/profile.webp");
  await expect(blurb(page)).toContainText("Howdy! I'm an Amazon software engineer");
});

test("his bio steps aside while the sandwich talks", async ({ page }) => {
  await openHome(page);
  await expect(blurb(page)).toContainText("When I'm not coding");
  await nameEl(page).click();
  await expect(blurb(page)).toContainText("I'm a sandwich");
  await expect(blurb(page)).not.toContainText("When I'm not coding");
  await nameEl(page).click();
  await expect(blurb(page)).toContainText("When I'm not coding");
});

test("the sandwich is never blown up past twice its size", async ({ page }) => {
  await openHome(page);
  await nameEl(page).click();
  await expectPortrait(page, SANDWICH_PORTRAIT);
  expect(await portraits(page).first().evaluate((el) => el.getBoundingClientRect().width)).toBeLessThanOrEqual(440);
});

test("the name gives nothing away on hover", async ({ page }) => {
  await openHome(page);
  const before = await nameEl(page).evaluate((el) => [getComputedStyle(el).cursor, getComputedStyle(el).transform]);
  await nameEl(page).hover();
  await page.waitForTimeout(400);
  expect(await nameEl(page).evaluate((el) => [getComputedStyle(el).cursor, getComputedStyle(el).transform])).toEqual(before);
  expect(before[0]).not.toBe("pointer");
});

test("each sandwich is picked from the deck, never the same one twice running", async ({ page }) => {
  test.setTimeout(60_000);
  await openHome(page);
  const seen: string[] = [];
  for (let i = 0; i < 3; i++) {
    await nameEl(page).click();
    await expectPortrait(page, SANDWICH_PORTRAIT);
    seen.push((await portraits(page).first().getAttribute("src"))!);
    await nameEl(page).click();
    await expectPortrait(page, "/images/profile.webp");
  }
  for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
});

test("the moon stays put when the portrait becomes a sandwich and back", async ({ page }) => {
  await openHome(page);
  const at = () =>
    page.getByTestId("moon").evaluate((el) => {
      const r = el.getBoundingClientRect();
      return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)];
    });
  const settled = async () => {
    const a = await at();
    await page.waitForTimeout(400);
    return JSON.stringify(a) === JSON.stringify(await at());
  };
  await expect.poll(settled).toBe(true);
  const home = await at();
  await nameEl(page).click();
  await expectPortrait(page, SANDWICH_PORTRAIT);
  await expect.poll(settled).toBe(true);
  expect(await at()).toEqual(home);
  await nameEl(page).click();
  await expectPortrait(page, "/images/profile.webp");
  await expect.poll(settled).toBe(true);
  expect(await at()).toEqual(home);
});

test("sandwich mode swaps every recursive copy", async ({ page }) => {
  await openHome(page, "/?recursion=2");
  await nameEl(page).click();
  await expect(nameEl(page)).toHaveText("Sandwich");
  await expect(portraits(page)).toHaveCount(3);
  await expectPortrait(page, SANDWICH_PORTRAIT);
  const src = await portraits(page).first().getAttribute("src");
  expect(src).toMatch(SANDWICH_PORTRAIT);
  for (const img of await portraits(page).all()) {
    await expect(img).toHaveAttribute("src", src!);
  }
});
