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

test("the typed letters float alone, mostly see-through, with no card, panel or border behind them", async ({ page }) => {
  await openHome(page);
  await typeSecret(page, "qq");
  await expect(typed(page)).toHaveText("qq");
  await expect.poll(() => typed(page).evaluate((el) => Number(getComputedStyle(el).opacity))).toBeCloseTo(0.25, 2);
  const surfaces = await typed(page).evaluate((el) => {
    const out: string[] = [];
    for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.backgroundColor !== "rgba(0, 0, 0, 0)" || s.backgroundImage !== "none") out.push(`background on ${n.className}`);
      if (parseFloat(s.borderTopWidth) || parseFloat(s.borderLeftWidth)) out.push(`border on ${n.className}`);
      if (s.boxShadow !== "none") out.push(`shadow on ${n.className}`);
    }
    return out;
  });
  expect(surfaces).toEqual([]);
});

for (const [w, h] of [
  [1280, 800],
  [2560, 1080],
  [390, 844],
]) {
  test(`the typed letters sit at the middle of the card's height at ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await openHome(page);
    await typeSecret(page, "qq");
    await expect(typed(page)).toHaveText("qq");
    const card = (await page.getByTestId("blurb").boundingBox())!;
    const text = (await typed(page).boundingBox())!;
    const mid = (Math.max(0, card.y) + Math.min(h, card.y + card.height)) / 2;
    expect(Math.abs(text.y + text.height / 2 - mid)).toBeLessThan(2);
  });
}

test("a key typed while the text fades starts a fresh word", async ({ page }) => {
  await openHome(page);
  await page.clock.install();
  await typeSecret(page, "qq");
  await page.clock.runFor(1_100);
  await page.keyboard.type("x");
  await expect(typed(page)).toHaveText("x");
});

test("after a word is heard, the next key shows only what comes after it", async ({ page }) => {
  await openHome(page);
  await typeSecret(page, "moon");
  await expect(page.getByTestId("secret-unlock-pulse")).toBeAttached();
  await page.keyboard.type("zq");
  await expect(typed(page)).toHaveText("zq");
});

test("off the home page typing shows nothing", async ({ page }) => {
  await page.goto("/projects");
  await page.waitForTimeout(1_500);
  await page.keyboard.type("abc");
  await page.waitForTimeout(300);
  await expect(typed(page)).toHaveCount(0);
});

test("page keys still scroll the secrets card", async ({ page }) => {
  await openHome(page);
  await page.getByRole("button", { name: "secrets", exact: true }).click();
  const box = page.locator(".blurb-scroll");
  const b = (await box.boundingBox())!;
  await page.mouse.click(b.x + b.width - 8, b.y + b.height - 8);
  await page.keyboard.press("PageDown");
  await expect.poll(() => box.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
});
