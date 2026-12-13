import { test, expect } from "../support/fixtures";
import { pastVersions } from "../support/site";
import { expectScreenshot, forbidSnapshotUpdates, freezeTime, settle, viewports } from "./stable";

test.beforeAll(({}, testInfo) => forbidSnapshotUpdates(testInfo));

for (const [device, options] of Object.entries(viewports)) {
  test.describe(device, () => {
    test.use(options);

    for (const { route } of pastVersions) {
      test(`${route} on ${device}`, async ({ page }) => {
        await freezeTime(page);
        await page.goto(route);
        await settle(page, async () => {
          await expect(page.locator("#root *").first()).toBeAttached();
        });
        await expect(page.getByRole("button", { name: /^version \d+\.\d+$/ }).or(page.locator("[data-past-wrapper]"))).toBeVisible();
        await page.addStyleTag({ content: "[data-past-wrapper] { visibility: hidden !important; }" });
        await expectScreenshot(page, `${route.slice(1)}-${device}`);
      });
    }
  });
}
