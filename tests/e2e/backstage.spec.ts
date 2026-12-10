import { test, expect, DEV_COUNTER_PATH, HIGH_FIVES_AFTER, HIGH_FIVES_BEFORE } from "../support/fixtures";
import type { Page } from "@playwright/test";
import { DEFAULT_NAME, changelog, nameEl, navButton, openHome, typeSecret } from "../support/site";

const SETTLE = { timeout: 45_000 };

const corner = (page: Page) => page.getByTestId("backstage-corner");
const rig = (page: Page) => page.getByTestId("backstage");

const signature = (page: Page) =>
  page.evaluate(() => {
    const swaying: Record<string, string[]> = { path: ["d"], circle: ["cx", "cy", "opacity"], g: ["transform"], button: ["style"] };
    const live = (el: Element) => (el.closest("[data-collapse=cord]") ? swaying[el.tagName.toLowerCase()] ?? [] : []);
    const walk = (el: Element): string => {
      if (el.classList.contains("bs-own")) return "";
      const skip = live(el);
      const attrs = [...el.attributes]
        .filter((a) => !skip.includes(a.name))
        .map((a) => `${a.name}=${a.value}`)
        .sort()
        .join(" ");
      const kids = [...el.childNodes]
        .map((n) => (n.nodeType === Node.ELEMENT_NODE ? walk(n as Element) : n.nodeType === Node.TEXT_NODE ? JSON.stringify(n.textContent) : ""))
        .join("");
      return `<${el.tagName} ${attrs}>${kids}</${el.tagName}>`;
    };
    return {
      tree: walk(document.querySelector(".sky")!),
      headStyles: document.head.querySelectorAll("style").length,
      bodyChildren: [...document.body.children].filter((el) => !el.classList.contains("bs-own")).length,
    };
  });

const leftovers = (page: Page) =>
  page.evaluate(() => ({
    own: [...document.querySelectorAll(".bs-own")].map((el) => el.getAttribute("data-testid")),
    rootClasses: [...document.querySelector(".sky")!.classList].filter((c) => c.startsWith("bs-")),
    rootStyle: document.querySelector(".sky")!.getAttribute("style"),
    wings: document.querySelector(".sky")!.parentElement!.getAttribute("class"),
  }));

async function turnAround(page: Page) {
  await corner(page).focus();
  await page.keyboard.press("Enter");
  await expect(corner(page)).toHaveAttribute("data-state", "back", SETTLE);
  await expect(rig(page)).toHaveAttribute("data-state", "back");
}

async function turnBack(page: Page) {
  await page.keyboard.press("Escape");
  await expect(corner(page)).toHaveAttribute("data-state", "front", SETTLE);
  await expect(rig(page)).toHaveCount(0);
}

async function expectUntouched(page: Page, before: Awaited<ReturnType<typeof signature>>) {
  expect(await signature(page)).toEqual(before);
  expect(await leftovers(page)).toEqual({ own: ["backstage-corner"], rootClasses: [], rootStyle: null, wings: null });
}

test.beforeEach(() => test.slow());

test("the lifted corner turns the page around to a lit stage set and back", async ({ page }) => {
  await openHome(page);
  await expect(corner(page)).toBeInViewport();
  await expect(corner(page)).toHaveAttribute("data-state", "front");
  await turnAround(page);

  const pinholes = page.getByTestId("backstage-pinholes-left");
  await expect(pinholes).toBeAttached();
  const lit = await pinholes.evaluate((canvas: HTMLCanvasElement) => {
    const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count++;
    return count;
  });
  expect(lit).toBeGreaterThan(100);
  await expect(page.getByTestId("backstage-stage-door")).toBeVisible();
  await expect(page.getByTestId("backstage-tally")).toHaveAttribute("data-value", String(HIGH_FIVES_BEFORE));
  await expect(page.getByText("STARS,", { exact: false }).first()).toBeAttached();

  await turnBack(page);
  await expect(corner(page)).toBeFocused();
});

test("the page under the sky is structurally identical after a turn and everything still works", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith(`${DEV_COUNTER_PATH}/`)) calls.push(`${request.method()} ${url.pathname.slice(DEV_COUNTER_PATH.length)}`);
  });
  await openHome(page);
  await expect(page.getByText(`${HIGH_FIVES_BEFORE.toLocaleString("en-US")} global high fives`)).toBeVisible();
  const before = await signature(page);

  await turnAround(page);
  await turnBack(page);
  await expectUntouched(page, before);
  expect(calls.filter((c) => c.startsWith("POST"))).toEqual([]);

  await page.getByRole("button", { name: "High five" }).click();
  await expect(page.getByText(`${HIGH_FIVES_AFTER.toLocaleString("en-US")} global high fives`)).toBeVisible();
  expect(calls.filter((c) => c.startsWith("POST"))).toEqual(["POST /hit/highfive"]);

  await nameEl(page).click();
  await expect(nameEl(page)).toHaveText("Sandwich");
  await nameEl(page).click();
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);

  await typeSecret(page, "hello");
  await expect(page.getByTestId("secret-typing-text")).toHaveText("hello");
  await page.keyboard.press("Escape");

  await navButton(page, "changelog").click();
  await expect(changelog(page)).toBeVisible();
  await changelog(page).getByTestId("changelog-close").click();
  await expect(changelog(page)).toHaveCount(0);
});

