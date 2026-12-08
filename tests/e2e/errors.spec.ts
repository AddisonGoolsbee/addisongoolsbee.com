import { test, expect } from "../support/fixtures";
import { pastVersions } from "../support/site";

for (const route of ["/", ...pastVersions.map((v) => v.route)]) {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    test(`${route} at ${viewport.width}px loads without errors`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      await expect(page.locator("#root *").first()).toBeAttached();
    });
  }
}
