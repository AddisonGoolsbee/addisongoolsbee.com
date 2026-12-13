import { test, expect } from "../support/fixtures";
import {
  DEFAULT_NAME,
  activeChangelogCard,
  changelog,
  changelogCards,
  liveChangelogCard,
  nameEl,
  navButton,
  openHome,
  pastVersions,
  versionLabel,
} from "../support/site";

const pastCardsNewestFirst = [...pastVersions].reverse();

test("the navbar button opens the changelog and the close button closes it", async ({ page }) => {
  await openHome(page);
  await expect(changelog(page)).toHaveCount(0);
  await navButton(page, "changelog").click();
  await expect(changelog(page)).toBeVisible();
  await expect(changelog(page).getByText("Click the cards to see how the site used to be!")).toBeVisible();
  await expect(changelog(page).getByRole("link", { name: "Github" })).toHaveAttribute(
    "href",
    "https://github.com/addisongoolsbee/addisongoolsbee.com",
  );
  await expect(page.getByTestId("changelog-dimmer")).toBeVisible();
  await changelog(page).getByTestId("changelog-close").click();
  await expect(changelog(page)).toHaveCount(0);
  await expect(page.getByTestId("changelog-dimmer")).toHaveCount(0);
});

test("clicking the dimmer closes the changelog", async ({ page }) => {
  await openHome(page);
  await navButton(page, "changelog").click();
  const dimmer = page.getByTestId("changelog-dimmer");
  await expect(dimmer).toBeVisible();
  await dimmer.click({ position: { x: 10, y: 10 } });
  await expect(changelog(page)).toHaveCount(0);
  await expect(dimmer).toHaveCount(0);
});

test("the blurb's 'past versions' link opens the changelog", async ({ page }) => {
  await openHome(page);
  await page.getByText("past versions of the site", { exact: true }).click();
  await expect(changelog(page)).toBeVisible();
});

test("lists the live version first, then every past version newest first", async ({ page }) => {
  await openHome(page);
  await navButton(page, "changelog").click();
  await expect(changelogCards(page)).toHaveCount(pastVersions.length + 1);
  await expect(liveChangelogCard(page)).toContainText(/^Version \d+\.\d+/);
  for (const past of pastVersions) {
    await expect(liveChangelogCard(page)).not.toContainText(versionLabel(past.version));
  }
  for (const [index, past] of pastCardsNewestFirst.entries()) {
    await expect(changelogCards(page).nth(index + 1)).toContainText(versionLabel(past.version));
  }
});

test("marks the live card as current on /", async ({ page }) => {
  await openHome(page);
  await navButton(page, "changelog").click();
  await expect(activeChangelogCard(page)).toHaveCount(1);
  await expect(liveChangelogCard(page)).toHaveAttribute("data-testid", "changelog-card-active");
});

for (const [index, { version, route }] of pastCardsNewestFirst.entries()) {
  test(`the ${version} card navigates to ${route} and is marked there`, async ({ page }) => {
    await openHome(page);
    await navButton(page, "changelog").click();
    await changelogCards(page).nth(index + 1).click();
    await expect(page).toHaveURL(route);
    await expect(changelog(page)).toHaveCount(0);
    await expect(nameEl(page)).toHaveCount(0);

    if (version.startsWith("0.")) {
      await page.getByRole("link", { name: "Back to the site" }).click();
      await expect(page).toHaveURL("/");
      await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
      return;
    }
    await page.getByRole("button", { name: /^version \d+\.\d+$/ }).click();
    await expect(activeChangelogCard(page)).toHaveCount(1);
    await expect(activeChangelogCard(page)).toContainText(versionLabel(version));

    await liveChangelogCard(page).click();
    await expect(page).toHaveURL("/");
    await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
    await expect(changelog(page)).toHaveCount(0);
  });
}
