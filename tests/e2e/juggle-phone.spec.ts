import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { openHome, portraits, secretMessage, waitForEntrance } from "../support/site";
import { secretsSourcePath } from "../support/secretHashes";

type Ball = { id: number; x: number; y: number; vy: number; r: number; gone: boolean; wall: number };
type State = { phase: string; juggles: number; area: { w: number; h: number }; balls: Ball[] };
type Hook = {
  configure(o: { seed: number; manual: boolean }): void;
  step(ms: number): void;
  state(): State | null;
  put(id: number, x: number, y: number): void;
};
type Hooked = { __juggle: Hook };

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
test.describe.configure({ timeout: 90_000 });

const juggleHash = readFileSync(secretsSourcePath, "utf8").match(/hash:\s*"([0-9a-f]{64})",\s*id:\s*"juggle"/)![1];

function juggleWord() {
  const w = JSON.parse(readFileSync(resolve(__dirname, "..", "passwords.local.json"), "utf8"))[juggleHash];
  if (typeof w !== "string" || !w.trim()) throw new Error(`tests/passwords.local.json has no word for ${juggleHash.slice(0, 6)}`);
  return w;
}

const state = (page: Page) => page.evaluate(() => (window as unknown as Hooked).__juggle.state()!);
const step = (page: Page, ms: number) => page.evaluate((m) => (window as unknown as Hooked).__juggle.step(m), ms);

test("on a phone the word typed into the portrait field juggles across the whole screen and a tap keeps the ball up", async ({ page }) => {
  await openHome(page);
  await waitForEntrance(page);
  await page.evaluate(() => (window as unknown as Hooked).__juggle.configure({ seed: 5, manual: true }));
  const box = (await portraits(page).first().boundingBox())!;
  const y = (Math.max(box.y, 0) + Math.min(box.y + box.height, 844)) / 2;
  for (let i = 0; i < 3; i++) await page.touchscreen.tap(box.x + box.width / 2, y);
  const field = page.getByPlaceholder("Type secret here...");
  await expect(field).toBeFocused();

  await field.pressSequentially(juggleWord(), { delay: 40 });
  await page.keyboard.press("Enter");
  await expect(secretMessage(page).filter({ hasText: "Juggle Mode" })).toBeVisible();
  await expect(page.getByTestId("juggle-overlay")).toHaveAttribute("data-phase", "cutscene");
  await expect(field).not.toBeFocused();
  for (let i = 0; i < 40 && (await state(page)).phase === "cutscene"; i++) await step(page, 100);
  const start = await state(page);
  expect(start.phase).toBe("playing");
  expect(start.area).toEqual({ w: 390, h: 844 });
  expect(start.balls).toHaveLength(1);
  expect(start.balls[0].r * 2).toBeGreaterThanOrEqual(52);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).touchAction)).toBe("none");

  const card = (await page.getByTestId("blurb").boundingBox())!;
  const [x, by] = [Math.round(card.x + card.width - 60), Math.round(card.y + card.height / 2)];
  await page.evaluate(([px, py]) => (window as unknown as Hooked).__juggle.put(0, px, py), [x, by]);
  const scrolled = await page.evaluate(() => [scrollY, document.querySelector(".blurb-scroll")!.scrollTop]);
  await page.touchscreen.tap(x, by);
  await step(page, 100);
  const after = await state(page);
  expect(after.juggles).toBe(1);
  expect(after.balls[0].vy).toBeLessThan(0);
  expect(await page.evaluate(() => [scrollY, document.querySelector(".blurb-scroll")!.scrollTop])).toEqual(scrolled);
  expect(await page.evaluate(() => visualViewport!.scale)).toBe(1);
});
