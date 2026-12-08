import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test, expect } from "../support/fixtures";
import { openHome, portraits } from "../support/site";

const notFoundPage = readFileSync(resolve(__dirname, "../../public/404.html"), "utf8");

test("index.html restores the path, query and hash it was redirected with", async ({ page }) => {
  await page.goto(`/?p=${encodeURIComponent("/v1_0")}&q=${encodeURIComponent("from=old")}&h=${encodeURIComponent("top")}`);
  await expect(page).toHaveURL("/v1_0?from=old#top");
  await expect(page.getByRole("button", { name: "version 1.0", exact: true })).toBeVisible();
});

test("a deep link that hits the static 404 page lands on the right route", async ({ page, expectedErrors }) => {
  expectedErrors.push(/status of 404 \(Not Found\)/);
  await page.route(
    (url) => url.pathname === "/v1_1" && url.searchParams.has("recursion"),
    (route) => route.fulfill({ status: 404, contentType: "text/html", body: notFoundPage }),
    { times: 1 },
  );
  await page.goto("/v1_1?recursion=2#hello");
  await expect(page).toHaveURL("/v1_1?recursion=2#hello");
  await expect(page.getByRole("button", { name: "version 1.1", exact: true })).toBeVisible();
  await expect(page.getByAltText("Addison", { exact: true })).toHaveCount(3);
});

test("a plain visit without p is left alone", async ({ page }) => {
  await openHome(page, "/?recursion=1#keep");
  await expect(page).toHaveURL("/?recursion=1#keep");
  await expect(portraits(page)).toHaveCount(2);
});
