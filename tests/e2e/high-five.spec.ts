import { test, expect, DEV_COUNTER_PATH, HIGH_FIVES_AFTER, HIGH_FIVES_BEFORE } from "../support/fixtures";
import type { Route } from "@playwright/test";
import { openHome, waitForEntrance } from "../support/site";
const SEND_EVERY_MS = 2000;

test("shows the global count and increments it with confetti and a clap", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith(`${DEV_COUNTER_PATH}/`)) {
      calls.push(`${request.method()} ${url.pathname.slice(DEV_COUNTER_PATH.length)}`);
    }
  });
  await openHome(page);
  const button = page.getByRole("button", { name: "Clap", exact: true });
  await expect(page.getByText(`${HIGH_FIVES_BEFORE.toLocaleString("en-US")} global claps`)).toBeVisible();
  expect(calls).toEqual(["GET /get/highfive"]);

  const canvasesBefore = await page.evaluate(() => document.querySelectorAll("canvas").length);
  await button.click();
  await expect(page.getByText(`${HIGH_FIVES_AFTER.toLocaleString("en-US")} global claps`)).toBeVisible();
  expect(calls).toEqual(["GET /get/highfive", "POST /hit/highfive"]);
  await expect.poll(() => page.evaluate(() => document.querySelectorAll("canvas").length)).toBeGreaterThan(canvasesBefore);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __sfx: { fired: string[] } }).__sfx.fired)).toContain("/sounds/clap.mp3");
});

const failedReads: { name: string; respond: (route: Route) => Promise<void>; browserError?: RegExp }[] = [
  { name: "returns garbage", respond: (route) => route.fulfill({ status: 200, contentType: "application/json", body: "not json" }) },
  {
    name: "returns an error",
    respond: (route) => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Could not save" }) }),
    browserError: /status of 500/,
  },
  {
    name: "returns a non-number",
    respond: (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: "lots" }) }),
  },
  { name: "cannot be reached", respond: (route) => route.abort(), browserError: /ERR_FAILED/ },
];

for (const { name, respond, browserError } of failedReads) {
  test(`shows no count when the counter ${name}`, async ({ page, expectedErrors }) => {
    expectedErrors.push(/Failed to fetch initial count/, ...(browserError ? [browserError] : []));
    await page.route(`**${DEV_COUNTER_PATH}/**`, respond);
    const failed = page.waitForEvent("console", (m) => m.type() === "error" && m.text().includes("Failed to fetch initial count"));
    await openHome(page);
    await failed;
    await expect(page.getByRole("button", { name: "Clap", exact: true })).toBeVisible();
    await expect(page.getByText(/global claps/)).toHaveCount(0);
  });
}

test("still celebrates without a count when the counter cannot be reached", async ({ page, expectedErrors }) => {
  expectedErrors.push(/Failed to fetch initial count/, /Failed to increment count/, /ERR_FAILED/);
  await page.route(`**${DEV_COUNTER_PATH}/**`, (route) => route.abort());
  const failed = page.waitForEvent("console", (m) => m.type() === "error" && m.text().includes("Failed to fetch initial count"));
  await openHome(page);
  await failed;
  const canvasesBefore = await page.evaluate(() => document.querySelectorAll("canvas").length);
  const refused = page.waitForEvent("console", (m) => m.type() === "error" && m.text().includes("Failed to increment count"));
  await page.getByRole("button", { name: "Clap", exact: true }).click();
  await refused;
  await expect.poll(() => page.evaluate(() => document.querySelectorAll("canvas").length)).toBeGreaterThan(canvasesBefore);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __sfx: { fired: string[] } }).__sfx.fired)).toContain("/sounds/clap.mp3");
  await expect(page.getByText(/global claps/)).toHaveCount(0);
});

