import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { backToMachine, openSecrets, tapSwitch, unlockMachine } from "../support/machine";

async function flipTen(page: Page, touch: boolean) {
  const sw = page.getByTestId("machine-switch");
  const machine = page.getByTestId("page-machine");
  const note = page.getByTestId("machine-note");
  const hint = page.getByTestId("machine-hint");
  const start = Number(await machine.getAttribute("data-flips"));
  for (let i = 1; i <= 10; i++) {
    await expect(sw).toHaveAttribute("aria-checked", "false");
    await tapSwitch(page, touch);
    await expect(machine).toHaveAttribute("data-flips", String(start + i));
    await expect(sw).toHaveAttribute("aria-checked", "false");
    if (i < 3) {
      await expect(note).toBeHidden();
      await expect(hint).toBeVisible();
    } else await expect(note).toBeVisible();
  }
}

test("the useless machine sits in the secrets page, flips itself off ten times in a row, and shows its note from the third flip on, after a reload too", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await unlockMachine(page, false);
  await backToMachine(page, false);
  await flipTen(page, false);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __sfx: { fired: string[] } }).__sfx.fired)).toContain("machine.off");
  await page.reload();
  await openSecrets(page, false);
  await expect(page.getByTestId("machine-word")).not.toBeEmpty();
  await expect(page.getByTestId("machine-hint")).toBeHidden();
});

test.describe("on a touch phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("ten taps on the machine flip it on and the arm flips it back each time", async ({ page }) => {
    test.setTimeout(60_000);
    await unlockMachine(page, true);
    await backToMachine(page, true);
    await flipTen(page, true);
  });
});