test("dragging the corner turns the page by hand and a drag from the back corner returns it", async ({ page }) => {
  await openHome(page);
  const before = await signature(page);
  const box = (await corner(page).boundingBox())!;
  const y = box.y + box.height / 2;
  const x0 = box.x + box.width / 2;
  const span = 0.75 * page.viewportSize()!.width;

  await page.mouse.move(x0, y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(x0 - (span * 0.65 * i) / 12, y);
  await expect(corner(page)).toHaveAttribute("data-state", "turning");
  expect(await page.locator(".sky").evaluate((el: HTMLElement) => el.style.transform)).toContain("rotateY(-");
  await page.waitForTimeout(250);
  await page.mouse.move(x0 - span * 0.65 - 1, y);
  await page.mouse.up();
  await expect(corner(page)).toHaveAttribute("data-state", "back", SETTLE);

  const back = (await page.getByTestId("backstage-back-corner").boundingBox())!;
  const bx = back.x + back.width / 2;
  const by = back.y + back.height / 2;
  await page.mouse.move(bx, by);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(bx + (span * 0.65 * i) / 12, by);
  await page.waitForTimeout(250);
  await page.mouse.move(bx + span * 0.65 + 1, by);
  await page.mouse.up();
  await expect(corner(page)).toHaveAttribute("data-state", "front", SETTLE);
  await expectUntouched(page, before);
});

test("a breaker switch changes the front of the page and is restored when it turns back", async ({ page }) => {
  await openHome(page);
  const before = await signature(page);
  const starVisibility = () => page.locator(".sky .star").first().evaluate((el) => getComputedStyle(el).visibility);
  expect(await starVisibility()).toBe("visible");

  await turnAround(page);
  const lamp = page.getByTestId("breaker-stars");
  await expect(lamp).toHaveAttribute("aria-checked", "true");
  await lamp.click();
  await expect(lamp).toHaveAttribute("aria-checked", "false");
  await expect(page.locator(".sky")).toHaveClass(/bs-stars-off/);
  expect(await starVisibility()).toBe("hidden");

  await page.getByTestId("breaker-house").click();
  await expect(page.locator(".sky")).toHaveClass(/bs-house/);

  await turnBack(page);
  expect(await starVisibility()).toBe("visible");
  await expectUntouched(page, before);
});

test("the stage door opens onto the vault and leaving cleans up everything", async ({ page }) => {
  await openHome(page);
  await turnAround(page);
  await page.getByTestId("backstage-stage-door").click();
  await page.waitForURL("**/vault", SETTLE);
  expect(new URL(page.url()).pathname).toBe("/vault");
  expect(await page.evaluate(() => document.querySelectorAll(".bs-own, .bs-rig, .bs-hall").length)).toBe(0);
  expect(await page.evaluate(() => document.querySelector("[class*=bs-turning]"))).toBeNull();

  await page.goBack();
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
  await expect(corner(page)).toHaveAttribute("data-state", "front");
  expect(await leftovers(page)).toEqual({ own: ["backstage-corner"], rootClasses: [], rootStyle: null, wings: null });
});

test("stops polling the tally once the page faces front again", async ({ page }) => {
  const reads: number[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === `${DEV_COUNTER_PATH}/get/highfive`) reads.push(Date.now());
  });
  await openHome(page);
  await turnAround(page);
  await expect.poll(() => reads.length).toBeGreaterThanOrEqual(2);
  await turnBack(page);
  const settled = reads.length;
  await page.waitForTimeout(11_000);
  expect(reads.length).toBe(settled);
});

