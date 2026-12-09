import type { Locator, Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { blurb, changelog, navButton, openHome, waitForEntrance } from "../support/site";

const bodies = [
  { id: "moon", toy: "moon", path: "/moon", title: "Moon" },
  { id: "ring", toy: "planet-ring", path: "/projects", title: "Projects" },
  { id: "berry", toy: "planet-berry", path: "/arcade", title: "Arcade" },
];

const label = (page: Page, id: string) => page.getByTestId(`destination-${id}`);
const veil = (page: Page) => page.getByTestId("destination-veil");
const shownLabels = (page: Page) => page.locator("[data-testid^=destination-][data-shown=true]");

async function center(locator: Locator) {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function ready(page: Page) {
  await openHome(page);
  await waitForEntrance(page);
  for (const { toy } of bodies) await expect(page.getByTestId(toy)).toHaveAttribute("data-state", "home");
}

async function watchLabels(page: Page) {
  await page.addInitScript(() => {
    const log = ((window as unknown as { __labels: { seen: string[]; most: number } }).__labels = { seen: [], most: 0 });
    new MutationObserver(() => {
      const shown = [...document.querySelectorAll("[data-testid^=destination-][data-shown=true]")].map((el) => el.getAttribute("data-testid")!);
      log.most = Math.max(log.most, shown.length);
      for (const id of shown) if (!log.seen.includes(id)) log.seen.push(id);
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-shown"] });
  });
  return () => page.evaluate(() => (window as unknown as { __labels: { seen: string[]; most: number } }).__labels);
}

async function quiet(page: Page) {
  const labels = await watchLabels(page);
  await ready(page);
  await expect.poll(async () => (await labels()).seen.length, { timeout: 10_000 }).toBe(3);
  await expect(shownLabels(page)).toHaveCount(0, { timeout: 10_000 });
}

const chipRect = (page: Page, id: string) =>
  label(page, id)
    .locator("> span")
    .evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    });

const apart = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; width: number; height: number }) =>
  a.x + a.w <= b.x || b.x + b.width <= a.x || a.y + a.h <= b.y || b.y + b.height <= a.y;

test.describe("desktop", () => {
  for (const { id, toy, path } of bodies) {
    test(`clicking the ${id} flies into ${path}`, async ({ page }) => {
      await ready(page);
      const { x, y } = await center(page.getByTestId(toy));
      await page.mouse.click(x, y);
      await expect(veil(page)).toBeVisible();
      await expect(page).toHaveURL(path, { timeout: 15_000 });
    });
  }

  test("the labels introduce themselves once, clear of the nav, and then get out of the way", async ({ page }) => {
    await ready(page);
    await expect(shownLabels(page)).toHaveCount(3, { timeout: 6_000 });
    await page.waitForTimeout(600);
    const controls = [page.getByAltText("logo"), navButton(page, "party"), navButton(page, "changelog"), page.getByRole("link", { name: "projects", exact: true })];
    for (const { id } of bodies) {
      const chip = await chipRect(page, id);
      expect(chip.x).toBeGreaterThanOrEqual(0);
      expect(chip.x + chip.w).toBeLessThanOrEqual(page.viewportSize()!.width);
      for (const c of controls) expect(apart(chip, (await c.boundingBox())!)).toBe(true);
    }
    await expect(shownLabels(page)).toHaveCount(0, { timeout: 10_000 });
    await page.getByRole("link", { name: "projects", exact: true }).click();
    await expect(page).toHaveURL("/projects");
    await page.goBack();
    await ready(page);
    await page.waitForTimeout(5_000);
    await expect(shownLabels(page)).toHaveCount(0);
  });

  test("hovering a body pops its label, and a drag throws it without travelling", async ({ page }) => {
    await quiet(page);
    const toy = page.getByTestId("planet-ring");
    const home = await center(toy);
    await page.mouse.move(home.x, home.y);
    await expect(label(page, "ring")).toHaveAttribute("data-shown", "true");
    await expect(label(page, "ring")).toContainText("Projects");
    await expect(label(page, "ring")).toContainText("GitHub commits");
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(home.x - i * 15, home.y - i * 8);
    await expect(toy).toHaveAttribute("data-state", "held");
    await expect(label(page, "ring")).toHaveAttribute("data-shown", "false");
    await page.mouse.up();
    await page.mouse.move(5, 5);
    await expect(toy).toHaveAttribute("data-state", "home", { timeout: 15_000 });
    await page.waitForTimeout(800);
    await expect(page).toHaveURL("/");
    await expect(veil(page)).toBeHidden();
  });

  test("a quick double click bounces a planet but stays home", async ({ page }) => {
    await ready(page);
    const toy = page.getByTestId("planet-berry");
    const { x, y } = await center(toy);
    await page.mouse.click(x, y);
    await page.mouse.click(x, y);
    await expect(toy).toHaveAttribute("data-state", "bouncing");
    await page.waitForTimeout(900);
    await expect(page).toHaveURL("/");
    await expect(veil(page)).toBeHidden();
  });

  test("each body takes keyboard focus with a visible ring and its label, and Enter flies there", async ({ page }) => {
    await quiet(page);
    for (const { id } of bodies) {
      await expect(label(page, id)).toHaveAttribute("tabindex", "0");
      await page.keyboard.press("Shift");
      await label(page, id).focus();
      await expect(label(page, id)).toHaveAttribute("data-shown", "true");
      expect(await label(page, id).evaluate((el) => el.matches(":focus-visible") && getComputedStyle(el).boxShadow !== "none")).toBe(true);
    }
    await label(page, "berry").focus();
    await page.keyboard.press("Enter");
    await expect(veil(page)).toBeVisible();
    await expect(page).toHaveURL("/arcade", { timeout: 15_000 });
  });

  test("the nav projects link matches the other nav buttons and nothing on home points at the vault", async ({ page }) => {
    await ready(page);
    const link = page.getByRole("link", { name: "projects", exact: true });
    const look = (l: Locator) =>
      l.evaluate((el) => {
        const s = getComputedStyle(el);
        return [s.fontFamily, s.fontSize, s.fontWeight, s.color, s.textDecorationLine, s.letterSpacing, s.lineHeight].join("|");
      });
    expect(await look(link)).toBe(await look(navButton(page, "party")));
    expect(Math.round((await link.boundingBox())!.height)).toBe(Math.round((await navButton(page, "party").boundingBox())!.height));
    expect(await page.locator('a[href*="vault"]').count()).toBe(0);
    expect(await page.evaluate(() => document.body.innerText.toLowerCase().includes("vault"))).toBe(false);
  });

  test("the changelog hides the labels and takes the bodies out of the tab order", async ({ page }) => {
    await quiet(page);
    await navButton(page, "changelog").click();
    for (const { id } of bodies) await expect(label(page, id)).toHaveAttribute("tabindex", "-1");
    await changelog(page).getByTestId("changelog-close").click();
    for (const { id } of bodies) await expect(label(page, id)).toHaveAttribute("tabindex", "0");
  });

  test("no world, three.js or physics loads until a body is chosen", async ({ page }) => {
    const heavy: string[] = [];
    page.on("request", (r) => /three|matter|worlds\//.test(r.url()) && heavy.push(r.url()));
    await quiet(page);
    const { x, y } = await center(page.getByTestId("moon"));
    await page.mouse.move(x, y);
    await expect(label(page, "moon")).toHaveAttribute("data-shown", "true");
    expect(heavy).toEqual([]);
  });

  test("the labels stay clear of the card's buttons at 1024x768", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await ready(page);
    await expect(shownLabels(page)).toHaveCount(3, { timeout: 6_000 });
    await page.waitForTimeout(600);
    const controls = [navButton(page, "party"), navButton(page, "changelog"), page.getByRole("link", { name: "projects", exact: true })];
    controls.push(...(await blurb(page).locator("a[href], button").all()));
    for (const { id } of bodies) {
      const chip = await chipRect(page, id);
      for (const c of controls) {
        const box = await c.boundingBox();
        if (box) expect(apart(chip, box)).toBe(true);
      }
    }
  });
});

