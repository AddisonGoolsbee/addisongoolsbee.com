import { test, expect } from "../support/fixtures";
import { BLURB_OPENING, blurb, nameEl, navButton, openHome } from "../support/site";

test("the hidden secrets tab swaps the blurb for the secrets guide and back", async ({ page }) => {
  await openHome(page);
  const tab = navButton(page, "secrets");
  await expect(tab).toBeVisible();
  await tab.click();
  await expect(blurb(page)).toContainText("Nice job finding this!");
  await expect(blurb(page)).toContainText("try typing 'bicycle man'");
  await expect(blurb(page)).toContainText("Put the site back to normal with 'normalize'. Your finds stay put.");
  await expect(blurb(page).getByText("Secrets", { exact: true })).toBeVisible();
  await expect(blurb(page).getByText("garbfpamfrlms")).toBeAttached();
  await expect(nameEl(page)).toHaveCount(0);

  await tab.click();
  await expect(blurb(page)).toContainText(BLURB_OPENING);
  await expect(blurb(page)).not.toContainText("Nice job finding this!");
});

const inkHidden = (page: import("@playwright/test").Page) => () =>
  navButton(page, "secrets").evaluate((el) => {
    const style = getComputedStyle(el);
    return style.opacity === "0" || style.visibility === "hidden" || /rgba\(.*,\s*0\)$/.test(style.color);
  });

for (const access of ["none", "all"] as const) {
  test.describe(`with ${access} of the words found`, () => {
    test.use({ access });

    test("the secrets tab is there but its label is invisible until it is open", async ({ page }) => {
      await openHome(page);
      expect(await inkHidden(page)()).toBe(true);
      await navButton(page, "secrets").click();
      await expect.poll(inkHidden(page)).toBe(false);
      await navButton(page, "secrets").click();
      await expect.poll(inkHidden(page)).toBe(true);
    });
  });
}

test("changing the name leaves the secrets tab", async ({ page }) => {
  await openHome(page);
  await navButton(page, "secrets").click();
  await expect(blurb(page)).toContainText("Nice job finding this!");
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await expect(nameEl(page)).toHaveText("Printer");
  await expect(blurb(page)).not.toContainText("Nice job finding this!");
});
