import { test, expect } from "../support/fixtures";
import { BLURB_OPENING, blurb, nameEl, navButton, openHome, typeSecret } from "../support/site";

test("the hidden secrets tab swaps the blurb for the secrets guide and back", async ({ page }) => {
  await openHome(page);
  const tab = navButton(page, "secrets");
  await expect(tab).toBeVisible();
  await tab.click();
  await expect(blurb(page)).toContainText("Nice job finding this!");
  await expect(blurb(page)).toContainText("try typing 'bicycle man'");
  await expect(blurb(page)).toContainText("Put the site back to normal with 'tidy'. Your finds stay put.");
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

test("the moon hint says plainly what to do, and words that leave the card alone keep the secrets page open", async ({ page }) => {
  await openHome(page);
  await navButton(page, "secrets").click();
  await expect(blurb(page)).toContainText("Type the name of the thing above my head, then give it a few clicks.");
  for (const word of ["bicycle man", "moon"]) {
    await page.evaluate(() => {
      const w = window as unknown as { __pulsed?: boolean };
      w.__pulsed = false;
      const seen = new MutationObserver(() => {
        if (!document.querySelector("[data-testid=secret-unlock-pulse]")) return;
        w.__pulsed = true;
        seen.disconnect();
      });
      seen.observe(document.body, { childList: true, subtree: true });
    });
    await typeSecret(page, word);
    await page.waitForFunction(() => (window as unknown as { __pulsed?: boolean }).__pulsed);
    await expect(page.getByTestId("secret-typing-text")).toHaveCount(0, { timeout: 3_000 });
    await expect(blurb(page)).toContainText("Nice job finding this!");
  }
});

for (const chord of ["PrintScreen", "Meta+Shift+Digit4"])
  test(`pressing ${chord} finds Say Cheese`, async ({ page }) => {
    await openHome(page);
    await page.keyboard.press(chord);
    await expect(page.getByRole("status").filter({ hasText: "Say cheese. I saw that." })).toBeVisible();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("pocket") ?? "{}").found ?? [])).toContain("screenshot");
  });
