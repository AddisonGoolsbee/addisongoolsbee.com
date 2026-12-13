import { test, expect } from "../support/fixtures";
import { BLURB_OPENING, DEFAULT_NAME, blurb, nameEl, openHome, portraits, waitForImages } from "../support/site";

test.describe("initial load", () => {
  test("shows the portrait, name, blurb and title", async ({ page }) => {
    await openHome(page);
    await expect(page).toHaveTitle(DEFAULT_NAME);
    await expect(portraits(page)).toHaveCount(1);
    await expect(portraits(page).first()).toHaveAttribute("src", "/images/profile.webp");
    await expect(page.getByText("My name is")).toBeVisible();
    await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
    await expect(blurb(page)).toContainText(BLURB_OPENING);
    await expect(blurb(page)).toContainText("This website has a few hidden secrets, try clicking my name");
    await expect(page.getByAltText("logo")).toBeVisible();
    expect((await page.locator("[data-nav] .navbarButton").allTextContents()).slice(-2).map((t) => t.trim())).toEqual(["projects", "changelog"]);
  });

  test("links to profiles, email and the resume", async ({ page, request }) => {
    await openHome(page);
    const links = {
      "https://www.linkedin.com/in/addisongoolsbee": "LinkedIn",
      "https://github.com/addisongoolsbee": "GitHub",
      "mailto:addisongoolsbee@gmail.com": "Email",
      "resume.pdf": "Resume",
    };
    for (const [href, label] of Object.entries(links)) {
      const link = blurb(page).locator(`a[href="${href}"]`);
      await expect(link).toBeVisible();
      if (!href.startsWith("mailto:")) await expect(link).toHaveAttribute("target", "_blank");
      await expect(blurb(page).getByText(label, { exact: true })).toHaveCount(1);
    }
    const resume = await request.get("/resume.pdf");
    expect(resume.ok()).toBe(true);
    expect(resume.headers()["content-type"]).toContain("pdf");
  });

  test("links to the articles and clubs in the blurb", async ({ page }) => {
    await openHome(page);
    await expect(page.getByRole("link", { name: "popularity ranking website" })).toHaveAttribute(
      "href",
      /yaledailynews\.com/,
    );
    await expect(page.getByRole("link", { name: "Yale Computer Society" })).toHaveAttribute(
      "href",
      "https://yalecomputersociety.org",
    );
    await expect(page.getByRole("link", { name: "Danceworks" })).toHaveAttribute(
      "href",
      "https://campuspress.yale.edu/danceworks/",
    );
  });

  test("points the canonical link at the current path", async ({ page }) => {
    await openHome(page);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://addisongoolsbee.com/");
  });

  test("draws background particles", async ({ page }) => {
    await openHome(page);
    await expect(page.getByTestId("particles")).toBeVisible();
    await expect.poll(async () => page.evaluate(() => window.__probe.arcs)).toBeGreaterThan(50);
  });
});

const HINT_FILE = "/open-me-this-file-is-a-secret-hint.json";

test("the secret hint file is the first thing the page requests, and the console logs a hint", async ({ page }) => {
  const logs: string[] = [];
  page.on("console", (message) => logs.push(message.text()));
  const requests: string[] = [];
  page.on("request", (request) => requests.push(new URL(request.url()).pathname));
  const hint = page.waitForResponse((response) => new URL(response.url()).pathname === HINT_FILE);
  await openHome(page);
  const response = await hint;
  expect(requests.filter((path) => path !== "/" && path !== "/@vite/client")[0]).toBe(HINT_FILE);
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual(expect.objectContaining({ version: expect.any(String) }));
  await expect.poll(() => logs).toContain("blurry face");
});

test("clicking the logo reloads the page and clears state", async ({ page }) => {
  await openHome(page);
  await nameEl(page).click();
  await expect(nameEl(page)).toHaveText("Sandwich");
  await Promise.all([page.waitForEvent("load"), page.getByAltText("logo").click()]);
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
  await waitForImages(page);
});

test("the kumquat hint spells its morse code and fades in", async ({ page }) => {
  await openHome(page);
  const hint = page.getByTestId("kumquat-hint");
  const code = await hint
    .locator("[data-testid^=morse-]")
    .evaluateAll((marks) =>
      marks.map((mark) => ({ "morse-dot": ".", "morse-dash": "_", "morse-gap": " " })[mark.getAttribute("data-testid")!]).join(""),
    );
  expect(code).toBe("__._ .._ .. __ _... .._ ...");
  await expect.poll(() => hint.evaluate((el) => getComputedStyle(el).opacity), { timeout: 8_000 }).toBe("1");
});

test("the 'easter eggs' text points to the secrets tab", async ({ page }) => {
  await openHome(page);
  await page.getByTestId("easter-eggs").click();
  const message = page.getByRole("status");
  await expect(message).toHaveText("Have you found the secrets tab?");
  await expect.poll(() => message.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  await expect(message).toHaveText("", { timeout: 5_000 });
});
