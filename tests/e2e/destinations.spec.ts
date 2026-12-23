import type { Locator, Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { changelog, navButton, openHome, waitForEntrance } from "../support/site";

const bodies = [
  { id: "moon", toy: "moon", path: "/moon", title: "Moon" },
  { id: "ring", toy: "planet-ring", path: "/projects", title: "Projects" },
  { id: "berry", toy: "planet-berry", path: "/arcade", title: "Arcade" },
];

const label = (page: Page, id: string) => page.getByTestId(`destination-${id}`);
const veil = (page: Page) => page.getByTestId("destination-veil");

async function center(locator: Locator) {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const PREFETCH_MS = 3000;

function watchHeavy(page: Page) {
  const heavy: { url: string; at: number; projects: boolean }[] = [];
  let origin = Date.now();
  page.on("framenavigated", (f) => f === page.mainFrame() && (origin = Date.now()));
  page.on("request", (r) => {
    const url = r.url();
    if (!/three|matter|worlds\//.test(url)) return;
    heavy.push({ url, at: Date.now() - origin, projects: /worlds\/projects\/|\/three/.test(url) && !/matter/.test(url) });
  });
  return heavy;
}

async function ready(page: Page) {
  await openHome(page);
  await waitForEntrance(page);
  for (const { toy } of bodies) await expect(page.getByTestId(toy)).toHaveAttribute("data-state", "home");
}

const dim = (page: Page) => page.getByTestId("sky-dim").evaluate((el) => Number(getComputedStyle(el).opacity));

async function knock(page: Page, x: number, y: number, times: number) {
  for (let i = 0; i < times; i++) {
    await page.mouse.click(x, y);
    await page.waitForTimeout(250);
  }
}

test.describe("desktop", () => {
  for (const { id, toy, path } of bodies) {
    test(`clicking the ${id} flies into ${path}`, { tag: "@realtime" }, async ({ page }) => {
      await page.addInitScript(() => {
        const w = window as unknown as { __pushed: unknown[]; __veiled: boolean };
        w.__pushed = [];
        w.__veiled = false;
        new MutationObserver(() => (w.__veiled ||= !!document.querySelector("[data-testid=destination-veil]"))).observe(document, { childList: true, subtree: true });
        const push = history.pushState.bind(history);
        history.pushState = (state, unused, url) => {
          w.__pushed.push(structuredClone(state));
          push(state, unused, url);
        };
      });
      await ready(page);
      const { x, y } = await center(page.getByTestId(toy));
      await knock(page, x, y, id === "moon" ? 4 : 1);
      await expect(page).toHaveURL(path, { timeout: 15_000 });
      expect(await page.evaluate(() => (window as unknown as { __veiled: boolean }).__veiled), "a veil covers the flight").toBe(true);
      const pushed = await page.evaluate(() => (window as unknown as { __pushed: { handoff?: unknown }[] }).__pushed.map((s) => s?.handoff));
      expect(pushed).toContainEqual({ edge: `home-${id}`, offset: [0, 0, 0], yaw: 0, pitch: 0, velocity: [0, 0, 0] });
    });
  }

  test("hovering a body shows no label", async ({ page }) => {
    await ready(page);
    for (const { toy, title } of bodies) {
      const { x, y } = await center(page.getByTestId(toy));
      await page.mouse.move(x, y);
      await page.waitForTimeout(500);
      expect(await page.evaluate(() => document.documentElement.style.cursor)).toBe("grab");
      expect(await page.getByTestId("destinations").innerText()).not.toContain(title);
    }
  });

  test("each click on the moon pulls it closer and dims the sky, and the fourth carries you in", { tag: "@realtime" }, async ({ page }) => {
    await ready(page);
    const moon = page.getByTestId("moon");
    const { x, y } = await center(moon);
    await expect(moon).toHaveAttribute("data-near", "0");
    const width = (await moon.boundingBox())!.width;
    expect(await dim(page)).toBe(0);
    let last = { width, dim: 0 };
    for (let i = 1; i <= 3; i++) {
      await page.mouse.click(x, y);
      await expect(moon).toHaveAttribute("data-near", String(i));
      await page.mouse.move(5, 5);
      await expect(moon).toHaveAttribute("data-state", "home");
      await expect.poll(async () => (await moon.boundingBox())!.width).toBeGreaterThan(last.width * 1.08);
      await expect.poll(() => dim(page)).toBeGreaterThan(last.dim + 0.1);
      await page.waitForTimeout(500);
      last = { width: (await moon.boundingBox())!.width, dim: await dim(page) };
    }
    await expect(moon).toHaveAttribute("data-state", "home");
    expect(await page.evaluate(() => document.querySelector('[data-testid="moon"]')!.hasAttribute("data-crack"))).toBe(false);
    await expect(page).toHaveURL("/");
    await expect(veil(page)).toBeHidden();
    await page.mouse.click(x, y);
    await expect(veil(page)).toBeVisible();
    await expect(page).toHaveURL("/moon", { timeout: 15_000 });
  });

  test("a slow visitor clicking the moon every 4 s still gets there", async ({ page }) => {
    await page.clock.install();
    await ready(page);
    const moon = page.getByTestId("moon");
    const { x, y } = await center(moon);
    for (let i = 1; i <= 3; i++) {
      await page.mouse.click(x, y);
      await expect(moon).toHaveAttribute("data-near", String(i));
      await page.clock.fastForward(4000);
      await expect(moon).toHaveAttribute("data-near", String(i));
    }
    await page.mouse.click(x, y);
    await expect(page).toHaveURL("/moon", { timeout: 15_000 });
  });

  test("left alone 8 s, the moon eases back one step at a time and the sky with it", { tag: "@realtime" }, async ({ page }) => {
    await page.clock.install();
    await ready(page);
    const moon = page.getByTestId("moon");
    const { x, y } = await center(moon);
    await knock(page, x, y, 3);
    await expect(moon).toHaveAttribute("data-near", "3");
    await page.clock.fastForward(7000);
    await expect(moon).toHaveAttribute("data-near", "3");
    for (const near of [2, 1, 0]) {
      await page.clock.fastForward(near === 2 ? 1100 : 1300);
      await expect(moon).toHaveAttribute("data-near", String(near));
    }
    await page.clock.fastForward(1000);
    await expect.poll(() => dim(page)).toBe(0);
    await page.mouse.click(x, y);
    await expect(moon).toHaveAttribute("data-near", "1");
    await page.waitForTimeout(800);
    await expect(page).toHaveURL("/");
    await expect(veil(page)).toBeHidden();
  });

  test("a drag throws a body without travelling", async ({ page }) => {
    await ready(page);
    const toy = page.getByTestId("planet-ring");
    const home = await center(toy);
    await page.mouse.move(home.x, home.y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(home.x - i * 15, home.y - i * 8);
    await expect(toy).toHaveAttribute("data-state", "held");
    await page.mouse.up();
    await page.mouse.move(5, 5);
    await expect(toy).toHaveAttribute("data-state", "rest", { timeout: 15_000 });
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

  test("each body takes keyboard focus with a visible ring, and Enter flies there", { tag: "@realtime" }, async ({ page }) => {
    await ready(page);
    for (const { id } of bodies) {
      await expect(label(page, id)).toHaveAttribute("tabindex", "0");
      await page.keyboard.press("Shift");
      await label(page, id).focus();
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

  test("the changelog takes the bodies out of the tab order", async ({ page }) => {
    await ready(page);
    await navButton(page, "changelog").click();
    for (const { id } of bodies) await expect(label(page, id)).toHaveAttribute("tabindex", "-1");
    await changelog(page).getByTestId("changelog-close").click();
    for (const { id } of bodies) await expect(label(page, id)).toHaveAttribute("tabindex", "0");
  });

  test("no world, three.js or physics loads until a body is chosen, except the projects prefetch after its delay", { tag: "@realtime" }, async ({ page }) => {
    const heavy = watchHeavy(page);
    await ready(page);
    const { x, y } = await center(page.getByTestId("moon"));
    await page.mouse.move(x, y);
    await page.waitForTimeout(500);
    expect(heavy.filter((r) => !r.projects || r.at < PREFETCH_MS).map((r) => r.url)).toEqual([]);
  });

  test("with data saving on, nothing heavy loads at all", async ({ page }) => {
    await page.addInitScript(() => {
      const net = (navigator as Navigator & { connection?: object }).connection;
      if (net) Object.defineProperty(net, "saveData", { get: () => true });
      else Object.defineProperty(navigator, "connection", { get: () => ({ saveData: true }) });
    });
    const heavy = watchHeavy(page);
    await ready(page);
    const { x, y } = await center(page.getByTestId("moon"));
    await page.mouse.move(x, y);
    await page.waitForTimeout(PREFETCH_MS + 1500);
    expect(heavy.map((r) => r.url)).toEqual([]);
  });
});

test("the nav keeps its logo whole and projects in reach at every phone width", async ({ page }) => {
  for (const width of [320, 360, 390, 414]) {
    await page.setViewportSize({ width, height: 800 });
    await openHome(page);
    expect(Math.round((await page.getByAltText("logo").boundingBox())!.width)).toBe(40);
    for (const b of await page.locator(".navbarButton:visible").all()) expect((await b.boundingBox())!.x + (await b.boundingBox())!.width).toBeLessThanOrEqual(width);
    await expect(page.getByRole("link", { name: "projects", exact: true })).toBeVisible();
  }
});

test("arriving from the galaxy through the card settles the page from a zoom", async ({ page }) => {
  await page.goto("/pocket-test");
  await page.evaluate(() => {
    const state = { handoff: { edge: "card", offset: [0, 0, 0], yaw: 0, pitch: 0, velocity: [0, 0, 0] } };
    history.pushState(state, "", "/");
    dispatchEvent(new PopStateEvent("popstate", { state }));
  });
  const sky = page.locator(".sky");
  await expect(sky).toHaveAttribute("data-arrival", "card");
  await expect.poll(() => sky.evaluate((el) => el.getAnimations().map((a) => (a.effect as KeyframeEffect).getKeyframes()[0].transform)), { intervals: [50] }).toContain("scale(2.8)");
  await expect(sky).not.toHaveAttribute("data-arrival", "card");
  expect(await sky.evaluate((el) => getComputedStyle(el).transform)).toBe("none");
  await expect(page.getByTestId("blurb")).toBeVisible();
});

test.describe("before the moon is known", () => {
  test.use({ access: "none" });

  test("clicks do nothing to the moon, and it shakes the moment its key arrives", async ({ page, context }) => {
    await openHome(page);
    await waitForEntrance(page);
    const moon = page.getByTestId("moon");
    await expect(moon).toHaveAttribute("data-state", "home");
    const { x, y } = await center(moon);
    const width = (await moon.boundingBox())!.width;
    await knock(page, x, y, 4);
    await page.waitForTimeout(600);
    await expect(page).toHaveURL("/");
    await expect(moon).toHaveAttribute("data-state", "home", { timeout: 5_000 });
    await expect(moon).toHaveAttribute("data-near", "0");
    await page.mouse.move(5, 5);
    await expect.poll(async () => (await moon.boundingBox())!.width).toBeLessThan(width * 1.02);
    expect(await dim(page)).toBe(0);
    const other = await context.newPage();
    await other.goto("/pocket-test");
    await other.evaluate(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon"] })));
    await page.bringToFront();
    await expect(moon).toHaveAttribute("data-state", "bouncing");
    await expect(moon).toHaveAttribute("data-near", "0");
  });
});

test.describe("before the arcade is earned", () => {
  test.use({ access: "none" });

  test("there is no arcade planet to see, click or tab to, and it appears and flies once its key arrives", async ({ page, context }) => {
    await openHome(page);
    await waitForEntrance(page);
    await expect(page.getByTestId("moon")).toHaveAttribute("data-state", "home");
    await expect(page.getByTestId("planet-berry")).toHaveCount(0);
    await expect(page.getByTestId("destination-berry")).toHaveCount(0);
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => document.activeElement?.getAttribute("href"))).not.toBe("/arcade");
    }
    const other = await context.newPage();
    await other.goto("/pocket-test");
    await other.evaluate(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["arcade"] })));
    await other.close();
    const berry = page.getByTestId("planet-berry");
    await expect(berry).toHaveAttribute("data-state", "home");
    await expect(page.getByTestId("destination-berry")).toHaveCount(1);
    await page.waitForTimeout(1200);
    const { x, y } = await center(berry);
    await page.mouse.click(x, y);
    await expect(page).toHaveURL("/arcade", { timeout: 15_000 });
  });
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

  test("a tap flies into the world", async ({ page }) => {
    await ready(page);
    const { x, y } = await center(page.getByTestId("planet-berry"));
    await page.touchscreen.tap(x, y);
    await expect(page).toHaveURL("/arcade", { timeout: 15_000 });
  });

  for (const sandwich of [false, true]) {
    test(`four taps on the moon fly there as ${sandwich ? "the sandwich" : "Addison"}`, async ({ page }) => {
      await ready(page);
      if (sandwich) {
        const name = await center(page.getByTestId("name"));
        await page.touchscreen.tap(name.x, name.y);
        await expect(page.getByTestId("name")).toHaveText("Sandwich");
        await page.waitForTimeout(1200);
      }
      const { x, y } = await center(page.getByTestId("moon"));
      const underCard = () => page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest("[data-testid=blurb]"), [x, y]);
      await expect.poll(underCard, { message: "the card does not reach over the moon" }).toBe(false);
      for (let i = 0; i < 4; i++) {
        await page.touchscreen.tap(x, y);
        await page.waitForTimeout(250);
      }
      await expect(page).toHaveURL("/moon", { timeout: 15_000 });
    });
  }

  test("taps 4 s apart on the moon still fly there", async ({ page }) => {
    await page.clock.install();
    await ready(page);
    const moon = page.getByTestId("moon");
    const { x, y } = await center(moon);
    for (let i = 1; i <= 3; i++) {
      await page.touchscreen.tap(x, y);
      await expect(moon).toHaveAttribute("data-near", String(i));
      await page.clock.fastForward(4000);
    }
    await page.touchscreen.tap(x, y);
    await expect(page).toHaveURL("/moon", { timeout: 15_000 });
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
