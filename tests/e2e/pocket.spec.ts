import { test, expect } from "../support/fixtures";
import type { Page } from "@playwright/test";
import { secretMessage } from "../support/site";

const host = (page: Page) => page.getByTestId("pocket");
const pouch = (page: Page) => page.getByTestId("pocket-pouch");
const items = (page: Page) => host(page).getAttribute("data-items");

async function fresh(page: Page, path: string) {
  await page.addInitScript(() => performance.setResourceTimingBufferSize(5000));
  await page.goto(path);
  await page.evaluate(() => localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: ["station-relief"], held: null })));
  await page.goto(path);
  await expect(pouch(page)).toBeVisible();
  await pouch(page).evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
}

async function shake(page: Page) {
  const box = (await pouch(page).boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  const cdp = await page.context().newCDPSession(page);
  // Stamped at 60 Hz so the shake reads as a quick hand however slowly a loaded host delivers the moves.
  const start = Date.now() / 1000;
  let at = { x, y };
  let n = 0;
  for (let i = 0; i < 8; i++) {
    const to = { x: x + (i % 2 ? -45 : 45), y: y - 8 };
    for (const k of [0.5, 1])
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: at.x + (to.x - at.x) * k, y: at.y + (to.y - at.y) * k, button: "left", buttons: 1, timestamp: start + ++n / 60 });
    at = to;
  }
  await cdp.detach();
  await page.mouse.up();
}

const threeLoaded = (page: Page) =>
  page.evaluate(() => performance.getEntriesByType("resource").some((e) => /\/three(\.module)?\.js|deps\/three/.test(e.name)));

const found = (page: Page, id: string) =>
  expect.poll(() => page.evaluate((x) => (window as unknown as { __pocket: { found(id: string): boolean } }).__pocket.found(x), id)).toBe(true);

async function open(page: Page) {
  if ((await host(page).getAttribute("data-open")) !== "1") await pouch(page).click();
  await expect(page.getByTestId("pocket-panel")).toBeVisible();
}

async function take(page: Page, id: string) {
  const held = await host(page).getAttribute("data-held");
  if (held === id) return;
  if (held) await page.getByTestId(`pocket-item-${held}`).click();
  await page.getByTestId(`pocket-item-${id}`).click();
  await expect(host(page)).toHaveAttribute("data-held", id);
}

async function hold(page: Page, id: string) {
  await open(page);
  await take(page, id);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("pocket-panel")).toHaveCount(0);
}

async function use(page: Page) {
  await page.getByTestId("pt-use").click();
}

