import type { Page } from "@playwright/test";
import { test, expect } from "./play";

test.describe.configure({ timeout: 300_000 });
test.use({ video: { mode: "on", size: { width: 1280, height: 800 } } });

const SIZES = [
  { width: 1280, height: 800 },
  { width: 2560, height: 1080 },
  { width: 390, height: 844 },
];

type Spot = { id: string; path: string; key: string; world: string[]; place: (page: Page) => Promise<void> };

const lockAt = (page: Page, id: string) => page.evaluate((x) => (window as unknown as { __lockAt: Record<string, () => number[]> }).__lockAt[x](), id);

async function moonReady(page: Page) {
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await page.waitForFunction(() => !!(window as unknown as { __moon?: unknown }).__moon);
  await page.keyboard.press("KeyA");
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
}

async function moonStand(page: Page, id: string, back: number) {
  await moonReady(page);
  const p = await lockAt(page, id);
  await page.evaluate(
    async ([q, d]) => {
      const [t, v] = await Promise.all(["/src/worlds/moon/terrain.ts", "/src/worlds/moon/vec.ts"].map((path) => import(/* @vite-ignore */ path)));
      const up = v.normalize(q);
      const away = v.normalize(v.tangent(v.sub(v.scale(t.SPAWN, t.RADIUS), q), up));
      const at = (q as number[]).map((x, i) => x + away[i] * (d as number));
      const u = v.normalize(at);
      const m = (window as unknown as { __moon: { stand(p: number[], t: number[]): void } }).__moon;
      m.stand(v.scale(u, t.surfaceRadius(u) + 0.3), q);
    },
    [p, back] as const,
  );
  await page.waitForTimeout(1500);
  await page.evaluate((q) => (window as unknown as { __moon: { face(p: number[]): void } }).__moon.face(q), await lockAt(page, id));
}

const SPOTS: Spot[] = [
  { id: "moon-hatch", path: "/moon", key: "key:vault", world: ["moon"], place: (page) => moonStand(page, "moon-hatch", 2.2) },
  { id: "moon-pad", path: "/moon", key: "key:galaxy", world: ["moon"], place: (page) => moonStand(page, "moon-pad", 2.4) },
  {
    id: "vault-freight",
    path: "/vault",
    key: "key:arcade",
    world: ["vault"],
    place: async (page) => {
      await page.waitForFunction(() => !!(window as unknown as { __vault?: unknown }).__vault, undefined, { timeout: 30_000 });
      await page.waitForTimeout(2000);
      await page.evaluate(() => {
        const v = (window as unknown as { __vault: { doorSpot(r: string): { x: number; z: number; yaw: number }; teleport(x: number, z: number, yaw: number): void } }).__vault;
        const s = v.doorSpot("/arcade");
        v.teleport(s.x, s.z, s.yaw);
      });
      await page.waitForTimeout(800);
      const q = await lockAt(page, "vault-freight");
      await page.evaluate((p) => (window as unknown as { __vault: { facePoint(x: number, y: number, z: number): void } }).__vault.facePoint(p[0], p[1], p[2]), q);
    },
  },
  {
    id: "arcade-freight",
    path: "/arcade",
    key: "key:vault",
    world: ["arcade"],
    place: async (page) => {
      await expect(page.getByTestId("arcade")).toHaveAttribute("data-room", "ready", { timeout: 30_000 });
      await page.evaluate(() => (window as unknown as { __arcade: { standDock(d: number): void } }).__arcade.standDock(3.4));
      await page.waitForTimeout(600);
      await page.evaluate(() => (window as unknown as { __arcade: { aim(p: string): void } }).__arcade.aim("lock:arcade-freight"));
    },
  },
  {
    id: "arcade-launch",
    path: "/arcade",
    key: "key:galaxy",
    world: ["arcade"],
    place: async (page) => {
      await expect(page.getByTestId("arcade")).toHaveAttribute("data-room", "ready", { timeout: 30_000 });
      const q = await lockAt(page, "arcade-launch");
      await page.evaluate((p) => {
        const a = (window as unknown as { __arcade: { goto(x: number, y: number, z: number, yaw: number, pitch: number): void } }).__arcade;
        const n = Math.hypot(p[0], p[2]) || 1;
        a.goto(p[0] - (p[0] / n) * 2.4, p[1] - 1.3, p[2] - (p[2] / n) * 2.4, 0, 0);
      }, q);
      await page.waitForTimeout(800);
      await page.evaluate(() => (window as unknown as { __arcade: { aim(p: string): void } }).__arcade.aim("lock:arcade-launch"));
    },
  },
];

function seed(page: Page, keys: string[], items: string[] = []) {
  return page.addInitScript(
    ([k, i]) => {
      if (sessionStorage.getItem("__locksSeeded")) return;
      sessionStorage.setItem("__locksSeeded", "1");
      sessionStorage.setItem("vault:solved", "1");
      localStorage.setItem("keys", JSON.stringify({ v: 1, keys: k }));
      localStorage.setItem("pocket", JSON.stringify({ v: 1, items: i, found: i, held: null }));
      localStorage.removeItem("locks");
    },
    [keys, items] as const,
  );
}

const locked = (page: Page) => page.evaluate(() => !!document.pointerLockElement);

async function take(page: Page, play: { clickIn(id: string): Promise<void>; capture(): Promise<void> }, id: string, s: Spot) {
  await page.keyboard.press("KeyI");
  await expect(page.getByTestId("pocket-panel")).toBeVisible();
  await page.waitForTimeout(900);
  await play.clickIn(`pocket-item-${id}`);
  await expect(page.getByTestId("pocket-panel")).toHaveCount(0);
  await s.place(page);
  if (!(await locked(page))) await play.capture();
  await s.place(page);
}

