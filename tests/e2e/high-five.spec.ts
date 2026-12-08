import { test, expect, HIGH_FIVES_AFTER, HIGH_FIVES_BEFORE, readProbe } from "../support/fixtures";
import { openHome } from "../support/site";

test("shows the global count and increments it with confetti and a clap", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("abacus.jasoncameron.dev")) calls.push(new URL(request.url()).pathname);
  });
  await openHome(page);
  const button = page.getByRole("button", { name: "High five" });
  await expect(page.getByText(`${HIGH_FIVES_BEFORE.toLocaleString("en-US")} global high fives`)).toBeVisible();
  expect(calls).toEqual(["/get/addisongoolsbee.com/highfive"]);

  const canvasesBefore = await page.evaluate(() => document.querySelectorAll("canvas").length);
  await button.click();
  await expect(page.getByText(`${HIGH_FIVES_AFTER.toLocaleString("en-US")} global high fives`)).toBeVisible();
  expect(calls).toEqual(["/get/addisongoolsbee.com/highfive", "/hit/addisongoolsbee.com/highfive"]);
  expect(await page.evaluate(() => document.querySelectorAll("canvas").length)).toBeGreaterThan(canvasesBefore);
  expect((await readProbe(page)).played).toContain("/sounds/clap.mp3");
});

test("shows zero when the counter API returns garbage", async ({ page, expectedErrors }) => {
  expectedErrors.push(/Failed to fetch initial count/);
  await page.route("https://abacus.jasoncameron.dev/**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "not json" }),
  );
  await openHome(page);
  await expect(page.getByText("0 global high fives", { exact: true })).toBeVisible();
});

test("the sound files are served", async ({ request }) => {
  for (const sound of ["/sounds/clap.mp3", "/sounds/kumquat.mp3", "/sounds/gnocchi.mp3"]) {
    const response = await request.get(sound);
    expect(response.ok(), sound).toBe(true);
    expect(response.headers()["content-type"], sound).toContain("audio");
  }
});
