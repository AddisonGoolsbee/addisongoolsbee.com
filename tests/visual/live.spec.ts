import { test, expect } from "../support/fixtures";
import { expectScreenshot, freezeTime, settle, viewports } from "./stable";

// Reduced motion assembles the portrait and settles its loose pieces at once, from a seeded layout.
const settledCanvases = '[data-testid="particle-portrait"], [data-testid="moon"], [data-testid="particles"], [data-testid^="planet-"]';

for (const [device, options] of Object.entries(viewports)) {
  test.describe(device, () => {
    test.use({ ...options, reducedMotion: "reduce" });

    test(`home on ${device}`, async ({ page }) => {
      await freezeTime(page);
      await page.goto("/");
      await settle(
        page,
        async () => {
          await expect(page.getByTestId("name")).toBeVisible();
          await expect(page.getByText("1,234 global high fives")).toBeVisible();
          await expect(page.getByTestId("particle-portrait")).toHaveAttribute("data-portrait", "particles");
        },
        settledCanvases,
      );
      await expectScreenshot(page, `home-${device}`);
    });
  });
}
