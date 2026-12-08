import { test, expect } from "../support/fixtures";
import { blurb, expectPortrait, nameEl, openHome } from "../support/site";

test("printing turns Addison into a printer with a printer resume", async ({ page, request }) => {
  await openHome(page);
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await expect(nameEl(page)).toHaveText("Printer");
  await expectPortrait(page, "/images/printer.png");
  await expect(blurb(page).locator('a[href="printer.pdf"]')).toHaveCount(1);
  await expect(blurb(page).locator('a[href="resume.pdf"]')).toHaveCount(0);
  const pdf = await request.get("/printer.pdf");
  expect(pdf.ok()).toBe(true);
  expect(pdf.headers()["content-type"]).toContain("pdf");
});

test("printing from sandwich mode still shows the default blurb", async ({ page }) => {
  await openHome(page);
  await nameEl(page).click();
  await expect(nameEl(page)).toHaveText("Sandwich");
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await expect(nameEl(page)).toHaveText("Printer");
  await expect(blurb(page)).toContainText("Hey there! I'm an Amazon software engineer");
});
