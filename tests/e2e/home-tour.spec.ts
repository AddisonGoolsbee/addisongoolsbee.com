import { test, expect } from "../support/fixtures";
import type { Locator, Page } from "@playwright/test";
import { openHome, waitForEntrance } from "../support/site";

test.use({ access: "none" });

async function press(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  const box = (await target.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 });
  await page.mouse.down();
  await page.waitForTimeout(60);
  await page.mouse.up();
}

test("a tour of the home page by mouse and keys logs no warning or error", async ({ page }) => {
  test.setTimeout(60_000);
  const said: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "warning" || m.type() === "error") said.push(`${m.type()}: ${m.text()}`);
  });
  page.on("pageerror", (e) => said.push(`pageerror: ${e.message}`));

  await openHome(page);
  await waitForEntrance(page);
  const name = page.getByTestId("name");

  await press(page, name);
  await expect(name).toHaveText("Sandwich");
  const reloaded = page.waitForEvent("load");
  await press(page, page.getByRole("img", { name: "logo" }));
  await reloaded;
  await expect(name).toHaveText("Addison Goolsbee");
  await waitForEntrance(page);

  await press(page, page.getByRole("button", { name: "changelog", exact: true }));
  await expect(page.getByTestId("changelog")).toBeVisible();
  await page.mouse.wheel(0, 600);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("changelog")).toBeHidden();

  const secrets = page.getByRole("button", { name: "secrets", exact: true });
  await press(page, secrets);
  await expect(page.getByTestId("blurb")).toContainText("Secrets");
  await press(page, secrets);
  await expect(page.getByTestId("name")).toBeVisible();

  await press(page, page.getByRole("link", { name: "projects", exact: true }));
  await expect(page).toHaveURL(/\/projects$/);
  await press(page, page.getByTestId("projects-home"));
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("projects")).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByTestId("blurb")).toBeVisible();
  await waitForEntrance(page);

  await press(page, page.getByTestId("name"));
  await expect(page.getByTestId("name")).toHaveText("Sandwich");
  await press(page, page.getByTestId("name"));
  await expect(page.getByTestId("name")).not.toHaveText("Sandwich");

  for (let i = 0; i < 3; i++) await press(page, page.getByRole("button", { name: "High five", exact: true }));
  await page.waitForTimeout(800);

  expect(said, "console warnings and errors during the tour").toEqual([]);
});
