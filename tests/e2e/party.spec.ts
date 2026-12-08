import { test, expect } from "../support/fixtures";
import { BLURB_OPENING, blurb, navButton, openHome } from "../support/site";

test("party mode fills the screen, hides the blurb and turns off again", async ({ page }) => {
  await openHome(page);
  const party = page.getByTestId("party-container");
  const confettiCanvases = () => page.evaluate(() => document.querySelectorAll("canvas").length);
  const canvasesBefore = await confettiCanvases();
  await expect(party).toHaveCount(0);

  await navButton(page, "party").click();
  await expect(party).toBeAttached();
  await expect.poll(() => party.locator("div").count()).toBeGreaterThan(100);
  await expect.poll(confettiCanvases).toBeGreaterThan(canvasesBefore);
  await expect(blurb(page)).toBeHidden();

  await navButton(page, "party").click();
  await expect(party).toHaveCount(0);
  await expect(blurb(page)).toBeVisible();
  await expect(blurb(page).getByText(BLURB_OPENING, { exact: false })).toBeVisible();
});
