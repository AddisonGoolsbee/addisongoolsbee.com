import { test, expect } from "../support/fixtures";
import { blurb, changelog, nameEl, navButton, openHome, portraits, waitForEntrance } from "../support/site";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("stacks the blurb above the portrait without horizontal overflow", async ({ page }) => {
  await openHome(page);
  await expect(blurb(page)).toBeVisible();
  await expect
    .poll(async () => {
      const blurbBox = (await blurb(page).boundingBox())!;
      const portraitBox = (await portraits(page).first().boundingBox())!;
      return Math.round(blurbBox.y + blurbBox.height - portraitBox.y);
    })
    .toBeLessThanOrEqual(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  for (const name of ["party", "changelog"]) await expect(navButton(page, name)).toBeInViewport();
  for (const href of ["https://www.linkedin.com/in/addisongoolsbee", "https://github.com/addisongoolsbee", "resume.pdf"]) {
    await expect(blurb(page).locator(`a[href="${href}"]`)).toBeInViewport();
  }
});

test("puts the name on its own line below 'My name is'", async ({ page }) => {
  await openHome(page);
  await waitForEntrance(page);
  const intro = (await page.getByText("My name is").boundingBox())!;
  const name = (await nameEl(page).boundingBox())!;
  expect(name.y).toBeGreaterThan(intro.y + 5);
});

test("the changelog fits on a phone", async ({ page }) => {
  await openHome(page);
  await navButton(page, "changelog").tap();
  await expect(changelog(page)).toBeInViewport({ ratio: 0.8 });
  await changelog(page).getByTestId("changelog-close").tap();
  await expect(changelog(page)).toHaveCount(0);
});

test("triple tapping the portrait opens a secret field that unlocks secrets", async ({ page }) => {
  await openHome(page);
  await waitForEntrance(page);
  const box = (await portraits(page).first().boundingBox())!;
  const x = box.x + box.width / 2;
  const y = (Math.max(box.y, 0) + Math.min(box.y + box.height, page.viewportSize()!.height)) / 2;
  for (let i = 0; i < 3; i++) await page.touchscreen.tap(x, y);
  const field = page.getByPlaceholder("Type secret here...");
  await expect(field).toBeVisible();
  await expect(field).toBeFocused();
  await field.fill("Bicycle Man");
  await expect(page.getByTestId("secret-typing-text")).toHaveText("Bicycle Man");
  await expect(page.getByTestId("secret-unlock-pulse")).toBeAttached();
  await expect(page.locator("[data-testid=starfield] .star[data-sprite]").first()).not.toBeEmpty();
  await field.press("Enter");
  await expect(field).toHaveValue("");
  await page.getByTestId("blurb").tap();
  await expect(field).toBeHidden();
});

test("three slow taps still open the field", async ({ page }) => {
  await openHome(page);
  await waitForEntrance(page);
  const box = (await portraits(page).first().boundingBox())!;
  const x = box.x + box.width / 2;
  const y = (Math.max(box.y, 0) + Math.min(box.y + box.height, page.viewportSize()!.height)) / 2;
  const field = page.getByPlaceholder("Type secret here...");
  await expect(field).toBeHidden();
  const taps = async () => {
    for (let i = 0; i < 3; i++) {
      await page.touchscreen.tap(x, y);
      await page.waitForTimeout(250);
    }
  };
  await taps();
  await expect(field).toBeVisible();
  await expect(field).toBeFocused();
});
