import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { openHome, secretMessage, typeSecret } from "../support/site";

const LONG = "Another cookie has been stored. Somewhere you've looked before.";

const say = (page: Page, text: string) =>
  page.evaluate(async (t) => ((await import("/src/utils/message.ts" as string)) as typeof import("../../src/utils/message")).showSecretMessage(t, 60_000), text);

const card = (page: Page) => secretMessage(page).locator(".message");

type Box = { x: number; y: number; width: number; height: number };
const overlaps = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function corners(page: Page) {
  return page.evaluate(() => {
    const boxes: Box[] = [];
    for (const host of document.querySelectorAll("[data-testid=pocket], [data-testid=sound-corner]"))
      for (const el of host.shadowRoot?.querySelectorAll(".pk-corner") ?? []) boxes.push(el.getBoundingClientRect().toJSON());
    for (const el of document.querySelectorAll("[data-testid=backstage-corner], [data-testid=touch-jump], [data-testid=touch-stick]"))
      if ((el.closest<HTMLElement>("[data-testid=touch-controls]")?.style.opacity ?? "1") !== "0") boxes.push(el.getBoundingClientRect().toJSON());
    return boxes.filter((b) => b.width > 0 && b.height > 0);
  });
}

async function elsewhere(page: Page, text: string) {
  return page.evaluate((text) => {
    const hits: string[] = [];
    const walk = (root: Document | ShadowRoot) => {
      for (const el of root.querySelectorAll<HTMLElement>("*")) {
        if (el.shadowRoot) walk(el.shadowRoot);
        if (el.closest("[data-testid=message]") || el.textContent?.trim() !== text || [...el.children].some((c) => c.textContent?.trim() === text)) continue;
        const r = el.getBoundingClientRect();
        if (r.width && r.height && getComputedStyle(el).visibility !== "hidden") hits.push(`${el.tagName}.${el.className} at ${Math.round(r.x)},${Math.round(r.y)}`);
      }
    };
    walk(document);
    return hits;
  }, text);
}

async function landed(page: Page, text: string) {
  await expect(secretMessage(page)).toHaveText(text, { timeout: 10_000 });
  await expect(secretMessage(page)).toHaveCSS("opacity", "1");
  const box = (await card(page).boundingBox())!;
  const vp = page.viewportSize()!;
  expect(Math.abs(box.x + box.width / 2 - vp.width / 2), text).toBeLessThan(1);
  expect(vp.height - (box.y + box.height), text).toBeLessThanOrEqual(vp.width < 1024 ? 100 : 24);
  for (const c of await corners(page)) expect(overlaps(box, c), `"${text}" covers a corner button at ${JSON.stringify(c)}`).toBe(false);
  expect(await elsewhere(page, text), `"${text}" also shows somewhere else`).toEqual([]);
}

const pocketDo = (page: Page, fn: string, ...args: unknown[]) =>
  page.evaluate(([fn, args]) => (window as any).__pocket[fn as string](...(args as unknown[])), [fn, args] as const);

