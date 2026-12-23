import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, type Page } from "@playwright/test";

export const DEFAULT_NAME = "Addison Goolsbee";
export const BLURB_OPENING = "Howdy! I'm an Amazon software engineer living in Seattle";

const previousVersionsDir = resolve(__dirname, "../../src/previousVersions");

export const pastVersions = readdirSync(previousVersionsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => ({ version: entry.name, route: `/v${entry.name.replace(".", "_")}` }))
  .sort((a, b) => a.version.localeCompare(b.version, undefined, { numeric: true }));

export const portraits = (page: Page) => page.getByAltText("Addison", { exact: true });
export const nameEl = (page: Page) => page.getByTestId("name");
export const blurb = (page: Page) => page.getByTestId("blurb");
export const changelog = (page: Page) => page.getByTestId("changelog");
export const navButton = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
export const secretMessage = (page: Page) => page.getByTestId("message");

export async function waitForImages(page: Page) {
  await page.waitForFunction(() =>
    Array.from(document.images).every((img) => img.complete && img.naturalWidth > 0),
  );
}

export async function waitForEntrance(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const entering = document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
    await Promise.all(entering.map((a) => a.finished));
  });
}

export const settled = (page: Page, selector: string) =>
  page.waitForFunction(
    (sel) => {
      const w = window as unknown as { __settled?: string };
      const r = document.querySelector(sel)?.getBoundingClientRect();
      const now = r ? `${sel} ${r.x} ${r.y} ${r.width} ${r.height}` : "";
      const was = w.__settled;
      w.__settled = now;
      return !!r && now === was && !document.getAnimations().some((a) => a.playState === "running" && a.effect?.getComputedTiming().iterations !== Infinity);
    },
    selector,
    { polling: "raf" },
  );

// Waits on the page's own clock, which fixtures run fast, for checks that nothing happens for a while.
export const pageTime = (page: Page, ms: number) =>
  page.evaluate(
    (ms) =>
      new Promise<void>((done) => {
        const end = performance.now() + ms;
        const tick = () => (performance.now() >= end ? done() : requestAnimationFrame(tick));
        tick();
      }),
    ms,
  );

export async function openHome(page: Page, path = "/", name: string | null = DEFAULT_NAME) {
  await page.goto(path);
  if (name) await expect(nameEl(page)).toHaveText(name);
  await expect(portraits(page).first()).toBeVisible();
  await waitForImages(page);
}

export async function typeSecret(page: Page, text: string) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  for (const run of text.match(/[\x20-\x7e]+|[^\x20-\x7e]+/g) ?? []) {
    if (/^[\x20-\x7e]/.test(run)) await page.keyboard.type(run);
    else
      await page.evaluate((t) => {
        for (const key of t) window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
      }, run);
  }
}

export const SANDWICH_PORTRAIT = /^\/images\/sandwiches\/(full\/)?\d+\.webp$/;

export async function expectPortrait(page: Page, path: string | RegExp) {
  await expect(portraits(page).first()).toHaveAttribute("src", path);
  await expect
    .poll(() => portraits(page).first().evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
    .toBe(true);
}

export const changelogCards = (page: Page) => changelog(page).locator("[data-testid^=changelog-card]");
export const activeChangelogCard = (page: Page) => changelog(page).getByTestId("changelog-card-active");
export const liveChangelogCard = (page: Page) => changelogCards(page).first();

export const versionLabel = (version: string) => new RegExp(`^Version ${version.replace(/\./g, "\\.")}(?![\\d.])`);

// Chrome hands mouse moves to the page on the next frame, so a view set right after one can still be turned by it
export async function moveMouse(page: Page, x: number, y: number) {
  await page.mouse.move(x, y);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

// Records every value an attribute takes, for states that can come and go between two looks from the test
export async function recordAttribute(page: Page, testId: string, name: string) {
  const seen = await page.evaluateHandle(
    ({ testId, name }) => {
      const values: string[] = [];
      const look = () => {
        const value = document.querySelector(`[data-testid="${testId}"]`)?.getAttribute(name);
        if (value != null && value !== values.at(-1)) values.push(value);
      };
      new MutationObserver(look).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: [name] });
      look();
      return values;
    },
    { testId, name },
  );
  return () => seen.jsonValue();
}
