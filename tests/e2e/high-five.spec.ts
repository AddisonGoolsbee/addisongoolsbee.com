import { test, expect, DEV_COUNTER_PATH, HIGH_FIVES_AFTER, HIGH_FIVES_BEFORE, readProbe } from "../support/fixtures";
import type { Route } from "@playwright/test";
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

const failedReads: { name: string; respond: (route: Route) => Promise<void>; browserError?: RegExp }[] = [
  { name: "returns garbage", respond: (route) => route.fulfill({ status: 200, contentType: "application/json", body: "not json" }) },
  {
    name: "returns an error",
    respond: (route) => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Could not save" }) }),
    browserError: /status of 500/,
  },
  {
    name: "returns a non-number",
    respond: (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: "lots" }) }),
  },
  { name: "cannot be reached", respond: (route) => route.abort(), browserError: /ERR_FAILED/ },
];

for (const { name, respond, browserError } of failedReads) {
  test(`shows no count when the counter ${name}`, async ({ page, expectedErrors }) => {
    expectedErrors.push(/Failed to fetch initial count/, ...(browserError ? [browserError] : []));
    await page.route(`**${DEV_COUNTER_PATH}/**`, respond);
    const failed = page.waitForEvent("console", (m) => m.type() === "error" && m.text().includes("Failed to fetch initial count"));
    await openHome(page);
    await failed;
    await expect(page.getByRole("button", { name: "High five" })).toBeVisible();
    await expect(page.getByText(/high fives/)).toHaveCount(0);
  });
}

test("still celebrates without a count when the counter cannot be reached", async ({ page, expectedErrors }) => {
  expectedErrors.push(/Failed to fetch initial count/, /Failed to increment count/, /ERR_FAILED/);
  await page.route(`**${DEV_COUNTER_PATH}/**`, (route) => route.abort());
  const failed = page.waitForEvent("console", (m) => m.type() === "error" && m.text().includes("Failed to fetch initial count"));
  await openHome(page);
  await failed;
  const canvasesBefore = await page.evaluate(() => document.querySelectorAll("canvas").length);
  const refused = page.waitForEvent("console", (m) => m.type() === "error" && m.text().includes("Failed to increment count"));
  await page.getByRole("button", { name: "High five" }).click();
  await refused;
  expect(await page.evaluate(() => document.querySelectorAll("canvas").length)).toBeGreaterThan(canvasesBefore);
  expect((await readProbe(page)).played).toContain("/sounds/clap.mp3");
  await expect(page.getByText(/high fives/)).toHaveCount(0);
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

test("counts presses locally, so ten high fives unlock the particle portrait while the counter is down", async ({ page, expectedErrors }) => {
  test.slow();
  expectedErrors.push(/Failed to fetch initial count/, /Failed to increment count/, /ERR_FAILED/);
  await page.route(`**${DEV_COUNTER_PATH}/**`, (route) => route.abort());
  await openHome(page);
  const button = page.getByRole("button", { name: "High five" });
  const portrait = page.getByTestId("particle-portrait");
  for (let i = 0; i < 9; i++) await button.click();
  await expect(portrait).toHaveAttribute("data-portrait", "plain");
  await button.click();
  await expect(portrait).toHaveAttribute("data-portrait", "particles");
});

test("the sound files are served", async ({ request }) => {
  for (const sound of ["/sounds/clap.mp3", "/sounds/kumquat.mp3", "/sounds/gnocchi.mp3"]) {
    const response = await request.get(sound);
    expect(response.ok(), sound).toBe(true);
    expect(response.headers()["content-type"], sound).toContain("audio");
  }
});
