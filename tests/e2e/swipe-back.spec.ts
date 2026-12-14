import { test, expect } from "../support/fixtures";

for (const path of ["/", "/v1_2", "/projects", "/no-such-page"]) {
  test(`a sideways trackpad swipe cannot page back or forward on ${path}`, async ({ page }) => {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    const rule = await page.evaluate(() => [document.documentElement, document.body].map((el) => getComputedStyle(el).overscrollBehaviorX));
    expect(rule).toEqual(["none", "none"]);
  });
}
