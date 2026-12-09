import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { changelog, changelogCards, liveChangelogCard, navButton, pastVersions, versionLabel } from "../support/site";
import { expectScreenshot, forbidSnapshotUpdates, freezeTime, settle, viewports } from "./stable";

// Runs against vite.isolation.config.ts, whose live stylesheet and Tailwind theme are deliberately broken.

test.beforeAll(({}, testInfo) => forbidSnapshotUpdates(testInfo));
test.describe.configure({ timeout: 120_000 });

const documentStyles = (page: Page) =>
  page.evaluate(() => ({
    sheets: [...document.styleSheets].map((sheet) => sheet.ownerNode?.textContent),
    probe: getComputedStyle(document.documentElement).getPropertyValue("--isolation-probe").trim(),
    bodyBackground: getComputedStyle(document.body).backgroundColor,
  }));

async function expectAlteredChangelog(page: Page) {
  await expect(changelog(page)).toBeVisible();
  await expect(changelog(page)).toHaveCSS("background-color", "rgb(255, 0, 255)");
  await expect(changelog(page)).toHaveCSS("color", "rgb(0, 255, 255)");
}

const liveReady = async (page: Page) => {
  await expect(page.getByTestId("name")).toBeVisible();
};
const pastReady = async (page: Page) => {
  await expect(page.locator("#root *").first()).toBeAttached();
};

for (const [device, options] of Object.entries(viewports)) {
  test.describe(device, () => {
    test.use(options);

    for (const { version, route } of pastVersions) {
      test(`${route} on ${device} ignores an altered live theme, both ways, twice`, async ({ page }) => {
        const opener = page.getByRole("button", { name: /^(changelog|version \d+\.\d+)$/ });
        const baseline = `${route.slice(1)}-${device}`;
        await freezeTime(page);

        await page.goto(route);
        await settle(page, () => pastReady(page));
        await expect(opener).toBeVisible();
        await expectScreenshot(page, baseline);
        const past = await documentStyles(page);
        expect(past.probe).toBe("");
        expect(past.sheets.filter((sheet) => sheet?.includes("--isolation-probe"))).toHaveLength(0);
        expect(past.sheets.filter((sheet) => sheet?.includes("Frozen by scripts/freeze-css.mjs"))).toHaveLength(1);

        await page.goto("/");
        await settle(page, () => liveReady(page));
        const live = await documentStyles(page);
        expect(live).toMatchObject({ probe: "altered", bodyBackground: "rgb(0, 255, 0)" });
        const liveBaseline = readFileSync(resolve(__dirname, `baselines/live/home-${device}.png`));
        expect((await page.screenshot({ animations: "disabled", caret: "hide" })).equals(liveBaseline)).toBe(false);

        // Clicks are dispatched so the pointer never hovers anything a fresh load would not.
        for (let visit = 0; visit < 2; visit++) {
          await navButton(page, "changelog").dispatchEvent("click");
          await expectAlteredChangelog(page);
          await changelogCards(page).filter({ hasText: versionLabel(version) }).dispatchEvent("click");
          await expect(page).toHaveURL(route);
          await settle(page, () => pastReady(page));
          await expect(opener).toBeVisible();
          expect(await documentStyles(page)).toEqual(past);
          // After client-side navigation, Chrome rasters the phone portraits one color level off even without
          // any stylesheet change, so only desktop is compared by pixels here.
          if (device === "desktop") await expectScreenshot(page, baseline);

          await opener.dispatchEvent("click");
          await expectAlteredChangelog(page);
          await liveChangelogCard(page).dispatchEvent("click");
          await expect(page).toHaveURL("/");
          await settle(page, () => liveReady(page));
          expect(await documentStyles(page)).toEqual(live);
        }
      });
    }
  });
}
