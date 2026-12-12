import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";

type Hyper = {
  root: string;
  inside: boolean;
  cell: string;
  seen: number;
  instances: number;
  pose(): { dx: number; dy: number; angle: number };
  travel(a: number, b: number): void;
  center(): void;
  cost(): number;
};

declare global {
  interface Window {
    __hyper: Hyper;
    __lost: { stand(x: number, z: number): void; facePoint(x: number, y: number, z: number): void; look(dx: number, dy: number): void; colors(): number; feet(): [number, number, number] };
  }
}

const DOOR = { x: 4.5, z: 16 };
const MID = Math.acosh(Math.cos(Math.PI / 5) / Math.sin(Math.PI / 4));
const lost = (page: Page) => page.getByTestId("lost");
const num = async (page: Page, key: string) => Number(await lost(page).getAttribute(`data-${key}`));

async function inFrames(page: Page, n: number, what: string, done: () => Promise<boolean>) {
  const start = await num(page, "frame");
  let outcome = "waiting";
  await expect
    .poll(
      async () => {
        const frame = await num(page, "frame");
        outcome = (await done()) ? "reached" : frame - start > n ? `not after ${frame - start} frames` : "waiting";
        return outcome;
      },
      { timeout: 120_000 },
    )
    .not.toBe("waiting");
  expect(outcome, what).toBe("reached");
}

async function open(page: Page) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => {
    Element.prototype.requestPointerLock = () => Promise.reject(new Error("the mouse stays free in this test"));
  });
  await page.goto("/lost");
  await expect(lost(page)).toHaveAttribute("data-ready", "1");
  await page.waitForFunction(() => Number(document.querySelector<HTMLElement>("[data-testid=lost]")!.dataset.frame) > 4 && !!window.__hyper);
}

async function walkIn(page: Page) {
  await page.evaluate((d) => {
    window.__lost.stand(d.x, d.z - 1.6);
    window.__lost.facePoint(d.x, 1.4, d.z + 6);
  }, DOOR);
  await expect(lost(page)).toHaveAttribute("data-hyper", "out");
  await page.keyboard.down("KeyW");
  await inFrames(page, 200, "through the door", async () => (await lost(page).getAttribute("data-hyper")) === "in");
  await page.keyboard.up("KeyW");
}

test("a door standing alone at the edge of the lost and found opens onto curved space", async ({ page }) => {
  await open(page);
  await page.evaluate((d) => {
    window.__lost.stand(d.x, d.z - 3);
    window.__lost.facePoint(d.x, 1.2, d.z + 4);
  }, DOOR);
  await inFrames(page, 6, "settled", async () => true);
  expect(await page.evaluate(() => window.__lost.colors())).toBeGreaterThan(12);
  expect(await page.evaluate(() => window.__hyper.instances)).toBeGreaterThan(100);
  await walkIn(page);
  expect(await page.evaluate(() => window.__hyper.cell === window.__hyper.root)).toBe(true);
  await expect(page.getByText(/press|click|drag|WASD|hyperbolic/i)).toHaveCount(0);
});

test("five right-angle corners around one post bring you home turned a quarter", async ({ page }) => {
  await open(page);
  await walkIn(page);
  const loop = await page.evaluate((mid) => {
    const h = window.__hyper;
    h.center();
    const cells = [];
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI) / 2;
      h.travel(2 * mid * Math.cos(a), 2 * mid * Math.sin(a));
      cells.push(h.cell);
    }
    return { cells, end: h.pose(), root: h.root };
  }, MID);
  expect(new Set(loop.cells).size).toBe(5);
  expect(loop.cells[4]).toBe(loop.root);
  expect(Math.hypot(loop.end.dx, loop.end.dy)).toBeLessThan(1e-6);
  expect(Math.abs(Math.abs(loop.end.angle) - Math.PI / 2)).toBeLessThan(1e-6);
  const four = await page.evaluate((mid) => {
    const h = window.__hyper;
    h.center();
    for (let i = 0; i < 4; i++) h.travel(2 * mid * Math.cos((i * Math.PI) / 2), 2 * mid * Math.sin((i * Math.PI) / 2));
    return { cell: h.cell, root: h.root };
  }, MID);
  expect(four.cell).not.toBe(four.root);
});

test("however far you walk, the rooms in view and the frame cost stay bounded", async ({ page }) => {
  await open(page);
  await walkIn(page);
  const counts = await page.evaluate((mid) => {
    const h = window.__hyper;
    const out: number[] = [];
    for (let i = 0; i < 60; i++) {
      h.travel(2 * mid, 0);
      out.push(h.seen);
    }
    return { out, key: h.cell.length };
  }, MID);
  expect(Math.max(...counts.out)).toBeLessThan(900);
  expect(Math.min(...counts.out)).toBeGreaterThan(100);
  expect(counts.key).toBeGreaterThan(60);
  await inFrames(page, 20, "frames after the long walk", async () => true);
  expect(await page.evaluate(() => window.__hyper.cost())).toBeLessThan(25);
});

test("walking back out through the door puts you back on the lost and found floor", async ({ page }) => {
  await open(page);
  await walkIn(page);
  await page.keyboard.down("KeyW");
  await inFrames(page, 30, "inside a little", async () => true);
  await page.keyboard.up("KeyW");
  await page.evaluate(() => window.__lost.look(1428, 0));
  await page.keyboard.down("KeyW");
  await inFrames(page, 300, "back out", async () => (await lost(page).getAttribute("data-hyper")) === "out");
  await inFrames(page, 20, "on the floor", async () => true);
  await page.keyboard.up("KeyW");
  const feet = await page.evaluate(() => window.__lost.feet());
  expect(feet[2]).toBeLessThan(DOOR.z);
  expect(feet[1]).toBeGreaterThan(-0.2);
});
