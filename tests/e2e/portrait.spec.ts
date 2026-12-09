import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";
import { test, expect } from "../support/fixtures";
import { expectPortrait, nameEl, openHome, portraits } from "../support/site";
import type { Page } from "@playwright/test";

const canvas = (page: Page) => page.getByTestId("particle-portrait");
const frontOpacity = (page: Page) => portraits(page).first().evaluate((img) => getComputedStyle(img).opacity);
const highFive = (page: Page) => page.getByRole("button", { name: "High five" });
const swapPortrait = (page: Page, src: string) =>
  page.evaluate(`import("/src/utils/handlers.ts").then((m) => { m.setProfileImage(${JSON.stringify(src)}); })`);

async function expectAssembled(page: Page) {
  await expect(canvas(page)).toHaveAttribute("data-portrait", "particles");
  await expect(canvas(page)).toHaveAttribute("data-motion", "still", { timeout: 40_000 });
}

test.describe("particle portrait", () => {
  test.slow();

  test("assembles the portrait out of facets in place of the photo", async ({ page }) => {
    await openHome(page);
    await expect(canvas(page)).toBeVisible();
    await expectAssembled(page);
    expect(Number(await canvas(page).getAttribute("data-pieces"))).toBeGreaterThan(1000);
    expect(await frontOpacity(page)).toBe("0");
    await expect(portraits(page).first()).toHaveAttribute("src", "/images/profile.webp");
  });

  test("a high five flings the portrait apart and it reassembles", async ({ page }) => {
    await openHome(page);
    await expectAssembled(page);
    await highFive(page).click();
    await expect(canvas(page)).toHaveAttribute("data-motion", "moving");
    await expectAssembled(page);
  });

  test("an animated image is shown as a plain image, and the portrait comes back", async ({ page }) => {
    await openHome(page);
    await expectAssembled(page);
    await nameEl(page).click();
    await expectPortrait(page, "/images/sandwich.webp");
    await expect(canvas(page)).toHaveAttribute("data-portrait", "plain");
    await expect.poll(() => frontOpacity(page)).toBe("1");

    await nameEl(page).click();
    await expectPortrait(page, "/images/profile.webp");
    await expectAssembled(page);
    expect(await frontOpacity(page)).toBe("0");
  });

  test("an image swap morphs the facets into the new picture", async ({ page }) => {
    await openHome(page);
    await expectAssembled(page);
    const before = await canvas(page).getAttribute("data-pieces");
    await swapPortrait(page, "/images/printer.png");
    await expect(canvas(page)).toHaveAttribute("data-motion", "moving");
    await expectPortrait(page, "/images/printer.png");
    await expectAssembled(page);
    expect(await canvas(page).getAttribute("data-pieces")).not.toBe(before);
    expect(await frontOpacity(page)).toBe("0");
  });

  test("an image that cannot be read across origins is shown as a plain image", async ({ page, expectedErrors }) => {
    expectedErrors.push(/CORS policy/, /Failed to load resource: net::ERR_FAILED/);
    const png = readFileSync(resolve(__dirname, "../../public/images/printer.png"));
    const server = createServer((_, res) => {
      res.writeHead(200, { "content-type": "image/png" });
      res.end(png);
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/locked.png`;
    try {
      await page.route(url, (route) => route.continue());
      await openHome(page);
      await expectAssembled(page);
      await swapPortrait(page, url);
      await expectPortrait(page, url);
      await expect(canvas(page)).toHaveAttribute("data-portrait", "plain");
      await expect.poll(() => frontOpacity(page)).toBe("1");
    } finally {
      server.close();
    }
  });

  test("printing shows the photo instead of the canvas", async ({ page }) => {
    await openHome(page);
    await expectAssembled(page);
    await page.emulateMedia({ media: "print" });
    await expect(canvas(page)).toBeHidden();
    expect(await frontOpacity(page)).toBe("1");
  });
});

test.describe("particle portrait with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("appears assembled and stays still on a high five", async ({ page }) => {
    await openHome(page);
    await expect(canvas(page)).toHaveAttribute("data-portrait", "particles");
    await expect(canvas(page)).toHaveAttribute("data-motion", "still");
    await highFive(page).click();
    await page.waitForTimeout(500);
    await expect(canvas(page)).toHaveAttribute("data-motion", "still");
  });
});