test("the swing pauses while the tab is hidden and finishes when it returns", async ({ page }) => {
  await openHome(page);
  const setHidden = (hidden: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, "hidden", { value: hidden, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  const transform = () => page.locator(".sky").evaluate((el: HTMLElement) => el.style.transform);
  await corner(page).focus();
  await page.keyboard.press("Enter");
  const angle = async () => -Number(/rotateY\(([^)]*)rad\)/.exec(await transform())?.[1]);
  await expect.poll(async () => (await angle()) > 0.05 && (await angle()) < 2.8, { intervals: [10] }).toBe(true);
  await setHidden(true);
  const paused = await transform();
  await page.waitForTimeout(600);
  expect(await transform()).toBe(paused);
  await setHidden(false);
  await expect(corner(page)).toHaveAttribute("data-state", "back", SETTLE);
  await turnBack(page);
});

test("an open changelog makes the corner politely unavailable", async ({ page }) => {
  await openHome(page);
  await navButton(page, "changelog").click();
  await expect(changelog(page)).toBeVisible();
  await expect(corner(page)).toHaveAttribute("aria-hidden", "true");
  expect(await corner(page).evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
  await changelog(page).getByTestId("changelog-close").click();
  await expect(corner(page)).toHaveAttribute("aria-hidden", "false");
  await turnAround(page);
  await turnBack(page);
});

test("party mode turns around with the party still going", async ({ page }) => {
  await openHome(page);
  await navButton(page, "party").click();
  await expect(page.getByTestId("party-container")).toBeAttached();
  await turnAround(page);
  await turnBack(page);
  await expect(page.getByTestId("party-container")).toBeAttached();
  await navButton(page, "party").click();
  await expect(page.getByTestId("party-container")).toHaveCount(0);
});

test("the cord and the planets stand aside while the page is turned around", async ({ page }) => {
  const cord = page.locator('[data-collapse="cord"]');
  await openHome(page);
  await expect(cord).toHaveAttribute("data-available", "true");
  await turnAround(page);
  await expect(cord).toHaveAttribute("data-available", "false");
  await page.getByTestId("collapse-cord").evaluate((el: HTMLElement) => el.click());
  await page.waitForTimeout(600);
  await expect(cord).toHaveAttribute("data-state", "idle");
  await expect(page.locator('[data-collapse="scene"]')).toHaveCount(0);
  const moon = (await page.getByTestId("moon").boundingBox())!;
  await page.mouse.move(moon.x + moon.width / 2, moon.y + moon.height / 2);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => document.documentElement.style.cursor)).toBe("");
  await expect(page.getByTestId("destination-moon")).toHaveAttribute("tabindex", "-1");
  await expect(page.getByTestId("pocket")).toHaveCSS("visibility", "hidden");
  await page.getByTestId("destination-moon").evaluate((el: HTMLElement) => el.click());
  await page.waitForTimeout(900);
  await expect(page).toHaveURL("/");
  await turnBack(page);
  await expect(cord).toHaveAttribute("data-available", "true");
  await expect(page.getByTestId("pocket")).toHaveCSS("visibility", "visible");
});

test("resizing while the page is turned keeps the set in order and the page comes back untouched", async ({ page }) => {
  await openHome(page);
  const before = await signature(page);
  await turnAround(page);
  const planetStates = () =>
    page.evaluate(() => ["moon", "planet-ring", "planet-berry"].map((id) => document.querySelector(`[data-testid=${id}]`)!.getAttribute("data-state")));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  expect(await planetStates()).toEqual(["home", "home", "home"]);
  await page.waitForTimeout(1200);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(300);
  expect(await planetStates()).toEqual(["home", "home", "home"]);
  await expect(page.getByText("CARD, MOONLIT")).toBeAttached({ timeout: 10_000 });
  await turnBack(page);
  await expectUntouched(page, before);
});

test("a recursive page turns around and comes back untouched", async ({ page }) => {
  await openHome(page, "/?recursion=2");
  const before = await signature(page);
  await turnAround(page);
  await turnBack(page);
  await expectUntouched(page, before);
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("cuts to the back through a blackout instead of swinging", async ({ page }) => {
    await openHome(page);
    const before = await signature(page);
    await page.evaluate(() => {
      const angles = new Set<string>();
      Object.assign(window, { __bsAngles: angles });
      const sky = document.querySelector<HTMLElement>(".sky")!;
      new MutationObserver(() => angles.add(/rotateY\(([^)]*)\)/.exec(sky.style.transform)?.[1] ?? "none")).observe(sky, { attributeFilter: ["style"] });
    });
    await corner(page).click();
    await expect(corner(page)).toHaveAttribute("data-state", "back", { timeout: 10_000 });
    expect(await page.locator(".sky").evaluate((el: HTMLElement) => el.style.transform)).toContain("rotateY(-3.14159rad)");
    expect(await page.evaluate(() => [...(window as unknown as { __bsAngles: Set<string> }).__bsAngles].sort())).toEqual(["-3.14159rad", "0rad"]);
    await page.keyboard.press("Escape");
    await expect(corner(page)).toHaveAttribute("data-state", "front", { timeout: 10_000 });
    await expectUntouched(page, before);
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("tapping the corner turns the page around and tapping the back corner returns it", async ({ page }) => {
    await openHome(page);
    const before = await signature(page);
    await expect(corner(page)).toBeInViewport();
    await corner(page).tap();
    await expect(corner(page)).toHaveAttribute("data-state", "back", SETTLE);
    await expect(page.getByTestId("backstage-stage-door")).toBeInViewport();
    await expect(page.getByTestId("breaker-stars")).toBeInViewport();
    await page.getByTestId("backstage-back-corner").tap();
    await expect(corner(page)).toHaveAttribute("data-state", "front", SETTLE);
    await expectUntouched(page, before);
    await page.getByRole("button", { name: "High five" }).tap();
    await expect(page.getByText(`${HIGH_FIVES_AFTER.toLocaleString("en-US")} global high fives`)).toBeVisible();
  });
});
