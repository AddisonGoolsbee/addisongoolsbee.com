import { expect, test } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { ConcertState } from "../../src/features/neighbor/concert/act";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const SHOTS = process.env.CONCERT_SHOTS;
const COUNT = 6_553_600;

const state = (page: Page): Promise<ConcertState> => page.evaluate(() => window.__concert!.state());
const onScreen = ([x, y, z]: [number, number, number]) => z < 1 && Math.abs(x) < 0.95 && Math.abs(y) < 0.95;

async function tapAlong(page: Page, last: number, at: { x: number; y: number }) {
  let taps = 0;
  let lampSeen = 0;
  for (let guard = 0; guard < 400; guard++) {
    const [s, now] = await page.evaluate(() => [window.__concert!.state(), performance.now()] as const);
    if (s.phase !== "play" || s.section > last) break;
    if (onScreen(s.lamp)) lampSeen++;
    if (s.next === null || s.next - now > 400) {
      await page.waitForTimeout(s.next === null ? 50 : Math.min(300, s.next - now - 350));
      continue;
    }
    await page.waitForTimeout(Math.max(0, s.next - now - 20));
    await page.touchscreen.tap(at.x, at.y);
    taps++;
    await page.waitForTimeout(120);
  }
  return { taps, lampSeen };
}

test("on a phone the concert plays by tapping, all the way to the Thank You Note", { tag: "@realtime" }, async ({ page }) => {
  test.setTimeout(150_000);
  await page.addInitScript((count) => {
    if (localStorage.getItem("high-fives") !== null) return;
    localStorage.setItem("high-fives", String(count));
    localStorage.setItem("high-fives-seal", ((count + 1) * 7919).toString(36));
    const found = ["quiet-power-mittens", "neighbor-noise-complaint", "neighbor-cease-and-desist", "neighbor-postcard", "neighbor-invitation"];
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: found, found, held: null }));
    localStorage.setItem("quiet-mittens", "off");
  }, COUNT);
  await page.goto("/hush");
  await page.waitForFunction(() => !!window.__concert && !!window.__far, null, { timeout: 30_000 });
  const root = page.getByTestId("hush");
  await expect(root).toHaveAttribute("data-concert", "wait");
  await expect(page.getByTestId("touch-stick")).toBeVisible();

  const [x, , z] = (await state(page)).stage;
  await page.evaluate(([x, z]) => window.__far!.stand(x, 0.4, z), [x, z] as const);
  await expect(root).toHaveAttribute("data-concert", "greet");
  await expect
    .poll(
      async () => {
        await page.evaluate(() => window.__far!.skip());
        return (await state(page)).phase;
      },
      { timeout: 20_000, intervals: [300] },
    )
    .toBe("play");

  const clap = page.getByTestId("concert-clap");
  await expect(clap).toBeInViewport();
  const box = (await clap.boundingBox())!;
  for (const id of ["touch-stick", "touch-jump"]) {
    const other = (await page.getByTestId(id).boundingBox())!;
    const apart = box.x + box.width <= other.x || other.x + other.width <= box.x || box.y + box.height <= other.y || other.y + other.height <= box.y;
    expect(apart, `the Clap button clears ${id}`).toBe(true);
  }
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

  const first = await tapAlong(page, 1, at);
  expect(first.taps).toBeGreaterThan(5);
  expect(first.lampSeen, "the beat lamp stays on screen").toBeGreaterThan(5);
  await expect.poll(async () => (await state(page)).section, { timeout: 15_000 }).toBe(2);
  const played = await state(page);
  expect(played.take).toBe(0);
  expect(played.total).toBeGreaterThanOrEqual(4);
  expect(await page.evaluate(() => [window.visualViewport!.scale, scrollX, scrollY])).toEqual([1, 0, 0]);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/phone-concert.png` });

  await page.evaluate(() => window.__concert!.skip(6));
  const last = await tapAlong(page, 7, at);
  expect(last.taps).toBeGreaterThan(5);
  await expect(root).toHaveAttribute("data-concert", "finale", { timeout: 10_000 });
  await expect(page.getByTestId("audience")).toHaveAttribute("data-cheering", "");
  await expect.poll(async () => (await state(page)).his, { timeout: 6_000 }).toBeGreaterThan(2);
  await expect.poll(async () => (await state(page)).photo, { timeout: 6_000 }).toBe(true);

  const letter = page.getByTestId("neighbor-letter");
  await expect(letter).toHaveAttribute("data-letter", "thanks", { timeout: 8_000 });
  await expect(letter).toContainText("Thank you.");
  await expect(page.getByTestId("neighbor-letter-close")).toBeInViewport();
  await page.getByTestId("neighbor-letter-close").tap();
  await expect(root).toHaveAttribute("data-concert", "after", { timeout: 8_000 });
  expect(await page.evaluate(() => (window as unknown as { __pocket: { found(id: string): boolean } }).__pocket.found("neighbor-thank-you-note"))).toBe(true);
});