test("the nav keeps its logo whole at every phone width and shows projects once it fits", async ({ page }) => {
  for (const width of [320, 360, 390, 414]) {
    await page.setViewportSize({ width, height: 800 });
    await openHome(page);
    expect(Math.round((await page.getByAltText("logo").boundingBox())!.width)).toBe(40);
    for (const b of await page.locator(".navbarButton:visible").all()) expect((await b.boundingBox())!.x + (await b.boundingBox())!.width).toBeLessThanOrEqual(width);
    await expect(page.getByRole("link", { name: "projects", exact: true })).toBeVisible({ visible: width >= 400 });
  }
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("travel fades instead of zooming", async ({ page }) => {
    await page.addInitScript(() => {
      const log: string[] = ((window as unknown as { __animated: string[] }).__animated = []);
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (this: Element, ...args: Parameters<Element["animate"]>) {
        log.push(this.classList.contains("sky") ? "sky" : (this.getAttribute("data-testid") ?? ""));
        return animate.apply(this, args);
      };
    });
    await ready(page);
    const { x, y } = await center(page.getByTestId("planet-ring"));
    await page.mouse.click(x, y);
    await page.waitForURL("/projects", { timeout: 15_000 });
    const animated = await page.evaluate(() => (window as unknown as { __animated: string[] }).__animated);
    expect(animated).toContain("destination-veil");
    expect(animated).not.toContain("sky");
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("the labels introduce themselves one at a time", async ({ page }) => {
    const labels = await watchLabels(page);
    await ready(page);
    await expect.poll(async () => (await labels()).seen.length, { timeout: 12_000 }).toBe(3);
    await expect(shownLabels(page)).toHaveCount(0, { timeout: 4_000 });
    expect((await labels()).most).toBe(1);
  });

  test("a tap shows the label and flies into the world", async ({ page }) => {
    await ready(page);
    const { x, y } = await center(page.getByTestId("planet-berry"));
    await page.touchscreen.tap(x, y);
    await expect(label(page, "berry")).toHaveAttribute("data-shown", "true");
    await expect(page).toHaveURL("/arcade", { timeout: 15_000 });
  });

  test("a double tap bounces a planet without travelling", async ({ page }) => {
    await ready(page);
    const toy = page.getByTestId("planet-ring");
    const { x, y } = await center(toy);
    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x, y);
    await expect(toy).toHaveAttribute("data-state", "bouncing");
    await page.waitForTimeout(900);
    await expect(page).toHaveURL("/");
  });
});
