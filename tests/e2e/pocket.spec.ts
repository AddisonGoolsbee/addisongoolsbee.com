import { test, expect } from "../support/fixtures";
import type { Page } from "@playwright/test";

const host = (page: Page) => page.getByTestId("pocket");
const pouch = (page: Page) => page.getByTestId("pocket-pouch");
const items = (page: Page) => host(page).getAttribute("data-items");

async function fresh(page: Page, path: string) {
  await page.goto(path);
  await page.evaluate(() => localStorage.removeItem("pocket"));
  await page.goto(path);
  await expect(pouch(page)).toBeVisible();
}

async function shake(page: Page) {
  const box = (await pouch(page).boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 0; i < 8; i++) await page.mouse.move(x + (i % 2 ? -45 : 45), y - 8, { steps: 2 });
  await page.mouse.up();
}

const threeLoaded = (page: Page) =>
  page.evaluate(() => performance.getEntriesByType("resource").some((e) => /\/three(\.module)?\.js|deps\/three/.test(e.name)));

async function dismiss(page: Page, id: string) {
  await expect(page.getByTestId("pocket-reveal")).toHaveAttribute("data-id", id);
  await page.getByTestId("pocket-reveal-ok").click();
  await expect(page.getByTestId("pocket-reveal")).toHaveCount(0);
}

async function open(page: Page) {
  if ((await host(page).getAttribute("data-open")) !== "1") await pouch(page).click();
  await expect(page.getByTestId("pocket-panel")).toBeVisible();
}

async function combine(page: Page, a: string, b: string) {
  await open(page);
  await page.getByTestId(`pocket-item-${a}`).click();
  await page.getByTestId(`pocket-item-${b}`).click();
}

async function hold(page: Page, id: string) {
  await open(page);
  await page.getByTestId(`pocket-item-${id}`).click();
  await page.getByTestId("pocket-hold").click();
  await expect(host(page)).toHaveAttribute("data-held", id);
}

