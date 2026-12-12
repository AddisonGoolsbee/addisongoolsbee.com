import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";

type Status = { id: string; world: string; reached: boolean };
type Hidden = { list(): Status[]; reset(): void; zones: Map<string, { center: number[]; size: number[]; find: number[] }> };
type Stand = { stand(...a: number[]): void; facePoint?(x: number, y: number, z: number): void };

declare global {
  interface Window {
    __hidden: Hidden;
  }
}

async function open(page: Page, world: "desk" | "lost" | "inside") {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => {
    Element.prototype.requestPointerLock = () => Promise.reject(new Error("the mouse stays free in this test"));
  });
  await page.goto(`/${world}`);
  await expect(page.getByTestId(world)).toHaveAttribute("data-ready", "1");
  await page.waitForFunction((w) => Number(document.querySelector<HTMLElement>(`[data-testid=${w}]`)!.dataset.frame) > 4, world);
}

const reached = (page: Page, id: string) => page.evaluate((i) => window.__hidden.list().find((s) => s.id === i)?.reached ?? null, id);

const settle = (page: Page, world: string, frames = 40) =>
  page.evaluate(
    ([w, n]) => {
      const el = document.querySelector<HTMLElement>(`[data-testid=${w}]`)!;
      const start = Number(el.dataset.frame);
      return new Promise<void>((done) => {
        const tick = () => (Number(el.dataset.frame) >= start + Number(n) ? done() : requestAnimationFrame(tick));
        tick();
      });
    },
    [world, String(frames)] as const,
  );

test("the dev hook lists every hidden spot and none are reached on a fresh visit", async ({ page }) => {
  await open(page, "lost");
  const list = await page.evaluate(() => window.__hidden.list());
  expect(list.length).toBe(24);
  expect(new Set(list.map((s) => s.id)).size).toBe(list.length);
  expect(list.every((s) => !s.reached)).toBe(true);
  const lost = list.filter((s) => s.world === "lost").map((s) => s.id).sort();
  expect(lost.length).toBeGreaterThan(1);
  expect(await page.evaluate(() => [...window.__hidden.zones.keys()].sort())).toEqual(lost);
  await expect(page.getByText(/hidden|secret spot|press|click/i)).toHaveCount(0);
});

for (const [world, id] of [
  ["lost", "lost-void"],
  ["lost", "lost-den"],
  ["desk", "desk-monitor"],
  ["desk", "desk-drawer"],
] as const) {
  test(`standing in ${id} marks it reached and remembers it`, async ({ page }) => {
    await open(page, world);
    expect(await reached(page, id)).toBe(false);
    const zone = await page.evaluate((i) => window.__hidden.zones.get(i)!, id);
    const [x, y, z] = zone.center;
    const floor = y - zone.size[1] / 2 + 0.05;
    await page.evaluate(([w, a, b, c]) => (window as unknown as Record<string, Stand>)[`__${w}`].stand(Number(a), Number(c), Number(b)), [world, x, floor, z] as const);
    await settle(page, world);
    await expect.poll(() => reached(page, id)).toBe(true);
    await page.reload();
    await expect(page.getByTestId(world)).toHaveAttribute("data-ready", "1");
    expect(await reached(page, id)).toBe(true);
  });
}

test("the jar in the neck of the jug can be stood in", async ({ page }) => {
  await open(page, "inside");
  await page.evaluate(() => (window as unknown as Record<string, Stand>).__inside.stand(Math.PI / 2, 28.2, 3.5));
  await settle(page, "inside");
  await expect.poll(() => reached(page, "inside-jar")).toBe(true);
});