test("a refused high five waits out the counter's Retry-After and goes again, with no error from the page", async ({ page, expectedErrors }) => {
  expectedErrors.push(/status of 429/);
  const sent: (string | null)[] = [];
  await page.route(`**${DEV_COUNTER_PATH}/hit/**`, (route) => {
    sent.push(new URL(route.request().url()).searchParams.get("n"));
    return sent.length === 1
      ? route.fulfill({ status: 429, headers: { "Retry-After": "1" }, contentType: "application/json", body: JSON.stringify({ value: HIGH_FIVES_BEFORE }) })
      : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: HIGH_FIVES_AFTER }) });
  });
  await openHome(page);
  await expect(page.getByText(`${HIGH_FIVES_BEFORE.toLocaleString("en-US")} global claps`)).toBeVisible();
  await page.getByRole("button", { name: "Clap", exact: true }).click();
  await expect(page.getByText(`${HIGH_FIVES_AFTER.toLocaleString("en-US")} global claps`)).toBeVisible();
  await expect.poll(() => sent, { timeout: 5000 }).toEqual(["1", "1"]);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __sfx: { fired: string[] } }).__sfx.fired)).toContain("/sounds/clap.mp3");
  await expect(page.getByText(`${HIGH_FIVES_AFTER.toLocaleString("en-US")} global claps`)).toBeVisible();
});

test("presses at a hand's pace go out in a few batches, and the global count takes every one", { tag: "@realtime" }, async ({ page }) => {
  test.slow();
  let total = HIGH_FIVES_BEFORE;
  const sent: number[] = [];
  await page.route(`**${DEV_COUNTER_PATH}/hit/**`, (route) => {
    const n = Number(new URL(route.request().url()).searchParams.get("n"));
    sent.push(n);
    total += n;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: total }) });
  });
  await openHome(page);
  const button = page.getByRole("button", { name: "Clap", exact: true });
  const start = Date.now();
  for (let i = 0; i < 24; i++) {
    await button.click();
    await page.waitForTimeout(260);
  }
  const after = (HIGH_FIVES_BEFORE + 24).toLocaleString("en-US");
  await expect(page.getByText(`${after} global claps`)).toBeVisible();
  await expect.poll(() => total, { timeout: 5000 }).toBe(HIGH_FIVES_BEFORE + 24);
  expect(sent.length).toBeLessThanOrEqual(Math.ceil((Date.now() - start) / SEND_EVERY_MS) + 1);
  await expect(page.getByText(`${after} global claps`)).toBeVisible();
});

test("two presses that wait behind a busy moment both count, timed by when they were pressed", async ({ page }) => {
  await openHome(page);
  await expect(page.getByText(`${HIGH_FIVES_BEFORE.toLocaleString("en-US")} global claps`)).toBeVisible();
  await page.getByRole("button", { name: "Clap", exact: true }).evaluate((el) => {
    const press = () => new PointerEvent("pointerdown", { bubbles: true, isPrimary: true });
    const first = press();
    const until = performance.now() + 300;
    while (performance.now() < until);
    const second = press();
    el.dispatchEvent(first);
    el.dispatchEvent(second);
  });
  await expect(page.getByTestId("my-high-fives")).toHaveText(/^2 yours/);
});

test("counts presses locally, so ten high fives unlock the particle portrait while the counter is down", async ({ page, expectedErrors }) => {
  test.slow();
  expectedErrors.push(/Failed to fetch initial count/, /Failed to increment count/, /ERR_FAILED/);
  await page.route(`**${DEV_COUNTER_PATH}/**`, (route) => route.abort());
  await openHome(page);
  const button = page.getByRole("button", { name: "Clap", exact: true });
  const portrait = page.getByTestId("particle-portrait");
  for (let i = 0; i < 9; i++) await button.click();
  await expect(portrait).toHaveAttribute("data-portrait", "plain");
  await button.click();
  await expect(portrait).toHaveAttribute("data-portrait", "particles");
});

