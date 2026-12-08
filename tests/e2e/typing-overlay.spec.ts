import { test, expect } from "../support/fixtures";
import { openHome, typeSecret } from "../support/site";

const typed = (page: import("@playwright/test").Page) => page.getByTestId("secret-typing-text");

test("typing anywhere shows the typed text in lowercase", async ({ page }) => {
  await openHome(page);
  await expect(typed(page)).toHaveCount(0);
  await typeSecret(page, "Hi There");
  await expect(typed(page)).toHaveText("hi there");
});

test("backspace deletes and escape or enter clear", async ({ page }) => {
  await openHome(page);
  await typeSecret(page, "abc");
  await page.keyboard.press("Backspace");
  await expect(typed(page)).toHaveText("ab");
  await page.keyboard.press("Escape");
  await expect(typed(page)).toHaveCount(0);
  await typeSecret(page, "xyz");
  await expect(typed(page)).toHaveText("xyz");
  await page.keyboard.press("Enter");
  await expect(typed(page)).toHaveCount(0);
});

test("the typed text fades away after a pause", async ({ page }) => {
  await openHome(page);
  await typeSecret(page, "qq");
  await expect(typed(page)).toBeVisible();
  await expect(typed(page)).toHaveCount(0, { timeout: 3_000 });
});

test("a leading space is ignored", async ({ page }) => {
  await openHome(page);
  await page.keyboard.press("Space");
  await expect(typed(page)).toHaveCount(0);
  await typeSecret(page, "a b");
  await expect(typed(page)).toHaveText("a b");
});

test("shortcuts with ctrl or meta are not captured", async ({ page }) => {
  await openHome(page);
  await page.keyboard.press("Control+k");
  await page.keyboard.press("Meta+k");
  await expect(typed(page)).toHaveCount(0);
});

test("typing in a text field is not captured", async ({ page }) => {
  await openHome(page);
  await page.evaluate(() => {
    const input = document.createElement("input");
    input.setAttribute("aria-label", "scratch field");
    document.body.appendChild(input);
  });
  await page.getByLabel("scratch field").fill("");
  await page.getByLabel("scratch field").pressSequentially("hello");
  await expect(page.getByLabel("scratch field")).toHaveValue("hello");
  await expect(typed(page)).toHaveCount(0);
});

test("a non-secret word does not unlock anything", async ({ page }) => {
  await openHome(page);
  await typeSecret(page, "definitelynotasecret");
  await expect(typed(page)).toHaveText("definitelynotasecret");
  await expect(page.getByTestId("secret-unlock-pulse")).toHaveCount(0);
});
