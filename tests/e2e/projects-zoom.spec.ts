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

test("going back before the sphere has loaded lands home", async ({ page }) => {
  await page.route("**/src/worlds/projects/index.tsx*", async (route) => {
    await new Promise((done) => setTimeout(done, 1500));
    await route.continue();
  });
  await openHome(page);
  await link(page).click();
  await expect(page).toHaveURL(/\/projects$/);
  await page.goBack();
  await expect(sphere(page)).toHaveCount(1, { timeout: 15_000 });
  await backHome(page);
});

test("reduced motion crossfades instead of zooming", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openHome(page);
  await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>("[data-flat-page]")!;
    const watch = () => {
      const hooks = window as unknown as { __projects?: { unpictured(): number }; __unpictured?: number };
      if (hooks.__projects && Number(getComputedStyle(el).opacity) < 1) hooks.__unpictured = hooks.__projects.unpictured();
      else requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  });
  await link(page).click();
  await expect(page).toHaveURL(/\/projects$/);
  await landed(page);
  expect(await page.evaluate(() => (window as unknown as { __unpictured?: number }).__unpictured)).toBe(0);
  const transforms = await flat(page).evaluate((el) => el.style.transform);
  expect(transforms).toBe("");
  await page.getByTestId("projects-home").click();
  await backHome(page);
});

test("the Clappy Plant rides the page into its tile, and climbs and rings again after zooming back in", async ({ page }) => {
  await page.setViewportSize({ width: 2200, height: 900 });
  await page.addInitScript(() => {
    if (localStorage.getItem("high-fives") !== null) return;
    localStorage.setItem("high-fives", "10000");
    localStorage.setItem("high-fives-seal", (10001 * 7919).toString(36));
  });
  await openHome(page);
  const plant = page.getByTestId("plant");
  await expect(plant).toHaveAttribute("data-height", "900");
  const pot = () => page.waitForFunction(() => (window as any).__plant?.point("pot")).then((h) => h.jsonValue() as Promise<[number, number]>);
  const [px, py] = await pot();
  const live = await plant.evaluate((c: HTMLCanvasElement, [x, y]) => {
    const r = c.getBoundingClientRect();
    const g = document.createElement("canvas").getContext("2d")!;
    g.drawImage(c, ((x - r.left) * c.width) / r.width, ((y - r.top) * c.height) / r.height, 1, 1, 0, 0, 1, 1);
    return Array.from(g.getImageData(0, 0, 1, 1).data);
  }, [px, py]);
  expect(live[3]).toBe(255);
  await zoomOut(page);
  await expect(plant).toHaveCSS("visibility", "hidden");
  const tile = await page.evaluate(([x, y]) => (window as any).__projects.shotPixel(x, y) as number[], [px, py]);
  expect(Math.max(...[0, 1, 2].map((i) => Math.abs(tile[i] - live[i])))).toBeLessThan(40);
  await clickTile(page);
  await backHome(page);
  await expect(plant).toHaveCSS("visibility", "visible");
  expect(await plant.evaluate((c) => c.parentElement!.style.transform)).toBe("");
  const [qx, qy] = await pot();
  await page.mouse.click(qx, qy);
  await expect.poll(() => page.evaluate(() => (window as any).__sfx.fired as string[])).toContain("plant.pot");
  await page.mouse.move(2100, 450);
  await page.mouse.wheel(0, -300);
  await expect(plant).toHaveAttribute("data-climb", "300");
  await expect(page.locator(".sky").first()).toHaveCSS("top", "300px");
});