test.describe("the pocket", () => {
  test("sits small in the home corner and loads nothing heavy until opened", async ({ page }) => {
    await fresh(page, "/");
    const box = (await pouch(page).boundingBox())!;
    expect(box.width).toBeLessThanOrEqual(64);
    expect(box.x).toBeLessThan(40);
    expect(box.y + box.height).toBeGreaterThan(900 - 80);
    expect(await threeLoaded(page)).toBe(false);
    await pouch(page).click();
    await expect(page.getByTestId("pocket-panel")).toBeVisible();
    await expect(page.getByTestId("pocket-tally")).toHaveText("01found");
    await expect(page.getByTestId("pocket-ghost")).toBeVisible();
    expect(await threeLoaded(page)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("pocket-panel")).toHaveCount(0);
  });

  test("stays out of sight until the first find lands", async ({ page }) => {
    await page.goto("/pocket-test");
    await page.evaluate(() => localStorage.removeItem("pocket"));
    await page.goto("/pocket-test");
    await expect(page.getByTestId("sound-corner")).toHaveCount(1);
    await expect(host(page)).toHaveCount(0);
    await page.getByTestId("pt-find-token").click();
    await expect(pouch(page)).toBeVisible();
    await expect(host(page)).toHaveAttribute("data-items", "token");
  });

  test("shaking the pouch drops lint and only says something was found, with nothing to dismiss", async ({ page }) => {
    await fresh(page, "/");
    await shake(page);
    await expect(host(page)).toHaveAttribute("data-items", "lint");
    await expect(secretMessage(page)).toHaveText("You found something.");
    expect(await page.evaluate(() => document.querySelector("[data-testid=pocket]")!.shadowRoot!.querySelectorAll("[role=dialog], .pk-layer button").length)).toBe(0);
    await expect(secretMessage(page)).toHaveText("", { timeout: 5_000 });
    await shake(page);
    await expect(secretMessage(page)).toHaveText("Just more lint.");
    await expect(host(page)).toHaveAttribute("data-count", "2");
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

  test("Escape closes it in the same tick it opens, before and after the panel has loaded, and after focus leaves it", async ({ page }) => {
    await fresh(page, "/pocket-test");
    const sameTick = () =>
      pouch(page).evaluate((button: HTMLElement) => {
        const root = button.getRootNode() as ShadowRoot;
        const shown = () => !!root.querySelector("[data-testid=pocket-panel]");
        button.focus();
        button.click();
        const opened = { open: (root.host as HTMLElement).dataset.open, shown: shown() };
        button.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true, cancelable: true }));
        return { opened, closed: { open: (root.host as HTMLElement).dataset.open, shown: shown() } };
      });
    expect(await sameTick()).toMatchObject({ opened: { open: "1" }, closed: { open: "0", shown: false } });
    await open(page);
    await page.getByTestId("pocket-close").click();
    await expect(page.getByTestId("pocket-panel")).toHaveCount(0);
    expect(await sameTick()).toEqual({ opened: { open: "1", shown: true }, closed: { open: "0", shown: false } });
    await open(page);
    await expect(page.getByTestId("pocket-panel")).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(page.getByTestId("pocket-panel")).not.toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("pocket-panel")).toHaveCount(0);
  });

  test("tapping an item holds it and closes the pocket, tapping it again puts it away, and dragging one onto another does nothing", async ({ page }) => {
    await fresh(page, "/pocket-test");
    for (const id of ["feather", "hammer", "token"]) {
      await page.getByTestId(`pt-find-${id}`).click();
      await found(page, id);
    }
    await open(page);
    await page.getByTestId("pocket-item-hammer").click();
    await expect(host(page)).toHaveAttribute("data-held", "hammer");
    await expect(page.getByTestId("pocket-panel")).toHaveCount(0);
    await open(page);
    await page.getByTestId("pocket-item-hammer").click();
    await expect(host(page)).toHaveAttribute("data-held", "");
    const a = (await page.getByTestId("pocket-item-feather").boundingBox())!;
    const b = (await page.getByTestId("pocket-item-token").boundingBox())!;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
    await page.mouse.up();
    await expect(host(page)).toHaveAttribute("data-items", "feather hammer token");
  });

  test("the whole chain runs end to end into the pocket universe and back", { tag: "@draw" }, async ({ page }) => {
    test.slow();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await fresh(page, "/pocket-test");
    await shake(page);
    await found(page, "lint");
    for (const id of ["token", "moon-dust", "hammer", "chart-left", "feather", "watch", "chart-right"]) {
      await page.getByTestId(`pt-find-${id}`).click();
      await found(page, id);
    }

    await hold(page, "token");
    await page.getByTestId("pt-world-station").click();
    await page.getByTestId("pt-place-station-vending").click();
    await expect(host(page)).toHaveAttribute("data-items", /token/);
    await use(page);
    await found(page, "ice");

    await hold(page, "chart-left");
    await use(page);
    await found(page, "chart");

    await hold(page, "ice");
    await page.getByTestId("pt-world-moon").click();
    await use(page);
    await found(page, "comet");

    await hold(page, "feather");
    await page.getByTestId("pt-world-lab").click();
    await use(page);
    await found(page, "drop-kit");

    await hold(page, "drop-kit");
    await page.getByTestId("pt-world-moon").click();
    await use(page);
    await found(page, "proof");

    await hold(page, "comet");
    await page.getByTestId("pt-world-projects").click();
    await use(page);
    await found(page, "comet-tail");

    await hold(page, "watch");
    await page.getByTestId("pt-world-vault").click();
    await page.getByTestId("pt-place-vault-version-door").click();
    await use(page);
    await found(page, "running-watch");

    await hold(page, "comet-tail");
    await page.getByTestId("pt-world-projects").click();
    await use(page);
    await found(page, "bent-light");
    await hold(page, "running-watch");
    await page.getByTestId("pt-world-vault").click();
    await page.getByTestId("pt-place-vault-version-door").click();
    await use(page);
    await found(page, "spacetime");

    await page.keyboard.press("Escape");
    await page.getByTestId("pt-find-feather").click();
    await expect(secretMessage(page)).toHaveText("Lab Feather, again.");
    await hold(page, "feather");
    await page.getByTestId("pt-world-projects").click();
    await use(page);
    await found(page, "duster");
    await hold(page, "duster");
    await use(page);
    await found(page, "polished-sky");

    await hold(page, "spacetime");
    await use(page);
    await expect(secretMessage(page)).toContainText("Whatever is missing");
    await page.getByTestId("pt-place-projects-missing-star").click();
    await use(page);
    const universe = page.getByTestId("pocket-universe");
    await expect(universe).toHaveAttribute("data-ready", "1", { timeout: 15_000 });
    await expect(universe).toHaveAttribute("data-bodies", "21");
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
    await found(page, "all-the-way-down");
    await expect(host(page)).toHaveAttribute("data-count", "22");

    await open(page);
    await expect(page.getByTestId("pocket-unlock-pocket-universe")).toBeEnabled();
    await expect(page.getByTestId("pocket-tally")).toContainText("22");
    await expect(page.getByTestId("pocket-tally")).not.toContainText("of 22");
  });

  test("remembers the pocket across reloads and shrugs off a broken store", async ({ page }) => {
    await fresh(page, "/pocket-test");
    await page.getByTestId("pt-find-watch").click();
    await found(page, "watch");
    await page.reload();
    await expect(host(page)).toHaveAttribute("data-items", "watch");
    await page.evaluate(() => localStorage.setItem("pocket", "{not json"));
    await page.reload();
    await expect(page.getByTestId("sound-corner")).toHaveCount(1);
    await expect(host(page)).toHaveCount(0);
    await page.evaluate(() => localStorage.setItem("pocket", JSON.stringify({ v: 9, items: ["x"] })));
    await page.reload();
    await expect(page.getByTestId("sound-corner")).toHaveCount(1);
    await expect(host(page)).toHaveCount(0);
  });

  test("keeps its corner in a world, hides on past versions and cleans up after itself", async ({ page }) => {
    await page.goto("/pocket-test");
    await page.evaluate(() => localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["lint"], found: ["lint"], held: null })));
    await page.goto("/arcade");
    await expect(host(page)).toHaveAttribute("data-world", "arcade");
    const box = (await pouch(page).boundingBox())!;
    expect(box.x).toBeLessThan(40);
    expect(box.y + box.height).toBeGreaterThan(900 - 80);
    await pouch(page).click();
    await expect(page.getByTestId("pocket-stage")).toHaveCount(1);
    await page.getByTestId("pocket-close").click();
    await expect(page.getByTestId("pocket-stage")).toHaveCount(0, { timeout: 5_000 });
    await page.getByTestId("arcade-home").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(host(page)).toHaveAttribute("data-world", "home");
    await page.goto("/v1_2");
    await expect(page.locator("[data-testid=pocket]")).toHaveCount(0);
  });

  test("in a world the held item goes in your hand, and the pouch borrows control and gives it back", async ({ page }) => {
    await page.goto("/pocket-test");
    await page.evaluate(() => localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["token"], found: ["token"], held: null })));
    await page.goto("/lab");
    await expect(host(page)).toHaveAttribute("data-hands", "1");
    await page.keyboard.press("i");
    await expect(page.getByTestId("pocket-panel")).toBeVisible();
    expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();
    await page.getByTestId("pocket-item-token").click();
    await expect(host(page)).toHaveAttribute("data-held", "token");
    await expect(page.getByTestId("pocket-panel")).toHaveCount(0);
    await expect(page.getByTestId("pocket-held")).toBeVisible();
    expect(await page.evaluate(() => document.activeElement?.getAttribute("data-testid") ?? "")).not.toBe("pocket");
    await page.evaluate(() => {
      const w = window as unknown as { __walks: number };
      w.__walks = 0;
      window.addEventListener("keydown", (e) => e.code === "KeyW" && w.__walks++);
    });
    const walks = () => page.evaluate(() => (window as unknown as { __walks: number }).__walks);
    await page.keyboard.press("w");
    expect(await walks()).toBe(1);
    await page.keyboard.press("i");
    await page.getByTestId("pocket-item-token").click();
    await expect(host(page)).toHaveAttribute("data-held", "");
    await pouch(page).click();
    await expect(page.getByTestId("pocket-panel")).toHaveCount(0);
    await page.keyboard.press("w");
    expect(await walks()).toBe(2);
    await pouch(page).focus();
    await page.keyboard.press("w");
    expect(await walks()).toBe(3);
    await page.keyboard.press("i");
    await expect(page.getByTestId("pocket-panel")).toBeVisible();
    await page.getByTestId("lab-home").click();
    await expect(page).toHaveURL("/");
    await expect(host(page)).toHaveAttribute("data-hands", "0");
    await page.keyboard.press("i");
    await expect(page.getByTestId("pocket-panel")).toHaveCount(0);
  });

  test("counts the page turning over and keeps found secrets out of the pocket", async ({ page }) => {
    test.slow();
    await page.goto("/pocket-test");
    await page.evaluate(() => localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: ["station-relief"], held: null })));
    await page.goto("/");
    await expect(host(page)).toHaveAttribute("data-count", "1");
    const corner = page.getByTestId("backstage-corner");
    await corner.focus();
    await page.keyboard.press("Enter");
    await expect(host(page)).toHaveAttribute("data-count", "2", { timeout: 10_000 });
    await expect(corner).toHaveAttribute("data-state", "back", { timeout: 45_000 });
    await page.keyboard.press("Escape");
    await expect(corner).toHaveAttribute("data-state", "front", { timeout: 45_000 });
    await open(page);
    await expect(page.getByTestId("pocket-tally")).toContainText("02");
    await expect(page.getByTestId("pocket-unlock-station-relief")).toHaveCount(0);
    await expect(page.getByTestId("pocket-unlock-home-backstage")).toHaveCount(0);
    await expect(page.getByTestId("pocket-ghost")).toBeVisible();
  });

  test("fits a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await fresh(page, "/pocket-test");
    await page.getByTestId("pt-find-token").click();
    await found(page, "token");
    await open(page);
    const panel = (await page.getByTestId("pocket-panel").boundingBox())!;
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(390);
    expect(panel.y).toBeGreaterThanOrEqual(0);
    await page.getByTestId("pocket-item-token").click();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("pocket-held")).toBeVisible();
    await page.getByTestId("pocket-held").click();
    await expect(host(page)).toHaveAttribute("data-held", "");
  });
});
