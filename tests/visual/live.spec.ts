import { test, expect } from "../support/fixtures";
import { expectScreenshot, freezeTime, settle, viewports } from "./stable";

for (const [device, options] of Object.entries(viewports)) {
  test.describe(device, () => {
    test.use(options);

    test(`home on ${device}`, async ({ page }) => {
      await freezeTime(page);
      await page.goto("/");
      await settle(page, async () => {
        await expect(page.getByTestId("name")).toBeVisible();
        await expect(page.getByText("1,234 global high fives")).toBeVisible();
      });
      await expectScreenshot(page, `home-${device}`);
    });
  });
}
