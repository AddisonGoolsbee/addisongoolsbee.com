import type { Page } from "@playwright/test";
import { test, expect, type Player } from "./play";

test.describe.configure({ timeout: 300_000 });
test.use({ video: { mode: "on", size: { width: 1280, height: 800 } } });

const SIZES = [
  { width: 1280, height: 800 },
  { width: 2560, height: 1080 },
  { width: 390, height: 844 },
];

type P = [number, number, number];
type Moon = { loft(): { arrive: P; end: P; up: P }; finds(): { open: boolean; rattles: number; leaf: P }; stand(p: P, t: P): void; face(p: P): void };
const moon = <T>(page: Page, fn: (m: Moon, a: unknown) => T, arg?: unknown) => page.evaluate(([f, a]) => new Function("m", "a", `return (${f})(m, a)`)((window as unknown as { __moon: Moon }).__moon, a), [fn.toString(), arg] as const) as Promise<T>;
const lockAt = (page: Page) => page.evaluate(() => (window as unknown as { __lockAt: Record<string, () => P> }).__lockAt["moon-loft"]());
const fired = (page: Page) => page.evaluate(() => (window as unknown as { __sfx: { fired: string[] } }).__sfx.fired.slice());
const hover = (page: Page) => page.getByTestId("moon-world").getAttribute("data-hover");

async function frames(page: Page, name: string) {
  for (const s of SIZES) {
    await page.setViewportSize(s);
    await page.waitForTimeout(800);
    await page.screenshot({ path: test.info().outputPath(`${name}-${s.width}x${s.height}.png`) });
  }
  await page.setViewportSize(SIZES[0]);
  await page.waitForTimeout(500);
}

function seed(page: Page, pocket: string[]) {
  return page.addInitScript((p) => {
    if (sessionStorage.getItem("__loftSeeded")) return;
    sessionStorage.setItem("__loftSeeded", "1");
    localStorage.clear();
    localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon"] }));
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: p, found: p, held: null }));
    sessionStorage.setItem("moon:here", JSON.stringify([0, 400, 0, 0, 0, 1, -0.3, 0]));
  }, pocket);
}

async function upTheLine(page: Page, play: Player) {
  await page.goto("/moon");
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-place", "loft", { timeout: 20_000 });
  await page.waitForTimeout(1500);
  const { end } = await moon(page, (m) => m.loft());
  const { leaf } = await moon(page, (m) => m.finds());
  await moon(page, (m, a) => m.stand((a as P[])[0], (a as P[])[1]), [end, leaf]);
  await page.waitForTimeout(1200);
  await play.capture();
  await moon(page, (m, a) => m.face(a as P), await lockAt(page));
}

async function walkToDoor(page: Page, play: Player) {
  await play.hold("KeyW", 1700);
  await page.waitForTimeout(600);
  await moon(page, (m, a) => m.face(a as P), await lockAt(page));
  await page.waitForTimeout(600);
}

async function take(page: Page, play: Player, id: string) {
  await page.keyboard.press("KeyI");
  await expect(page.getByTestId("pocket-panel")).toBeVisible();
  await page.waitForTimeout(900);
  await page.screenshot({ path: test.info().outputPath(`loft-${id}-pocket.png`) });
  await play.clickIn(`pocket-item-${id}`);
  await expect(page.getByTestId("pocket-panel")).toHaveCount(0);
  if (!(await page.evaluate(() => !!document.pointerLockElement))) await play.capture();
  else await play.move(640, 400);
  await moon(page, (m, a) => m.face(a as P), await lockAt(page));
  await page.waitForTimeout(600);
}

test("loft: from the line top the padlock shows on the door; empty handed it rattles and the door stays shut", async ({ page, play }) => {
  await seed(page, []);
  await upTheLine(page, play);
  await frames(page, "loft-nokey-arrive");
  await walkToDoor(page, play);
  await expect.poll(() => hover(page), { timeout: 5_000 }).toMatch(/^(lock:moon-loft|stage-door)$/);
  await frames(page, "loft-nokey-door");
  const before = (await moon(page, (m) => m.finds())).rattles;
  await play.click(640, 400);
  await page.waitForTimeout(150);
  await page.screenshot({ path: test.info().outputPath("loft-nokey-rattle.png") });
  await expect.poll(async () => (await moon(page, (m) => m.finds())).rattles, { timeout: 3_000 }).toBeGreaterThan(before);
  expect(await fired(page)).toContain("locked.rattle");
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(1200);
  expect((await moon(page, (m) => m.finds())).open).toBe(false);
  await page.keyboard.press("KeyI");
  await expect(page.getByTestId("pocket-panel")).toBeVisible();
  await expect(page.getByTestId("pocket-item-moon-key")).toHaveCount(0);
});

test("loft: the Brass Key taken from the pocket wakes the padlock and E opens the door", async ({ page, play }) => {
  await seed(page, ["moon-key", "lint"]);
  await upTheLine(page, play);
  await walkToDoor(page, play);
  await expect.poll(() => hover(page), { timeout: 5_000 }).toMatch(/^(lock:moon-loft|stage-door)$/);
  const before = (await moon(page, (m) => m.finds())).rattles;
  await play.click(640, 400);
  await expect.poll(async () => (await moon(page, (m) => m.finds())).rattles, { timeout: 3_000 }).toBeGreaterThan(before);
  await page.waitForTimeout(1200);
  await take(page, play, "lint");
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(150);
  await page.screenshot({ path: test.info().outputPath("loft-key-refused.png") });
  await page.waitForTimeout(1200);
  expect((await moon(page, (m) => m.finds())).open).toBe(false);
  await take(page, play, "moon-key");
  await page.waitForTimeout(1200);
  await frames(page, "loft-key-awake");
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(600);
  await page.screenshot({ path: test.info().outputPath("loft-key-opening.png") });
  await expect.poll(async () => (await moon(page, (m) => m.finds())).open, { timeout: 6_000 }).toBe(true);
  await page.waitForTimeout(2000);
  await play.hold("KeyS", 500);
  const { leaf } = await moon(page, (m) => m.finds());
  await moon(page, (m, a) => m.face(a as P), leaf);
  await page.waitForTimeout(600);
  await frames(page, "loft-key-open");
});