const opened = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("locks") ?? "null") as { open: string[] } | null)?.open ?? []);
const hovered = (page: Page, id: string) => page.locator(`[data-hover="lock:${id}"]`).count();

async function frames(page: Page, name: string) {
  for (const s of SIZES) {
    await page.setViewportSize(s);
    await page.waitForTimeout(700);
    await page.screenshot({ path: test.info().outputPath(`${name}-${s.width}x${s.height}.png`) });
  }
  await page.setViewportSize(SIZES[0]);
  await page.waitForTimeout(500);
}

for (const s of SPOTS) {
  test.describe(s.id, () => {
    test(`${s.id}: with no key it only rattles, and there is no key to take`, async ({ page, play }) => {
      await seed(page, s.world);
      await page.goto(s.path);
      await s.place(page);
      await play.capture();
      await s.place(page);
      await expect.poll(() => hovered(page, s.id), { timeout: 5_000 }).toBeGreaterThan(0);
      await frames(page, `${s.id}-nokey-shut`);
      await play.click(640, 400);
      await page.waitForTimeout(120);
      await page.screenshot({ path: test.info().outputPath(`${s.id}-nokey-rattle.png`) });
      await page.waitForTimeout(1200);
      expect(await opened(page)).not.toContain(s.id);
      await page.keyboard.press("KeyI");
      await expect(page.getByTestId("pocket-panel")).toBeVisible();
      await expect(page.getByTestId(`pocket-item-${s.key}`)).toHaveCount(0);
      await page.screenshot({ path: test.info().outputPath(`${s.id}-nokey-pocket.png`) });
    });

    test(`${s.id}: empty handed it rattles, a wrong item is refused, its key taken from the pocket wakes it and E opens it`, async ({ page, play }) => {
      await seed(page, [...s.world, s.key.slice(4)], ["lint"]);
      await page.goto(s.path);
      await s.place(page);
      await play.capture();
      await s.place(page);
      await expect.poll(() => hovered(page, s.id), { timeout: 5_000 }).toBeGreaterThan(0);
      await play.click(640, 400);
      await page.waitForTimeout(1200);
      expect(await opened(page)).not.toContain(s.id);
      await take(page, play, "lint", s);
      await page.waitForTimeout(800);
      await page.keyboard.press("KeyE");
      await page.waitForTimeout(150);
      await page.screenshot({ path: test.info().outputPath(`${s.id}-key-refused.png`) });
      await page.waitForTimeout(1200);
      expect(await opened(page)).not.toContain(s.id);
      await page.keyboard.press("KeyI");
      await expect(page.getByTestId("pocket-panel")).toBeVisible();
      await page.screenshot({ path: test.info().outputPath(`${s.id}-key-pocket.png`) });
      await page.keyboard.press("Escape");
      await take(page, play, s.key, s);
      await page.waitForTimeout(1500);
      await frames(page, `${s.id}-key-awake`);
      await page.keyboard.press("KeyE");
      await page.waitForTimeout(600);
      await page.screenshot({ path: test.info().outputPath(`${s.id}-key-opening.png`) });
      await expect.poll(() => opened(page), { timeout: 6_000 }).toContain(s.id);
      await page.waitForTimeout(2000);
      await frames(page, `${s.id}-key-open`);
    });
  });
}

test.describe("stage-door", () => {
  async function backstage(page: Page) {
    await page.goto("/");
    await expect(page.getByTestId("backstage-corner")).toBeVisible({ timeout: 30_000 });
    await page.getByTestId("backstage-corner").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("backstage-corner")).toHaveAttribute("data-state", "back", { timeout: 45_000 });
    await page.waitForTimeout(1000);
  }

  test("stage-door: with no key the door only rattles and the pocket stands aside", async ({ page, play }) => {
    await seed(page, ["backstage"]);
    await backstage(page);
    await frames(page, "stage-door-nokey-shut");
    await play.clickIn("backstage-stage-door");
    await page.waitForTimeout(1200);
    await expect(page.locator(".bs-doorwall")).toHaveAttribute("data-door", "shut");
    await expect(page.getByTestId("pocket")).toHaveCSS("visibility", "hidden");
  });

  test("stage-door: its padlock rattles, wakes for the Moon Key taken from the pocket and opens the door", async ({ page, play }) => {
    await seed(page, ["backstage", "moon"]);
    await backstage(page);
    await play.clickIn("backstage-stage-door");
    await page.waitForTimeout(1200);
    await expect(page.locator(".bs-doorwall")).toHaveAttribute("data-door", "shut");
    await play.clickIn("pocket-pouch");
    await expect(page.getByTestId("pocket-panel")).toBeVisible();
    await page.waitForTimeout(900);
    await page.screenshot({ path: test.info().outputPath("stage-door-key-pocket.png") });
    await play.clickIn("pocket-item-key:moon");
    await expect(page.getByTestId("pocket-panel")).toHaveCount(0);
    const box = (await page.getByTestId("backstage-stage-door").boundingBox())!;
    await play.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByTestId("lock-stage-door")).toHaveAttribute("data-lock", "awake");
    await frames(page, "stage-door-key-awake");
    await play.move(box.x + box.width / 2, box.y + box.height / 2);
    await play.clickIn("backstage-stage-door");
    await page.waitForTimeout(500);
    await page.screenshot({ path: test.info().outputPath("stage-door-key-opening.png") });
    await expect(page.locator(".bs-doorwall")).toHaveAttribute("data-door", "open");
    await page.waitForURL("**/moon", { timeout: 30_000 });
  });
});
