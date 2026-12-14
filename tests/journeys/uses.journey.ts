import type { Page } from "@playwright/test";
import { test, expect, type Player } from "./play";

test.describe.configure({ timeout: 300_000 });
test.use({ video: { mode: "on", size: { width: 1280, height: 800 } } });

const SIZES = [
  { width: 1280, height: 800 },
  { width: 2560, height: 1080 },
  { width: 390, height: 844 },
];

async function frames(page: Page, name: string) {
  for (const s of SIZES) {
    await page.setViewportSize(s);
    await page.waitForTimeout(700);
    await page.screenshot({ path: test.info().outputPath(`${name}-${s.width}x${s.height}.png`) });
  }
  await page.setViewportSize(SIZES[0]);
  await page.waitForTimeout(500);
}

const items = (page: Page) => page.getByTestId("pocket").getAttribute("data-items");
const locked = (page: Page) => page.evaluate(() => !!document.pointerLockElement);

function seed(page: Page, keys: string[], pocket: string[], extra: Record<string, string> = {}) {
  return page.addInitScript(
    ([k, p, x]) => {
      if (sessionStorage.getItem("__usesSeeded")) return;
      sessionStorage.setItem("__usesSeeded", "1");
      localStorage.clear();
      localStorage.setItem("keys", JSON.stringify({ v: 1, keys: k }));
      localStorage.setItem("pocket", JSON.stringify({ v: 1, items: p, found: p, held: null }));
      for (const [key, value] of Object.entries(x)) (key.startsWith("session:") ? sessionStorage : localStorage).setItem(key.replace(/^session:/, ""), value);
    },
    [keys, pocket, extra] as const,
  );
}

async function take(page: Page, play: Player, id: string) {
  await page.keyboard.press("KeyI");
  await expect(page.getByTestId("pocket-panel")).toBeVisible();
  await page.waitForTimeout(900);
  await page.screenshot({ path: test.info().outputPath(`${id}-pocket.png`) });
  await play.clickIn(`pocket-item-${id}`);
  await expect(page.getByTestId("pocket-panel")).toHaveCount(0);
  await expect(page.getByTestId("pocket")).toHaveAttribute("data-held", id);
  if (!(await locked(page))) await play.capture();
  else await play.move(640, 400);
}

test("the Holey Token, taken from the pocket and clicked on the station vending machine, comes back as ice", async ({ page, play }) => {
  await seed(page, ["station"], ["token"], { "station:v1": JSON.stringify({ airlock: true, pried: false, bay: false, on: [] }) });
  await page.goto("/station");
  await expect(page.getByTestId("station")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await page.evaluate(() => (window as unknown as { __station: { skipIntro(): void } }).__station.skipIntro());
  await expect(page.getByTestId("station")).toHaveAttribute("data-mode", "play");
  const call = (fn: string, ...args: unknown[]) => page.evaluate(([f, a]) => (window as unknown as { __station: Record<string, (...x: unknown[]) => unknown> }).__station[f as string](...(a as unknown[])), [fn, args] as const);
  await call("place", [-0.3, 0, -10.6], 0, 0);
  await call("face", [-0.3, 1.6, 0]);
  await play.capture();
  await frames(page, "token-before");
  await take(page, play, "token");
  await call("place", [-0.3, 0, -10.6], 0, 0);
  await call("face", "vending");
  await expect(page.getByTestId("station")).toHaveAttribute("data-hover", "vending", { timeout: 5_000 });
  await frames(page, "token-held");
  expect(await items(page)).toMatch(/\btoken\b/);
  await play.click(640, 400);
  await page.waitForTimeout(400);
  await page.screenshot({ path: test.info().outputPath("token-using.png") });
  await expect.poll(() => items(page), { timeout: 8_000 }).toMatch(/\bice\b/);
  expect(await items(page)).not.toMatch(/\btoken\b/);
  await page.waitForTimeout(1500);
  await frames(page, "token-after");
});

test("the Stopped Watch, taken from the pocket, used with E at a vault version door, runs backwards", async ({ page, play }) => {
  await seed(page, ["vault"], ["watch"], { "session:vault:solved": "1" });
  await page.goto("/vault");
  await expect(page.getByTestId("vault")).toHaveAttribute("data-phase", "walk", { timeout: 30_000 });
  await play.capture();
  await frames(page, "watch-before");
  await take(page, play, "watch");
  type V = { doorSpot(r: string): { x: number; z: number; yaw: number }; teleport(x: number, z: number, yaw: number): void; facePoint(x: number, y: number, z: number): void; point(id: string): [number, number, number] };
  await page.evaluate(() => {
    const v = (window as unknown as { __vault: V }).__vault;
    const s = v.doorSpot("/v1_0");
    v.teleport(s.x, s.z, s.yaw);
    v.facePoint(...v.point("/v1_0"));
  });
  await expect(page.getByTestId("interact-label")).toHaveText("v1.0", { timeout: 5_000 });
  await frames(page, "watch-held");
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(400);
  await page.screenshot({ path: test.info().outputPath("watch-using.png") });
  await expect.poll(() => items(page), { timeout: 8_000 }).toMatch(/\brunning-watch\b/);
  expect(await items(page)).not.toMatch(/(^|\s)watch(\s|$)/);
  await page.waitForTimeout(1500);
  await frames(page, "watch-after");
});

test("Vending Machine Ice held with Moon Dust carried, used with E on the moon, becomes a Pocket Comet", async ({ page, play }) => {
  await seed(page, ["moon"], ["ice", "moon-dust"]);
  await page.goto("/moon");
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await page.keyboard.press("KeyA");
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
  await play.capture();
  await frames(page, "ice-before");
  await take(page, play, "ice");
  await page.waitForTimeout(800);
  await frames(page, "ice-held");
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(500);
  await page.screenshot({ path: test.info().outputPath("ice-using.png") });
  await expect.poll(() => items(page), { timeout: 8_000 }).toMatch(/\bcomet\b/);
  expect(await items(page)).not.toMatch(/\bice\b|\bmoon-dust\b/);
  await page.waitForTimeout(1500);
  await frames(page, "ice-after");
});
