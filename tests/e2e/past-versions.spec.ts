import { test, expect } from "../support/fixtures";
import { changelog, liveChangelogCard, pastVersions, versionLabel, waitForImages } from "../support/site";
import type { Page } from "@playwright/test";

const signatures: Record<string, { opener: string; check: (page: Page) => Promise<void> }> = {
  "0.1": {
    opener: "back",
    check: async (page) => {
      await expect(page.getByAltText("Initial Website")).toBeVisible();
    },
  },
  "0.2": {
    opener: "back",
    check: async (page) => {
      await expect(page.getByText(/Hey there, how's it going\? I'm currently in the process of migrating/)).toBeVisible();
      await expect(page.getByText(/reach me at addisongoolsbee@gmail\.com/)).toBeVisible();
    },
  },
  "1.0": {
    opener: "version 1.0",
    check: async (page) => {
      await expect(page.getByAltText("Addison", { exact: true })).toHaveCount(1);
      await expect(page.getByText("Addison Goolsbee", { exact: true })).toBeVisible();
      await expect(page.getByText(/at Yale University studying computer science/)).toBeVisible();
      await expect(page.getByRole("button", { name: "party" })).toHaveCount(0);
    },
  },
  "1.1": {
    opener: "version 1.1",
    check: async (page) => {
      await expect(page.getByAltText("Addison", { exact: true }).first()).toBeVisible();
      await expect(page.getByText("Addison Goolsbee", { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "party", exact: true })).toBeVisible();
      await expect(page.getByText(/soon-to-be software engineer living in Seattle/)).toBeVisible();
      await expect(page.getByRole("button", { name: "High five" })).toBeVisible();
      await expect(page.getByRole("button", { name: "secrets", exact: true })).toHaveCount(0);
    },
  },
  "1.2": {
    opener: "version 1.2",
    check: async (page) => {
      await expect(page.getByAltText("Addison", { exact: true }).first()).toBeVisible();
      await expect(page.getByText("Addison Goolsbee", { exact: true })).toBeVisible();
      await expect(page.getByText(/I'm an Amazon software engineer living in Seattle/)).toBeVisible();
      await expect(page.getByRole("button", { name: "secrets", exact: true })).toHaveCount(1);
      await expect(page.getByRole("button", { name: "High five" })).toBeVisible();
    },
  },
};

test("every frozen version has a signature here", () => {
  expect(pastVersions.map((v) => v.version).sort()).toEqual(Object.keys(signatures).sort());
});

for (const { version, route } of pastVersions) {
  test.describe(`version ${version} at ${route}`, () => {
    test("renders and sets its canonical link", async ({ page }) => {
      await page.goto(route);
      await signatures[version].check(page);
      await waitForImages(page);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://addisongoolsbee.com${route}`);
    });

    if (signatures[version].opener === "back")
      test("has a back arrow from the start and no changelog button", async ({ page }) => {
        await page.goto(route);
        const back = page.getByRole("link", { name: "Back to the site" });
        await expect(back).toBeVisible({ timeout: 1_500 });
        expect(await back.boundingBox()).toMatchObject({ x: 16, y: 16 });
        await page.waitForTimeout(2_500);
        await expect(page.getByRole("button", { name: "changelog" })).toHaveCount(0);
        await back.click();
        await expect(page).toHaveURL("/");
        await expect(page.getByTestId("name")).toHaveText("Addison Goolsbee");
      });
    else test("opens the shared changelog with itself marked and returns to /", async ({ page }) => {
      await page.goto(route);
      await signatures[version].check(page);
      await page.getByRole("button", { name: signatures[version].opener, exact: true }).click();
      await expect(changelog(page)).toBeVisible();
      await expect(changelog(page).getByTestId("changelog-card-active")).toContainText(versionLabel(version));
      await liveChangelogCard(page).click();
      await expect(page).toHaveURL("/");
      await expect(page.getByTestId("name")).toHaveText("Addison Goolsbee");
    });
  });
}

for (const [route, suffix] of [
  ["/v1_1", "high fives"],
  ["/v1_2", "global high fives"],
]) {
  test(`the ${route} high five button still counts`, async ({ page }) => {
    await page.goto(route);
    await expect(page.getByText(`1,234 ${suffix}`, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "High five" }).click();
    await expect(page.getByText(`1,235 ${suffix}`, { exact: true })).toBeVisible();
  });
}