for (const [label, size] of [
  ["desktop", { width: 1440, height: 900 }],
  ["phone", { width: 390, height: 844 }],
] as const)
  test(`every kind of message lands in the one spot at the bottom centre on ${label}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.addInitScript(() => {
      if (localStorage.getItem("high-fives") !== null) return;
      localStorage.setItem("high-fives", "24");
      localStorage.setItem("high-fives-seal", (25 * 7919).toString(36));
    });
    await openHome(page);

    await page.getByTestId("easter-eggs").click();
    await landed(page, "Have you found the secrets tab?");

    await page.getByRole("button", { name: "Clap", exact: true }).click();
    await landed(page, "You got the Clappy Plant");

    await pocketDo(page, "emit", "discover", { id: "watch", kind: "item", count: 1 });
    await landed(page, "something new has been added to party mode");

    await pocketDo(page, "give", "lint");
    await landed(page, "You found something.");

    await pocketDo(page, "emit", "hint", { text: "Whatever is missing is somewhere else." });
    await landed(page, "Whatever is missing is somewhere else.");

    await typeSecret(page, "moon");
    await landed(page, "The moon noticed.");
    await landed(page, "A new way in is on the secrets page.");

    await page.goto("/lab");
    await expect(page.getByTestId("lab")).toHaveAttribute("data-ready", "1");
    await pocketDo(page, "take", "lint");
    await pocketDo(page, "give", "lint");
    await landed(page, "Pocket Lint, again.");
  });

async function shown(page: Page, text: string) {
  await say(page, text);
  await expect(secretMessage(page)).toHaveText(text);
  await expect(secretMessage(page)).toHaveCSS("opacity", "1");
  const box = (await card(page).boundingBox())!;
  const vp = page.viewportSize()!;
  expect(Math.abs(box.x + box.width / 2 - vp.width / 2)).toBeLessThan(1);
  for (const c of await corners(page)) expect(overlaps(box, c), `the message covers a corner button at ${JSON.stringify(c)}`).toBe(false);
  return { box, gap: vp.height - (box.y + box.height) };
}

test("every message is white on a half-black card, bottom centre", async ({ page }) => {
  await openHome(page);
  const { gap } = await shown(page, LONG);
  expect(gap).toBeLessThanOrEqual(24);
  await expect(card(page)).toHaveCSS("background-color", "rgba(0, 0, 0, 0.5)");
  await expect(card(page)).toHaveCSS("color", "rgb(255, 255, 255)");
});

test("a 3D world shows the same message in the same place", async ({ page }) => {
  await openHome(page);
  const home = (await shown(page, LONG)).box;
  await page.goto("/lab");
  await expect(page.getByTestId("lab")).toHaveAttribute("data-ready", "1");
  expect((await shown(page, LONG)).box).toEqual(home);
});

test("the typed word sits on the same card as the messages", async ({ page }) => {
  await openHome(page);
  await typeSecret(page, "qq");
  const typed = page.getByTestId("secret-typing-text");
  await expect(typed).toHaveText("qq");
  await expect(typed).toHaveClass(/\bmessage\b/);
  const looks = (el: Element) => {
    const s = getComputedStyle(el);
    const px = (v: string) => parseFloat(v);
    return [s.backgroundColor, s.color, s.backdropFilter, s.fontFamily, s.fontWeight, (px(s.letterSpacing) / px(s.fontSize)).toFixed(3), s.borderRadius, s.paddingLeft, s.paddingRight, (px(s.paddingTop) + px(s.paddingBottom)).toFixed(1)];
  };
  expect(await typed.evaluate(looks)).toEqual(await card(page).evaluate(looks));
  await expect.poll(() => typed.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1);
  const blended = await typed.evaluate((el) => {
    for (let n: Element | null = el; n; n = n.parentElement) if (getComputedStyle(n).mixBlendMode !== "normal") return true;
    return false;
  });
  expect(blended).toBe(false);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("the message clears the bottom corners on home", async ({ page }) => {
    await openHome(page);
    const { gap } = await shown(page, LONG);
    expect(gap).toBeLessThanOrEqual(100);
  });

  for (const [path, world] of [
    ["/lab", "lab"],
    ["/moon", "moon-world"],
  ])
  test(`the message rises over the thumb stick and jump on ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByTestId(world)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(page.getByTestId("touch-controls")).toHaveCSS("opacity", "1", { timeout: 20_000 });
    await expect(page.getByTestId("touch-jump")).toBeVisible();
    const { box } = await shown(page, LONG);
    for (const id of ["touch-jump", "touch-stick"]) {
      const c = (await page.getByTestId(id).boundingBox())!;
      expect(box.y + box.height, id).toBeLessThanOrEqual(c.y);
    }
  });
});

const TOUCH_SIZES: [number, number][] = [
  [360, 800], [375, 667], [390, 844], [412, 915], [430, 932], [667, 375], [844, 390], [932, 430],
  [600, 960], [768, 1024], [820, 1180], [1024, 768], [1024, 1366], [1180, 820], [1366, 1024],
];

test.describe("on touch screens", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  for (const [path, world] of [
    ["/moon", "moon-world"],
    ["/galaxy", "galaxy-world"],
  ])
    test(`the message sits clear above the touch controls at every phone and tablet size on ${path}`, async ({ page }) => {
      test.setTimeout(150_000);
      const shots = process.env.TOUCH_SHOTS;
      await page.goto(path);
      await expect(page.getByTestId(world)).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
      await expect(page.getByTestId("touch-controls")).toHaveCSS("opacity", "1", { timeout: 30_000 });
      await say(page, LONG);
      await expect(secretMessage(page)).toHaveCSS("opacity", "1");
      const rows: { size: string; message: number; controls: number; gap: number }[] = [];
      for (const [w, h] of TOUCH_SIZES) {
        await page.setViewportSize({ width: w, height: h });
        const measure = () =>
          page.evaluate(() => {
            const m = document.querySelector("[data-testid=message] .message")!.getBoundingClientRect();
            const tops = [...document.querySelectorAll("[data-testid=touch-controls] [data-testid^=touch-]")].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0).map((r) => r.top);
            return { message: Math.round(m.bottom), controls: Math.round(Math.min(...tops)) };
          });
        let at = await measure();
        for (let last = ""; JSON.stringify(at) !== last; ) {
          last = JSON.stringify(at);
          await page.waitForTimeout(300);
          at = await measure();
        }
        if (shots) await page.screenshot({ path: `${shots}/${path.slice(1)}-${w}x${h}.png` });
        rows.push({ size: `${w}x${h}`, ...at, gap: at.controls - at.message });
      }
      await test.info().attach(`${path.slice(1)}-touch-gaps`, { body: JSON.stringify(rows, null, 1), contentType: "application/json" });
      console.log(`${path} message bottom vs top of the touch controls\n${rows.map((r) => `${r.size.padEnd(10)} message ${r.message} controls ${r.controls} gap ${r.gap}`).join("\n")}`);
      for (const r of rows) expect.soft(r.gap, `message clear of the touch controls at ${r.size}`).toBeGreaterThanOrEqual(8);
    });
});
