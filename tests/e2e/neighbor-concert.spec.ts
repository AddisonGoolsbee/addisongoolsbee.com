import { expect, test } from "../support/fixtures";
import type { Page } from "@playwright/test";
import type { ConcertState } from "../../src/features/neighbor/concert/act";

const SHOTS = process.env.CONCERT_SHOTS;
const COUNT = 6_553_600;

const state = (page: Page): Promise<ConcertState> => page.evaluate(() => window.__concert!.state());

function play(page: Page, last: number, how: "button" | "key") {
  return page.evaluate(
    async ([last, how]) => {
      const c = window.__concert!;
      const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
      const fire = () => {
        if (how === "button") document.querySelector("[data-testid=concert-clap]")!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, isPrimary: true }));
        else document.body.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " ", bubbles: true }));
      };
      let taps = 0;
      for (let guard = 0; guard < 2000; guard++) {
        const s = c.state();
        if (s.phase !== "play" || s.section > last) break;
        if (s.next === null) {
          await nap(20);
          continue;
        }
        const wait = s.next - performance.now();
        if (wait > 60) {
          await nap(wait - 50);
          continue;
        }
        while (performance.now() < s.next) await nap(1);
        fire();
        taps++;
        await nap(120);
      }
      return taps;
    },
    [last, how] as const,
  );
}

test("the invitation turns into a concert, and the concert ends in claps", { tag: "@realtime" }, async ({ page }) => {
  test.setTimeout(150_000);
  await page.addInitScript((count) => {
    if (localStorage.getItem("high-fives") !== null) return;
    localStorage.setItem("high-fives", String(count));
    localStorage.setItem("high-fives-seal", ((count + 1) * 7919).toString(36));
    const found = ["quiet-power-mittens", "neighbor-noise-complaint", "neighbor-cease-and-desist", "neighbor-postcard", "neighbor-invitation"];
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: found, found, held: null }));
  }, COUNT);
  const hits: string[] = [];
  page.on("request", (r) => r.url().includes("/hit/") && hits.push(r.url()));
  await page.goto("/hush");
  await page.waitForFunction(() => !!window.__concert && !!window.__far, null, { timeout: 30_000 });
  const root = page.getByTestId("hush");
  await expect(root).toHaveAttribute("data-concert", "wait");

  const [x, , z] = (await state(page)).stage;
  await page.evaluate(([x, z]) => window.__far!.stand(x, 0.4, z), [x, z] as const);
  await expect(root).toHaveAttribute("data-concert", "mittens");
  await page.evaluate(() => (window as unknown as { __pocket: { hold(id: string | null): void } }).__pocket.hold("quiet-power-mittens"));
  await expect(root).toHaveAttribute("data-concert", "greet");
  await page.evaluate(() => window.__concert!.begin());
  await expect(page.getByTestId("concert-clap")).toBeVisible();
  expect((await state(page)).earmuffs).toBe(false);

  expect(await play(page, 1, "button")).toBeGreaterThan(5);
  await expect.poll(async () => (await state(page)).section, { timeout: 15_000 }).toBe(2);
  const after = await state(page);
  expect(after.take).toBe(0);
  expect(after.bloom).toBeGreaterThan(0.1);
  expect(await page.evaluate(() => localStorage.getItem("high-fives"))).toBe(String(COUNT));
  expect(hits).toEqual([]);
  await page.evaluate((p) => window.__far!.face(p[0], p[1] - 0.9, p[2]), after.neighborAt);
  await page.waitForTimeout(600);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/playing.png` });

  await page.evaluate(() => window.__concert!.skip(6));
  expect(await play(page, 7, "key")).toBeGreaterThan(5);
  await expect(root).toHaveAttribute("data-concert", "finale", { timeout: 10_000 });
  await expect(page.getByTestId("audience")).toHaveAttribute("data-cheering", "");
  await expect.poll(async () => (await state(page)).his, { timeout: 6_000 }).toBeGreaterThan(2);
  await expect.poll(async () => (await state(page)).photo, { timeout: 6_000 }).toBe(true);
  const { photoAt } = await state(page);
  await page.evaluate((p) => window.__far!.face(p[0], p[1] - 0.3, p[2]), photoAt);
  await page.waitForTimeout(600);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/finale.png` });

  await expect(page.getByTestId("neighbor-letter")).toHaveAttribute("data-letter", "thanks", { timeout: 8_000 });
  await expect(page.getByTestId("neighbor-letter")).toContainText("Thank you.");
  await page.getByTestId("neighbor-letter-close").click();
  await expect(root).toHaveAttribute("data-concert", "after", { timeout: 8_000 });
  const pocket = await page.evaluate(() => (window as unknown as { __pocket: { found(id: string): boolean } }).__pocket.found("neighbor-thank-you-note"));
  expect(pocket).toBe(true);
  const songs = await page.evaluate(() => (window as unknown as { __jukebox: { songs(): string[] } }).__jukebox.songs());
  expect(songs).toContain("quiet-piece");
});
