import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { nameEl, openHome, portraits, waitForEntrance } from "../support/site";

const canvas = (page: Page) => page.getByTestId("particle-portrait");
const highFive = (page: Page) => page.getByRole("button", { name: "High five" });
const frontOpacity = (page: Page) => portraits(page).first().evaluate((img) => getComputedStyle(img).opacity);
const pocketHost = (page: Page) => page.getByTestId("pocket");

const wear = (page: Page, props: string[]) =>
  page.addInitScript((p) => {
    if (sessionStorage.getItem("looks")) return;
    sessionStorage.setItem("looks", JSON.stringify({ v: 1, persona: [], particles: [], backdrop: [], filter: [], name: [], marks: [], props: p, scene: [] }));
  }, props);

const seedPocket = (page: Page, items: string[], found: string[]) =>
  page.addInitScript(([i, f]) => {
    if (sessionStorage.getItem("__pocketSeeded") || (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "reload") return;
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: i, found: f, held: null }));
    sessionStorage.setItem("__pocketSeeded", "1");
  }, [items, found]);

const storedFinds = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("pocket") ?? "{}").found ?? []) as string[]);

async function highFives(page: Page, n: number) {
  for (let i = 0; i < n; i++) await highFive(page).click();
}

test.describe("the ten high five face", () => {
  test.slow();

  test("ten more high fives put the photo back, and the hat rides above the facets", async ({ page }) => {
    await wear(page, ["hat"]);
    await openHome(page);
    await expect(page.getByTestId("prop-hat")).toBeVisible();
    await highFives(page, 10);
    await expect(canvas(page)).toHaveAttribute("data-portrait", "particles");
    await expect.poll(() => frontOpacity(page)).toBe("0");
    const layers = await page.evaluate(() => {
      const hat = document.querySelector("[data-testid=prop-hat]")!.closest<HTMLElement>("[data-hat-plane]")!;
      const face = document.querySelector<HTMLElement>("[data-testid=particle-portrait]")!;
      return { hat: Number(getComputedStyle(hat).zIndex), face: Number(getComputedStyle(face).zIndex), nested: !!hat.closest("[data-party-plane]") };
    });
    expect(layers.nested).toBe(false);
    expect(layers.hat).toBeGreaterThan(layers.face);
    await expect(page.getByTestId("prop-hat")).toBeVisible();

    await highFives(page, 9);
    await expect(canvas(page)).toHaveAttribute("data-portrait", "particles");
    await highFive(page).click();
    await expect(canvas(page)).toHaveAttribute("data-portrait", "plain");
    await expect(canvas(page)).toHaveAttribute("data-pieces", "0");
    await expect.poll(() => frontOpacity(page)).toBe("1");
    await expect(page.getByTestId("prop-hat")).toBeVisible();
  });
});

test("printing lays out the printer, not his face, before the print is taken", async ({ page }) => {
  await openHome(page);
  await page.emulateMedia({ media: "print" });
  const printed = await page.evaluate(() => {
    dispatchEvent(new Event("beforeprint"));
    const img = document.querySelector<HTMLImageElement>('img[alt="Addison"]')!;
    return { src: img.getAttribute("src"), shown: getComputedStyle(img).display !== "none" && getComputedStyle(img).opacity === "1", name: document.querySelector("[data-testid=name]")!.textContent };
  });
  expect(printed).toEqual({ src: "/images/printer.png", shown: true, name: "Printer" });
  expect((await page.pdf()).byteLength).toBeGreaterThan(1000);
});

test("loading the home page prints only the blurry face line to the console", async ({ page }) => {
  const lines: string[] = [];
  page.on("console", (m) => {
    if (!m.text().startsWith("[vite]")) lines.push(`${m.type()}: ${m.text()}`);
  });
  await openHome(page);
  await waitForEntrance(page);
  await page.waitForTimeout(1500);
  expect(lines).toEqual(["log: blurry face"]);
});

test.describe("with a clean profile", () => {
  test.use({ access: "none" });

  for (const path of ["/", "/moon", "/vault", "/arcade", "/projects", "/lab", "/station", "/galaxy", "/garden", "/desk", "/lost", "/inside", "/lighthouse", "/ringline", "/drive-in", "/hyperbolic", "/illusions", "/impossible"])
    test(`no pocket shows on ${path} before anything is found`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState("load");
      await page.waitForTimeout(2500);
      await expect(pocketHost(page)).toHaveCount(0);
    });

  test("reset entire website asks first, then wipes everything and reloads", async ({ page }) => {
    await seedPocket(page, ["lint"], ["lint"]);
    await openHome(page);
    await page.getByTestId("pocket-pouch").click();
    const panel = page.getByTestId("pocket-panel");
    await panel.getByRole("button", { name: "Reset entire website" }).click();
    await expect(panel).toContainText("Are you sure? This will lose all your progress.");
    await panel.getByRole("button", { name: "No" }).click();
    await expect(panel.getByRole("button", { name: "Reset entire website" })).toBeVisible();
    expect(await storedFinds(page)).toEqual(["lint"]);
    await panel.getByRole("button", { name: "Reset entire website" }).click();
    await Promise.all([page.waitForEvent("load"), panel.getByRole("button", { name: "Yes, reset" }).click()]);
    await expect(nameEl(page)).toHaveText("Addison Goolsbee");
    expect(await storedFinds(page)).toEqual([]);
    await page.waitForTimeout(1000);
    await expect(pocketHost(page)).toHaveCount(0);
  });
});

test("finds survive a walk from home to the moon and back", async ({ page }) => {
  test.slow();
  const finds = ["lint", "moon-dust", "word:moon", "big-man"];
  await seedPocket(page, ["lint", "moon-dust"], finds);
  await openHome(page);
  await waitForEntrance(page);
  const moon = page.getByTestId("moon");
  await expect(moon).toHaveAttribute("data-state", "home");
  const box = (await moon.boundingBox())!;
  for (let i = 0; i < 4; i++) {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(250);
  }
  await expect(page).toHaveURL(/\/moon$/, { timeout: 15_000 });
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  expect(await storedFinds(page)).toEqual(expect.arrayContaining(finds));
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
  await page.evaluate(() => document.exitPointerLock());
  await page.getByTestId("moon-home").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(nameEl(page)).toHaveText("Addison Goolsbee");
  await page.waitForTimeout(1000);
  expect(await storedFinds(page)).toEqual(expect.arrayContaining(finds));
  await expect(pocketHost(page)).toHaveAttribute("data-count", String(finds.length));
});
