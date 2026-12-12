import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";

const SERVER = "https://moonlet.spotflop.dev/";
const LOBBY = `<!doctype html><body><script>addEventListener("keydown", (e) => (document.body.dataset.key = e.key));</script></body>`;

const serve = (page: Page, up: boolean) =>
  page.route(`${SERVER}**`, (route) => {
    const css = route.request().url().endsWith("/style.css");
    if (!up) return route.fulfill({ status: 502, contentType: "text/html", body: "<h1>502 Bad Gateway</h1>" });
    return route.fulfill(css ? { contentType: "text/css", body: "body{}" } : { contentType: "text/html", body: LOBBY });
  });

const moonlet = (page: Page) => page.getByTestId("moonlet");
const lobby = (page: Page) => page.frameLocator("[data-testid=moonlet] iframe").locator("body");

test("frames the live moonlet server and passes keys to it", async ({ page }) => {
  await serve(page, true);
  await page.goto("/arcade?solo=moonlet");
  await expect(moonlet(page)).toHaveAttribute("data-state", "up");
  await expect(page.locator("[data-testid=moonlet] iframe")).toHaveAttribute("src", SERVER);
  await page.getByTestId("arcade-stage").click();
  await page.keyboard.press("w");
  await expect(lobby(page)).toHaveAttribute("data-key", "w");
});

test.describe("with the server down", () => {
  test.use({ expectedErrors: [/502/] });

  test("says so plainly on the screen and drops the frame", async ({ page }) => {
    await serve(page, false);
    await page.goto("/arcade?solo=moonlet");
    await expect(moonlet(page)).toHaveAttribute("data-state", "down");
    await expect(moonlet(page)).toHaveText("Moonlet's server is down.");
    await expect(page.locator("iframe")).toHaveCount(0);
  });
});

test("at the cabinet in the room moonlet comes up, and leaving drops the frame and the server check", async ({ page }) => {
  await serve(page, true);
  await page.goto("/arcade?game=moonlet");
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-mode", "game");
  await expect(moonlet(page)).toHaveAttribute("data-state", "up");
  await page.getByTestId("arcade-exit").click();
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-mode", "room");
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(page.locator(`link[href="${SERVER}style.css"]`)).toHaveCount(0);
});
