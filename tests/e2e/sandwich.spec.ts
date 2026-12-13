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

const drawn = (page: import("@playwright/test").Page) =>
  portraits(page)
    .first()
    .evaluate((img: HTMLImageElement) => {
      const r = img.getBoundingClientRect();
      const k = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight);
      const w = img.naturalWidth * k;
      const h = img.naturalHeight * k;
      const frame = img.parentElement!.parentElement!.getBoundingClientRect();
      return { area: w * h, gap: frame.bottom - (r.bottom - (r.height - h) / 2), frameH: frame.height };
    });

test("the sandwich takes up about as much room as the portrait and floats a little off the bottom", async ({ page }) => {
  await openHome(page);
  await expect(portraits(page).first()).toHaveAttribute("data-settled", "");
  const face = await drawn(page);
  await nameEl(page).click();
  await expectPortrait(page, SANDWICH_PORTRAIT);
  await expect(portraits(page).first()).toHaveAttribute("style", /width: \d/);
  await expect(portraits(page).first()).toHaveAttribute("data-settled", "");
  const lunch = await drawn(page);
  expect(lunch.area / face.area).toBeGreaterThan(0.7);
  expect(lunch.area / face.area).toBeLessThan(1.05);
  expect(lunch.gap).toBeGreaterThan(face.gap + lunch.frameH * 0.025);
});

test("the name shows a pointer and nothing else changes on hover", async ({ page }) => {
  await openHome(page);
  const before = await nameEl(page).evaluate((el) => [getComputedStyle(el).cursor, getComputedStyle(el).transform, getComputedStyle(el).color]);
  await nameEl(page).hover();
  await page.waitForTimeout(400);
  expect(await nameEl(page).evaluate((el) => [getComputedStyle(el).cursor, getComputedStyle(el).transform, getComputedStyle(el).color])).toEqual(before);
  expect(before[0]).toBe("pointer");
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
