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

async function ready(page: Page) {
  await openHome(page);
  await waitForEntrance(page);
  for (const { toy } of bodies) await expect(page.getByTestId(toy)).toHaveAttribute("data-state", "home");
}

async function crackLight(page: Page) {
  const box = (await page.getByTestId("moon").boundingBox())!;
  const png = await page.screenshot({ clip: { x: box.x - box.width * 0.2, y: box.y - box.height * 0.2, width: box.width * 1.4, height: box.height * 1.4 } });
  return page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const g = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height }).getContext("2d")!;
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, img.width, img.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i] - d[i + 2] > 70) n++;
    return n;
  }, `data:image/png;base64,${png.toString("base64")}`);
}

async function knock(page: Page, x: number, y: number, times: number) {
  for (let i = 0; i < times; i++) {
    await page.mouse.click(x, y);
    await page.waitForTimeout(250);
  }
}

test.describe("desktop", () => {
  for (const { id, toy, path } of bodies) {
    test(`clicking the ${id} flies into ${path}`, async ({ page }) => {
      await page.addInitScript(() => {
        const w = window as unknown as { __pushed: unknown[] };
        w.__pushed = [];
        const push = history.pushState.bind(history);
        history.pushState = (state, unused, url) => {
          w.__pushed.push(structuredClone(state));
          push(state, unused, url);
        };
      });
      await ready(page);
      const { x, y } = await center(page.getByTestId(toy));
      await knock(page, x, y, id === "moon" ? 4 : 1);
      await expect(veil(page)).toBeVisible();
      await expect(page).toHaveURL(path, { timeout: 15_000 });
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

  test("the moon takes four knocks to fly into, each one shaking it harder and cracking it wider", async ({ page }) => {
    await ready(page);
    const moon = page.getByTestId("moon");
    const { x, y } = await center(moon);
    await expect(moon).toHaveAttribute("data-crack", "1");
    const light = await crackLight(page);
    for (let i = 1; i <= 3; i++) {
      await page.mouse.click(x, y);
      await expect(moon).toHaveAttribute("data-state", "bouncing");
      await expect(moon).toHaveAttribute("data-crack", String(1 + i));
      await page.waitForTimeout(300);
    }
    expect(await crackLight(page)).toBeGreaterThan(light * 1.5);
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
      await expect(moon).toHaveAttribute("data-crack", String(1 + i));
      await page.clock.fastForward(4000);
      await expect(moon).toHaveAttribute("data-crack", String(1 + i));
    }
    await page.mouse.click(x, y);
    await expect(page).toHaveURL("/moon", { timeout: 15_000 });
  });

  test("left alone 8 s, the crack heals one step at a time", async ({ page }) => {
    await page.clock.install();
    await ready(page);
    const moon = page.getByTestId("moon");
    const { x, y } = await center(moon);
    await knock(page, x, y, 3);
    await expect(moon).toHaveAttribute("data-crack", "4");
    await page.clock.fastForward(7000);
    await expect(moon).toHaveAttribute("data-crack", "4");
    for (const crack of [3, 2, 1]) {
      await page.clock.fastForward(crack === 3 ? 1100 : 1300);
      await expect(moon).toHaveAttribute("data-crack", String(crack));
    }
    await page.mouse.click(x, y);
    await expect(moon).toHaveAttribute("data-crack", "2");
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

  test("each body takes keyboard focus with a visible ring, and Enter flies there", async ({ page }) => {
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

  test("no world, three.js or physics loads until a body is chosen", async ({ page }) => {
    const heavy: string[] = [];
    page.on("request", (r) => /three|matter|worlds\//.test(r.url()) && heavy.push(r.url()));
    await ready(page);
    const { x, y } = await center(page.getByTestId("moon"));
    await page.mouse.move(x, y);
    await page.waitForTimeout(500);
    expect(heavy).toEqual([]);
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

  test("clicks do nothing to the moon, and it cracks with a shake the moment its key arrives", async ({ page, context }) => {
    await openHome(page);
    await waitForEntrance(page);
    const moon = page.getByTestId("moon");
    await expect(moon).toHaveAttribute("data-state", "home");
    const { x, y } = await center(moon);
    await knock(page, x, y, 4);
    await page.waitForTimeout(600);
    await expect(page).toHaveURL("/");
    await expect(moon).toHaveAttribute("data-state", "home", { timeout: 5_000 });
    await expect(moon).toHaveAttribute("data-crack", "0");
    const dark = await crackLight(page);
    const other = await context.newPage();
    await other.goto("/pocket-test");
    await other.evaluate(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon"] })));
    await expect(moon).toHaveAttribute("data-state", "bouncing");
    await expect(moon).toHaveAttribute("data-crack", "1");
    await page.waitForTimeout(600);
    expect(await crackLight(page)).toBeGreaterThan(dark + 30);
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
      await expect(moon).toHaveAttribute("data-crack", String(1 + i));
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