test("a high five bursts the portrait's low-poly confetti from the button and lets it all fall away", { tag: "@draw" }, async ({ page }) => {
  test.slow();
  await openHome(page);
  await waitForEntrance(page);
  const button = page.getByRole("button", { name: "Clap", exact: true });
  const confetti = page.getByTestId("high-five-confetti");
  const plainCanvases = () => page.evaluate(() => document.querySelectorAll("canvas:not([data-testid])").length);
  const before = await plainCanvases();
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  await button.click();
  await expect(confetti).toHaveAttribute("data-pieces", "40");
  await page.clock.runFor(250);
  const drawn = await page.screenshot({ animations: "disabled" });
  await confetti.evaluate((el) => (el.style.visibility = "hidden"));
  const bare = await page.screenshot({ animations: "disabled" });
  await confetti.evaluate((el) => (el.style.visibility = ""));
  expect(drawn.equals(bare)).toBe(false);
  await button.click();
  await expect(confetti).toHaveAttribute("data-pieces", "80");
  expect(await page.locator("[data-testid=high-five-confetti]").count()).toBe(1);
  expect(await plainCanvases()).toBe(before);
  await page.clock.runFor(5_000);
  await expect(confetti).toHaveAttribute("data-pieces", "0");
});

test("a held pocket item does not get in the way of a high five or its Alt click", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["token"], found: ["token"], held: null })));
  await openHome(page);
  await waitForEntrance(page);
  const pocket = page.getByTestId("pocket");
  await page.getByTestId("pocket-pouch").click();
  await page.getByTestId("pocket-item-token").click();
  await expect(pocket).toHaveAttribute("data-held", "token");
  await expect(page.getByTestId("pocket-panel")).toHaveCount(0);

  const button = page.locator("[data-high-five]");
  await button.click();
  await expect(page.getByText(`${HIGH_FIVES_AFTER.toLocaleString("en-US")} global claps`)).toBeVisible();
  await expect(page.getByTestId("my-high-fives")).toContainText("1 yours");

  await page.keyboard.down("Alt");
  await button.click({ modifiers: ["Alt"] });
  await page.keyboard.up("Alt");
  await expect(page.locator("html")).toHaveAttribute("data-juggling", "");
  expect(await page.evaluate(() => (window as unknown as { __pocket: { found(id: string): boolean } }).__pocket.found("alt:juggle"))).toBe(true);
  await expect(pocket).toHaveAttribute("data-held", "token");
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("a high five counts and claps without confetti", async ({ page }) => {
    await openHome(page);
    await page.getByRole("button", { name: "Clap", exact: true }).click();
    await expect(page.getByText(`${HIGH_FIVES_AFTER.toLocaleString("en-US")} global claps`)).toBeVisible();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __sfx: { fired: string[] } }).__sfx.fired)).toContain("/sounds/clap.mp3");
    await page.waitForTimeout(500);
    await expect(page.getByTestId("high-five-confetti")).toHaveCount(0);
  });
});

test("the sound files are served", async ({ request }) => {
  for (const sound of ["/sounds/clap.mp3", "/sounds/kumquat.mp3", "/sounds/gnocchi.mp3"]) {
    const response = await request.get(sound);
    expect(response.ok(), sound).toBe(true);
    expect(response.headers()["content-type"], sound).toContain("audio");
  }
});

for (const [width, height] of [
  [1024, 768],
  [1280, 720],
  [1440, 900],
  [390, 844],
  [320, 568],
]) {
  test.describe(`at ${width}x${height}`, () => {
    test.use({ viewport: { width, height }, ...(width < 640 ? { isMobile: true, hasTouch: true } : {}) });

    test("the whole High five button and its count sit clear of the card footer", async ({ page }) => {
      await openHome(page);
      await waitForEntrance(page);
      const button = page.getByRole("button", { name: "Clap", exact: true });
      const count = page.getByText(`${HIGH_FIVES_BEFORE.toLocaleString("en-US")} global claps`);
      await count.scrollIntoViewIfNeeded();
      await expect(count).toBeInViewport();
      const uncovered = (el: Element) => {
        const r = el.getBoundingClientRect();
        const [cx, cy, inset] = [r.left + r.width / 2, r.top + r.height / 2, Math.min(r.height / 2, 3)];
        return [
          [cx, r.top + inset],
          [cx, r.bottom - inset],
          [r.left + r.height / 2, cy],
          [r.right - r.height / 2, cy],
        ].every(([x, y]) => el.contains(document.elementFromPoint(x, y)));
      };
      expect(await button.evaluate(uncovered)).toBe(true);
      expect(await count.evaluate(uncovered)).toBe(true);
      await (width < 640 ? button.tap() : button.click());
      await expect(page.getByText(`${HIGH_FIVES_AFTER.toLocaleString("en-US")} global claps`)).toBeVisible();
    });
  });
}

