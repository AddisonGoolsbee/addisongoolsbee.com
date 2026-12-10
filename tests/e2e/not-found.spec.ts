import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test, expect } from "../support/fixtures";
import { DEFAULT_NAME, nameEl } from "../support/site";

const staticNotFound = readFileSync(resolve(__dirname, "../../public/404.html"), "utf8");
const lost = (page: import("@playwright/test").Page) => page.getByTestId("not-found");

for (const path of ["/nope", "/projects/rankyale"]) {
  test(`${path} shows a light not-found page with an obvious way home`, async ({ page }) => {
    const heavy: string[] = [];
    page.on("request", (r) => /three|matter/.test(r.url()) && heavy.push(r.url()));
    await page.goto(path);
    await expect(lost(page)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Lost in space" })).toBeVisible();
    await expect(lost(page).locator("code")).toHaveText(path);
    await expect(page).toHaveTitle(/Lost in space/);
    expect(await page.locator("canvas").count()).toBe(0);
    await page.getByTestId("not-found-moon").click();
    await page.getByTestId("not-found-home").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
    await expect(page).toHaveTitle("Addison Goolsbee");
    expect(heavy).toEqual([]);
  });
}

test("a deep link to an unknown path that hits the static 404 page lands on the not-found page", async ({ page, expectedErrors }) => {
  expectedErrors.push(/status of 404 \(Not Found\)/);
  await page.route(
    (url) => url.pathname === "/nope",
    (route) => route.fulfill({ status: 404, contentType: "text/html", body: staticNotFound }),
    { times: 1 },
  );
  await page.goto("/nope?from=old#top");
  await expect(page).toHaveURL("/nope?from=old#top");
  await expect(lost(page)).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

  test("the way home fits and taps through", async ({ page }) => {
    await page.goto("/a/really/long/lost/path/that/wraps");
    const home = page.getByTestId("not-found-home");
    await expect(home).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await home.tap();
    await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
  });
});
