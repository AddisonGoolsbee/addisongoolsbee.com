import { test, expect } from "../support/fixtures";
import { DEFAULT_NAME, blurb, expectPortrait, nameEl, openHome, portraits } from "../support/site";

test("clicking the name toggles sandwich mode", async ({ page }) => {
  await openHome(page);
  await nameEl(page).click();
  await expect(nameEl(page)).toHaveText("Sandwich");
  await expectPortrait(page, "/images/sandwich.webp");
  await expect(blurb(page)).toContainText("Hey there! I'm an Amazon software engineer");

  await nameEl(page).click();
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
  await expectPortrait(page, "/images/profile.webp");
});

test("sandwich mode swaps every recursive copy", async ({ page }) => {
  await openHome(page, "/?recursion=2");
  await nameEl(page).click();
  await expect(nameEl(page)).toHaveText("Sandwich");
  await expect(portraits(page)).toHaveCount(3);
  for (const img of await portraits(page).all()) {
    await expect(img).toHaveAttribute("src", "/images/sandwich.webp");
  }
});
