import { test, expect } from "../support/fixtures";
import { blurb, navButton, openHome } from "../support/site";

const hint = /triple tap me/;

test("a mouse and keyboard never see the phone hint, even in a phone-sized window", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openHome(page);
  await navButton(page, "secrets").click();
  await expect(blurb(page).getByText("Nice job finding this!")).toBeVisible();
  await expect(blurb(page).getByText(hint)).toBeHidden();
});

test.describe("on a touch phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("the secrets page says to triple tap", async ({ page }) => {
    await openHome(page);
    await navButton(page, "secrets").tap();
    await expect(blurb(page).getByText(hint)).toBeVisible();
  });
});
