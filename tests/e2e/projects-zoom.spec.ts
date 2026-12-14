import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { DEFAULT_NAME, nameEl, openHome } from "../support/site";

type HomeTile = { quad: number[]; front: boolean; trip: "page" | "sphere" | null; shot: boolean };

const sphere = (page: Page) => page.getByTestId("projects");
const flat = (page: Page) => page.locator("[data-flat-page]");
const link = (page: Page) => page.getByRole("link", { name: "projects", exact: true });
const homeTile = (page: Page) => page.evaluate(() => (window as unknown as { __projects: { home(): HomeTile } }).__projects.home());
const shot = (page: Page) => expect(page.getByTestId("projects-canvas")).toHaveAttribute("data-shot", "true", { timeout: 20_000 });

async function landed(page: Page) {
  await shot(page);
  await expect(flat(page)).toHaveCSS("visibility", "hidden");
}

async function backHome(page: Page) {
  await expect(page).toHaveURL(/\/$/);
  await expect(sphere(page)).toHaveCount(0, { timeout: 15_000 });
  await expect(flat(page)).toHaveCSS("visibility", "visible");
  expect(await flat(page).evaluate((el) => el.getAttribute("style") ?? "")).not.toMatch(/transform|position/);
  await page.waitForTimeout(600);
  await expect(flat(page)).toHaveCSS("visibility", "visible");
  await expect(flat(page)).toHaveCSS("opacity", "1");
}

async function zoomOut(page: Page) {
  await link(page).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect.poll(() => flat(page).evaluate((el) => el.style.transform), { timeout: 10_000 }).toContain("matrix3d");
  await landed(page);
}

async function clickTile(page: Page) {
  const { quad, front } = await homeTile(page);
  expect(front).toBe(true);
  await page.mouse.click((quad[0] + quad[4]) / 2, (quad[1] + quad[5]) / 2);
}

test("the projects button zooms the page out into its own tile and the tile zooms back in to the page as it was", async ({ page }) => {
  await openHome(page);
  await page.getByRole("button", { name: "secrets", exact: true }).click();
  const scroller = page.locator(".blurb-scroll").first();
  await scroller.evaluate((el) => (el.scrollTop = 200));
  const before = await scroller.evaluate((el) => el.scrollTop);
  expect(before).toBeGreaterThan(0);
  await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));
  await zoomOut(page);
  const tile = await homeTile(page);
  const [w, h] = [page.viewportSize()!.width, page.viewportSize()!.height];
  const cx = (tile.quad[0] + tile.quad[4]) / 2;
  const cy = (tile.quad[1] + tile.quad[5]) / 2;
  expect(Math.abs(cx - w / 2)).toBeLessThan(w * 0.05);
  expect(Math.abs(cy - h / 2)).toBeLessThan(h * 0.1);
  expect(tile.quad[2] - tile.quad[0]).toBeLessThan(w * 0.6);
  await expect(page.getByTestId("projects-home")).toBeVisible();
  await clickTile(page);
  await backHome(page);
  expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  expect(await scroller.evaluate((el) => el.scrollTop)).toBe(before);
  await expect(link(page)).toBeFocused();
  await expect(page.getByRole("button", { name: "secrets", exact: true })).toHaveClass(/active/);
});

test("the back arrow zooms into the tile, and browser back and forward zoom both ways", async ({ page }) => {
  await openHome(page);
  await zoomOut(page);
  await page.getByTestId("projects-home").click();
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(() => homeTile(page).then((t) => t.trip), { timeout: 5_000 }).toBe("page");
  await backHome(page);
  await page.goBack();
  await expect(page).toHaveURL(/\/projects$/);
  await landed(page);
  await page.goBack();
  await backHome(page);
  await page.goForward();
  await expect(page).toHaveURL(/\/projects$/);
  await landed(page);
  await expect(nameEl(page)).toHaveCount(1);
});

test("a cold /projects shows a fresh picture of home on its tile and the tile zooms in to home", async ({ page }) => {
  await page.goto("/projects");
  await expect(sphere(page)).toHaveAttribute("data-ready", "true", { timeout: 20_000 });
  await landed(page);
  await expect(page).toHaveTitle("Projects | Addison Goolsbee");
  const canvas = page.getByTestId("projects-canvas");
  await page.evaluate(() => {
    const p = (window as unknown as { __projects: { flyTo(y: number, p: number): void; home(): HomeTile & { lon: number; lat: number } } }).__projects;
    const { lon, lat } = p.home();
    p.flyTo(lon, lat);
  });
  await expect(canvas).toHaveAttribute("data-still", "true", { timeout: 15_000 });
  await clickTile(page);
  await backHome(page);
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
});

test("reduced motion crossfades instead of zooming", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openHome(page);
  await link(page).click();
  await expect(page).toHaveURL(/\/projects$/);
  await landed(page);
  const transforms = await flat(page).evaluate((el) => el.style.transform);
  expect(transforms).toBe("");
  await page.getByTestId("projects-home").click();
  await backHome(page);
});