test.describe("the pocket", () => {
  test("sits small in the home corner and loads nothing heavy until opened", async ({ page }) => {
    await fresh(page, "/");
    const box = (await pouch(page).boundingBox())!;
    expect(box.width).toBeLessThanOrEqual(64);
    expect(box.x).toBeLessThan(40);
    expect(box.y + box.height).toBeGreaterThan(900 - 80);
    await expect(host(page)).toHaveAttribute("data-anchor", "bl");
    expect(await threeLoaded(page)).toBe(false);
    await pouch(page).click();
    await expect(page.getByTestId("pocket-panel")).toBeVisible();
    await expect(page.getByTestId("pocket-tally")).toContainText("00");
    expect(await threeLoaded(page)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("pocket-panel")).toHaveCount(0);
  });

  test("shaking the pouch drops lint with a reveal that flies back in", async ({ page }) => {
    await fresh(page, "/");
    await shake(page);
    await expect(page.getByTestId("pocket-reveal")).toHaveAttribute("data-id", "lint");
    await expect(host(page)).toHaveAttribute("data-items", "lint");
    await expect(page.getByTestId("pocket-reveal-number")).toHaveText("No. 01");
    await page.getByTestId("pocket-reveal-ok").click();
    await expect(page.getByTestId("pocket-reveal")).toHaveCount(0);
    await shake(page);
    await expect(page.getByTestId("pocket-bubble")).toHaveText("Just more lint.");
    await expect(host(page)).toHaveAttribute("data-count", "1");
  });

  test("keyboard opens, closes and shakes the pouch", async ({ page }) => {
    await fresh(page, "/pocket-test");
    await pouch(page).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("pocket-panel")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("pocket-panel")).toHaveCount(0);
    await pouch(page).focus();
    for (let i = 0; i < 6; i++) await page.keyboard.press(i % 2 ? "ArrowLeft" : "ArrowRight");
    await expect(host(page)).toHaveAttribute("data-items", "lint");
  });

  test("dragging one item onto another combines them, and a bad pair says so", async ({ page }) => {
    await fresh(page, "/pocket-test");
    for (const id of ["feather", "hammer", "token"]) {
      await page.getByTestId(`pt-find-${id}`).click();
      await dismiss(page, id);
    }
    await open(page);
    await combine(page, "token", "hammer");
    await expect(page.getByTestId("pocket-tip")).toHaveText("Nothing happens.");
    const a = (await page.getByTestId("pocket-item-feather").boundingBox())!;
    const b = (await page.getByTestId("pocket-item-hammer").boundingBox())!;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
    await page.mouse.up();
    await dismiss(page, "drop-kit");
    await expect(host(page)).toHaveAttribute("data-items", "token drop-kit");
  });

  test("the whole chain runs end to end into the pocket universe and back", async ({ page }) => {
    test.slow();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await fresh(page, "/pocket-test");
    await shake(page);
    await dismiss(page, "lint");
    for (const id of ["token", "moon-dust", "hammer", "chart-left", "feather", "watch", "chart-right"]) {
      await page.getByTestId(`pt-find-${id}`).click();
      await dismiss(page, id);
    }

    await hold(page, "token");
    await page.getByTestId("pt-world-station").click();
    await page.getByTestId("pt-place-station-vending").click();
    await dismiss(page, "ice");

    await combine(page, "lint", "ice");
    await expect(page.getByTestId("pocket-tip")).toHaveText("Wrong dust. This dust came out of a pocket.");
    await combine(page, "moon-dust", "ice");
    await dismiss(page, "comet");
    await combine(page, "feather", "hammer");
    await dismiss(page, "drop-kit");
    await combine(page, "chart-left", "chart-right");
    await dismiss(page, "chart");

    await hold(page, "drop-kit");
    await page.getByTestId("pt-world-moon").click();
    await dismiss(page, "proof");

    await hold(page, "comet");
    await page.getByTestId("pt-world-projects").click();
    await dismiss(page, "comet-tail");

    await hold(page, "watch");
    await page.getByTestId("pt-world-vault").click();
    await page.getByTestId("pt-place-vault-version-door").click();
    await dismiss(page, "running-watch");

    await combine(page, "comet-tail", "proof");
    await dismiss(page, "bent-light");
    await combine(page, "bent-light", "running-watch");
    await dismiss(page, "spacetime");

    await page.getByTestId("pt-find-feather").click();
    await expect(page.getByTestId("pocket-bubble")).toHaveText("Lab Feather, again.");
    await combine(page, "lint", "feather");
    await dismiss(page, "duster");
    await hold(page, "duster");
    await page.getByTestId("pt-world-projects").click();
    await dismiss(page, "polished-sky");

    await hold(page, "spacetime");
    await expect(page.getByTestId("pocket-bubble")).toContainText("Whatever is missing");
    await page.getByTestId("pt-place-projects-missing-star").click();
    const universe = page.getByTestId("pocket-universe");
    await expect(universe).toHaveAttribute("data-ready", "1", { timeout: 15_000 });
    await expect(universe).toHaveAttribute("data-bodies", "20");
    const colors = await page.evaluate(
      () =>
        new Promise<number>((resolve) =>
          requestAnimationFrame(() => {
            const source = document
              .querySelector("[data-testid=pocket]")!
              .shadowRoot!.querySelector<HTMLCanvasElement>("[data-testid=pocket-universe-canvas]")!;
            const probe = document.createElement("canvas");
            probe.width = 48;
            probe.height = 30;
            const ctx = probe.getContext("2d")!;
            ctx.drawImage(source, 0, 0, 48, 30);
            const data = ctx.getImageData(0, 0, 48, 30).data;
            const seen = new Set<number>();
            for (let i = 0; i < data.length; i += 4) if (data[i + 3]) seen.add(((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4));
            resolve(seen.size);
          }),
        ),
    );
    expect(colors).toBeGreaterThan(8);

    await page.getByTestId("pocket-universe-dive").focus();
    await page.keyboard.press("Enter");
    await expect(universe).toHaveAttribute("data-level", "1", { timeout: 10_000 });
    await page.keyboard.press("Escape");
    await expect(universe).toHaveCount(0);
    await dismiss(page, "all-the-way-down");
    await expect(host(page)).toHaveAttribute("data-count", "21");

    await open(page);
    await expect(page.getByTestId("pocket-unlock-pocket-universe")).toBeEnabled();
    await expect(page.getByTestId("pocket-tally")).toContainText("21");
    await expect(page.getByTestId("pocket-tally")).not.toContainText("of 21");
  });

  test("remembers the pocket across reloads and shrugs off a broken store", async ({ page }) => {
    await fresh(page, "/pocket-test");
    await page.getByTestId("pt-find-watch").click();
    await dismiss(page, "watch");
    await page.reload();
    await expect(host(page)).toHaveAttribute("data-items", "watch");
    await page.evaluate(() => localStorage.setItem("pocket", "{not json"));
    await page.reload();
    await expect(host(page)).toHaveAttribute("data-count", "0");
    await page.evaluate(() => localStorage.setItem("pocket", JSON.stringify({ v: 9, items: ["x"] })));
    await page.reload();
    await expect(host(page)).toHaveAttribute("data-count", "0");
  });

  test("moves to the top right in a world, hides on past versions and cleans up after itself", async ({ page }) => {
    await page.goto("/pocket-test");
    await page.evaluate(() => localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["lint"], found: ["lint"], held: null })));
    await page.goto("/arcade");
    await expect(host(page)).toHaveAttribute("data-anchor", "tr");
    await expect(host(page)).toHaveAttribute("data-world", "arcade");
    const box = (await pouch(page).boundingBox())!;
    expect(box.x + box.width).toBeGreaterThan(1440 - 90);
    expect(box.y).toBeGreaterThan(60);
    await pouch(page).click();
    await expect(page.getByTestId("pocket-stage")).toHaveCount(1);
    await page.getByTestId("pocket-close").click();
    await expect(page.getByTestId("pocket-stage")).toHaveCount(0, { timeout: 5_000 });
    await page.getByTestId("arcade-home").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(host(page)).toHaveAttribute("data-world", "home");
    await expect(host(page)).toHaveAttribute("data-anchor", "bl");
    await page.goto("/v1_2");
    await expect(page.locator("[data-testid=pocket]")).toHaveCount(0);
  });

  test("fits a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await fresh(page, "/pocket-test");
    await page.getByTestId("pt-find-token").click();
    await dismiss(page, "token");
    await open(page);
    const panel = (await page.getByTestId("pocket-panel").boundingBox())!;
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(390);
    expect(panel.y).toBeGreaterThanOrEqual(0);
    await page.getByTestId("pocket-item-token").click();
    await page.getByTestId("pocket-hold").click();
    await expect(page.getByTestId("pocket-held")).toBeVisible();
    await page.getByTestId("pocket-held").click();
    await expect(host(page)).toHaveAttribute("data-held", "");
  });
});
