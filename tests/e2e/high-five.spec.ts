import { test, expect, DEV_COUNTER_PATH, HIGH_FIVES_AFTER, HIGH_FIVES_BEFORE, readProbe } from "../support/fixtures";
import { openHome } from "../support/site";

test("shows the global count and increments it with confetti and a clap", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith(`${DEV_COUNTER_PATH}/`)) {
      calls.push(`${request.method()} ${url.pathname.slice(DEV_COUNTER_PATH.length)}`);
    }
  });
  await openHome(page);
  const button = page.getByRole("button", { name: "High five" });
  await expect(page.getByText(`${HIGH_FIVES_BEFORE.toLocaleString("en-US")} global high fives`)).toBeVisible();
  expect(calls).toEqual(["GET /get/highfive"]);

  const canvasesBefore = await page.evaluate(() => document.querySelectorAll("canvas").length);
  await button.click();
  await expect(page.getByText(`${HIGH_FIVES_AFTER.toLocaleString("en-US")} global high fives`)).toBeVisible();
  expect(calls).toEqual(["GET /get/highfive", "POST /hit/highfive"]);
  expect(await page.evaluate(() => document.querySelectorAll("canvas").length)).toBeGreaterThan(canvasesBefore);
  expect((await readProbe(page)).played).toContain("/sounds/clap.mp3");
});

test("shows zero when the counter API returns garbage", async ({ page, expectedErrors }) => {
  expectedErrors.push(/Failed to fetch initial count/);
  await page.route(`**${DEV_COUNTER_PATH}/**`, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "not json" }),
  );
  await openHome(page);
  await expect(page.getByText("0 global high fives", { exact: true })).toBeVisible();
});

test("keeps the count and still celebrates when a high five is refused", async ({ page, expectedErrors }) => {
  expectedErrors.push(/Failed to increment count/, /status of 429/);
  await page.route(`**${DEV_COUNTER_PATH}/hit/**`, (route) =>
    route.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ value: HIGH_FIVES_AFTER }) }),
  );
  await openHome(page);
  await expect(page.getByText(`${HIGH_FIVES_BEFORE.toLocaleString("en-US")} global high fives`)).toBeVisible();
  const refused = page.waitForEvent("console", (m) => m.type() === "error" && m.text().includes("Failed to increment count"));
  await page.getByRole("button", { name: "High five" }).click();
  await refused;
  expect((await readProbe(page)).played).toContain("/sounds/clap.mp3");
  await expect(page.getByText(`${HIGH_FIVES_BEFORE.toLocaleString("en-US")} global high fives`)).toBeVisible();
});

test("the sound files are served", async ({ request }) => {
  for (const sound of ["/sounds/clap.mp3", "/sounds/kumquat.mp3", "/sounds/gnocchi.mp3"]) {
    const response = await request.get(sound);
    expect(response.ok(), sound).toBe(true);
    expect(response.headers()["content-type"], sound).toContain("audio");
  }
});