for (const [width, height] of [
  [1280, 720],
  [1024, 768],
  [390, 844],
]) {
  test(`at ${width}x${height} with the clap clock the Clap button scrolls with the card under paper fades at both edges`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => {
      if (localStorage.getItem("high-fives") !== null) return;
      localStorage.setItem("high-fives", "1600");
      localStorage.setItem("high-fives-seal", ((1600 + 1) * 7919).toString(36));
      localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: ["high-five-25", "high-five-100", "high-five-400", "high-five-1600"], held: null }));
    });
    await openHome(page, "/", "Speed Clapper");
    await waitForEntrance(page);
    await expect(page.getByTestId("clap-clock")).toBeVisible();
    const button = page.getByRole("button", { name: "Clap", exact: true });
    const box = page.locator(".blurb-scroll");
    const fade = (edge: string) => page.locator(`[data-fade=${edge}]`);
    await expect(page.getByTestId("blurb-more")).toHaveCount(0);
    await expect(box).toHaveAttribute("data-more", "1");
    await expect(box).not.toHaveAttribute("data-scrolled");
    await expect(fade("bottom")).toHaveCSS("opacity", "1");
    await expect(fade("top")).toHaveCSS("opacity", "0");
    await box.evaluate((box) => {
      const b = box.querySelector("[data-high-five]")!.getBoundingClientRect();
      box.scrollTop += b.bottom - box.getBoundingClientRect().bottom + 40;
    });
    await expect(box).toHaveAttribute("data-scrolled", "1");
    await expect(fade("top")).toHaveCSS("opacity", "1");
    const centre = async (el: typeof box) => ((b) => b.x + b.width / 2)((await el.boundingBox())!);
    const middle = width < 640 ? width / 2 : await centre(box);
    expect(Math.abs((await centre(button)) - middle)).toBeLessThanOrEqual(2);
    const top = (await button.boundingBox())!.y;
    await box.evaluate((el) => el.scrollBy(0, -30));
    await expect.poll(async () => Math.round((await button.boundingBox())!.y - top)).toBe(30);
    await box.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await expect(box).not.toHaveAttribute("data-more");
    await expect(fade("bottom")).toHaveCSS("opacity", "0");
  });
}

const asSpeedClapper = () => {
  if (localStorage.getItem("high-fives") !== null) return;
  localStorage.setItem("high-fives", "1600");
  localStorage.setItem("high-fives-seal", ((1600 + 1) * 7919).toString(36));
  localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: ["high-five-25", "high-five-100", "high-five-400", "high-five-1600"], held: null }));
};

for (const persona of ["regular", "Speed Clapper"] as const) {
  for (const [width, height] of [
    [1440, 900],
    [1280, 800],
    [390, 844],
  ]) {
    test(`at ${width}x${height} as ${persona} the first clap moves nothing`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      if (persona === "Speed Clapper") await page.addInitScript(asSpeedClapper);
      await openHome(page, "/", persona === "regular" ? undefined : persona);
      await waitForEntrance(page);
      await expect(page.getByText(`${HIGH_FIVES_BEFORE.toLocaleString("en-US")} global claps`)).toBeVisible();
      const button = page.getByRole("button", { name: "Clap", exact: true });
      await button.scrollIntoViewIfNeeded();
      const layout = () =>
        page.evaluate(async () => {
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const card = document.querySelector("[data-testid=blurb]")!.getBoundingClientRect();
          const box = document.querySelector(".blurb-scroll")!;
          return { card: [card.x, card.y, card.width, card.height], scrollTop: box.scrollTop, scrollHeight: box.scrollHeight, scrollWidth: box.scrollWidth };
        });
      const before = await layout();
      await button.click();
      await expect(page.getByText(`${HIGH_FIVES_AFTER.toLocaleString("en-US")} global claps`)).toBeVisible();
      await expect(page.getByTestId("my-high-fives")).toBeVisible();
      expect(await layout()).toEqual(before);
    });
  }
}
