import { test, expect } from "../support/fixtures";
import type { Page } from "@playwright/test";
import { WELCOME } from "../../src/features/neighbor/dialogue";
import { pageTime } from "../support/site";

type Point = [number, number, number];
type W = { __moon: { neighbor(): { door: Point; intercom: Point; front: Point; yard: Point; up: Point; talk: string | null; skip(): void }; stand(p: number[], toward: number[]): void; face(p: number[]): void } };
const SHOTS = process.env.NEIGHBOR_SHOTS;
const world = (page: Page) => page.getByTestId("moon-world");
const door = (page: Page) => page.evaluate(() => (window as unknown as W).__moon.neighbor()) as Promise<{ door: Point; intercom: Point; front: Point; yard: Point; up: Point; talk: string | null }>;
const centre = (page: Page) => [page.viewportSize()!.width / 2, page.viewportSize()!.height / 2] as const;
const bubble = (page: Page, id: string) =>
  page.evaluate((id) => {
    const el = document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
    return { shown: el.style.opacity === "1", at: el.style.transform, text: el.textContent ?? "" };
  }, id);
const shot = (page: Page, name: string) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : Promise.resolve());

test.use({ viewport: { width: 1440, height: 900 }, lite: !SHOTS });

test("once the door opens, his welcome stays at the intercom you're standing at, waits while you look away, and moves over his head when you can see him", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("pocket") !== null) return;
    const ids = ["neighbor-noise-complaint", "neighbor-cease-and-desist"];
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ids, found: ids, held: "neighbor-cease-and-desist" }));
    localStorage.setItem("neighbor", JSON.stringify({ v: 1, heard: ["complaint"], knocks: 0 }));
  });
  await page.goto("/");
  await page.evaluate(() => {
    const h = { edge: "stage-door", offset: [0, 0, 0], yaw: 0, pitch: 0, velocity: [0, 0, 0] };
    history.pushState({ handoff: h }, "", "/moon");
    dispatchEvent(new PopStateEvent("popstate", { state: { handoff: h } }));
  });
  await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
  const d = await door(page);
  const off = d.intercom.map((v, i) => v - d.door[i]);
  const rise = off.reduce((s, v, i) => s + v * d.up[i], 0);
  const atIntercom = d.front.map((v, i) => v + off[i] - rise * d.up[i]) as Point;
  const behind = atIntercom.map((v, i) => 2 * v - d.intercom[i]) as Point;
  await page.evaluate(({ p, t }) => (window as unknown as W).__moon.stand(p, t), { p: atIntercom, t: d.intercom });
  await page.waitForFunction(() => window.__realm!.stats().ready.includes("neighbor"), null, { timeout: 40_000 });
  await page.mouse.click(...centre(page));
  await page.evaluate((p) => (window as unknown as W).__moon.face(p), d.intercom);
  await page.mouse.move(...centre(page));
  await expect(world(page)).toHaveAttribute("data-hover", "neighbor-intercom");
  await page.mouse.click(...centre(page));
  await expect(world(page)).toHaveAttribute("data-neighbor-talk", "cease", { timeout: 5_000 });
  await expect.poll(async () => (await bubble(page, "neighbor-talk")).shown).toBe(true);
  const box = (await bubble(page, "neighbor-talk")).at;
  await expect.poll(async () => {
    await page.evaluate(() => (window as unknown as W).__moon.neighbor().skip());
    return (await door(page)).talk;
  }, { intervals: [40], timeout: 10_000 }).toBeFalsy();
  await expect(world(page)).toHaveAttribute("data-neighbor-door", "open", { timeout: 5_000 });

  await expect.poll(async () => (await bubble(page, "house-talk")).shown, { timeout: 10_000 }).toBe(true);
  const first = await bubble(page, "house-talk");
  expect(first.at).toBe(box);
  expect(first.text.length > 0 && WELCOME.slice(0, 2).some((l) => l.text.startsWith(first.text))).toBe(true);
  await shot(page, "welcome-at-intercom");

  await page.evaluate((p) => (window as unknown as W).__moon.face(p), behind);
  await expect.poll(async () => (await bubble(page, "house-talk")).shown).toBe(false);
  const held = (await bubble(page, "house-talk")).text;
  await pageTime(page, 2_500);
  expect((await bubble(page, "house-talk")).text).toBe(held);

  await page.evaluate((p) => (window as unknown as W).__moon.face(p), d.intercom);
  await expect.poll(async () => bubble(page, "house-talk")).toMatchObject({ shown: true, at: box });

  await page.evaluate(({ p, t }) => (window as unknown as W).__moon.stand(p, t), { p: d.front, t: d.door });
  await page.evaluate((p) => (window as unknown as W).__moon.face(p), d.door);
  await expect.poll(async () => { const b = await bubble(page, "house-talk"); return b.shown && b.at !== box; }).toBe(true);
  await shot(page, "welcome-over-his-head");
});
