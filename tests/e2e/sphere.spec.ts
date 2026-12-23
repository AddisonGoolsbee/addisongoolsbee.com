import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";

type Sphere = {
  root: string;
  inside: boolean;
  cell: string;
  instances: number;
  plan: { belt: string[]; corner: string[]; far: string; deck: string };
  pose(): number[];
  travel(a: number, b: number): void;
  visit(key: string): boolean;
  equator(psi: number, off?: number, turnTo?: number, y?: number): { cell: string; height: number };
  face(key: string, y?: number): boolean;
  toward(psi: number, y?: number): boolean;
  reachable(): boolean;
  cost(): number;
  intrusions(): string[];
};

declare global {
  interface Window {
    __sphere: Sphere;
  }
}

const DOOR = { x: -9, z: 16 };
const MID = Math.PI / 4;
const lost = (page: Page) => page.getByTestId("lost");
const num = async (page: Page, key: string) => Number(await lost(page).getAttribute(`data-${key}`));
const found = (page: Page, id: string) => page.evaluate((x) => window.__pocket!.found(x), id);
const items = async (page: Page) => ((await page.getByTestId("pocket").getAttribute("data-items")) ?? "").split(" ");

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

async function waitFrames(page: Page, n: number) {
  const start = await num(page, "frame");
  await expect.poll(async () => (await num(page, "frame")) - start, { timeout: 120_000 }).toBeGreaterThanOrEqual(n);
}

async function open(page: Page) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => {
    Element.prototype.requestPointerLock = () => Promise.reject(new Error("the mouse stays free in this test"));
  });
  await page.goto("/lost");
  await expect(lost(page)).toHaveAttribute("data-ready", "1");
  await page.waitForFunction(() => Number(document.querySelector<HTMLElement>("[data-testid=lost]")!.dataset.frame) > 4 && !!window.__sphere);
}

async function walkIn(page: Page) {
  await page.evaluate((d) => {
    window.__lost!.stand(d.x, d.z - 1.6);
    window.__lost!.facePoint(d.x, 1.4, d.z + 6);
  }, DOOR);
  await expect(lost(page)).toHaveAttribute("data-sphere", "out");
  await page.keyboard.down("KeyW");
  await inFrames(page, 200, "through the door", async () => (await lost(page).getAttribute("data-sphere")) === "in");
  await page.keyboard.up("KeyW");
}

test("a second door at the edge of the lost and found opens onto a small round world", async ({ page }) => {
  await open(page);
  await page.evaluate((d) => {
    window.__lost!.stand(d.x, d.z - 3);
    window.__lost!.facePoint(d.x, 1.2, d.z + 4);
  }, DOOR);
  await waitFrames(page, 6);
  expect(await page.evaluate(() => window.__sphere.instances)).toBeGreaterThan(20);
  expect(await page.evaluate(() => window.__sphere.intrusions()), "nothing in the lost and found reaches past the door into the hall behind it").toEqual([]);
  expect(await page.evaluate(() => window.__hyper.intrusions())).toEqual([]);
  await walkIn(page);
  expect(await page.evaluate(() => window.__sphere.cell === window.__sphere.root)).toBe(true);
  await expect(page.getByText(/press|click|drag|WASD|spher|globe/i)).toHaveCount(0);
  await waitFrames(page, 20);
  expect(await page.evaluate(() => window.__sphere.cost())).toBeLessThan(25);
});

test("four rooms dead straight come back to the start facing the same way, and round one corner is three", async ({ page }) => {
  await open(page);
  await walkIn(page);
  const plan = await page.evaluate(() => window.__sphere.plan);
  const four = await page.evaluate((mid) => {
    const s = window.__sphere;
    s.visit(s.root);
    const cells = [];
    for (let i = 0; i < 4; i++) {
      s.travel(2 * mid, 0);
      cells.push(s.cell);
    }
    return { cells, pose: s.pose(), root: s.root };
  }, MID);
  expect(new Set(four.cells).size).toBe(4);
  expect(four.cells[3]).toBe(four.root);
  expect(four.cells).toContain(plan.far);
  expect(Math.max(...four.pose.map((v, i) => Math.abs(v - (i % 4 === 0 ? 1 : 0))))).toBeLessThan(1e-6);

  const corner = await page.evaluate((mid) => {
    const s = window.__sphere;
    s.visit(s.root);
    const cells = [];
    for (let i = 0; i < 3; i++) {
      s.travel(2 * mid * Math.cos((i * Math.PI) / 2), 2 * mid * Math.sin((i * Math.PI) / 2));
      cells.push(s.cell);
    }
    return { cells, pose: s.pose() };
  }, MID);
  expect(corner.cells[2]).toBe(plan.corner[0]);
  expect(new Set(corner.cells)).toEqual(new Set(plan.corner));
  expect(Math.abs(corner.pose[0])).toBeLessThan(1e-6);
  expect(Math.abs(corner.pose[8] - 1)).toBeLessThan(1e-6);

  expect(await found(page, "sphere-three")).toBe(false);
  for (const key of [plan.corner[1], plan.corner[2], plan.corner[0]]) {
    await page.evaluate((k) => window.__sphere.visit(k), key);
    await waitFrames(page, 3);
  }
  expect(await found(page, "sphere-three")).toBe(true);
});

test("the ramp from under the deck climbs all the way round and comes out on top of it, where the globe is", async ({ page }) => {
  test.setTimeout(120_000);
  await open(page);
  await page.mouse.move(640, 400);
  await walkIn(page);
  const plan = await page.evaluate(() => window.__sphere.plan);
  await page.evaluate(() => window.__sphere.equator(0.12, 0, 0, 0));
  await waitFrames(page, 10);
  expect(await page.evaluate(() => window.__sphere.toward(0.6, 1.6))).toBe(true);
  expect(await page.evaluate(() => window.__sphere.reachable())).toBe(false);
  const start = await page.evaluate(() => window.__lost!.feet());
  expect(start[1]).toBeLessThan(0.2);
  expect(await found(page, "sphere-round")).toBe(false);
  await page.keyboard.down("KeyW");
  await page.waitForFunction(() => window.__lost!.feet()[1] > 2.9 || !window.__sphere.plan.belt.includes(window.__sphere.cell), undefined, { polling: "raf", timeout: 90_000 });
  await page.keyboard.up("KeyW");
  await waitFrames(page, 20);
  const top = await page.evaluate(() => ({ feet: window.__lost!.feet(), cell: window.__sphere.cell }));
  expect(top.feet[1]).toBeGreaterThan(2.9);
  expect(top.cell).toBe(plan.deck);
  expect(await found(page, "sphere-round")).toBe(true);
  expect(await page.evaluate(() => window.__sphere.reachable())).toBe(true);
  await page.mouse.move(641, 400);
  await page.mouse.move(640, 400);
  await inFrames(page, 60, "globe in reach", async () => {
    await page.evaluate((k) => window.__sphere.face(k, 3.2), plan.deck);
    return (await page.getByTestId("interact").getAttribute("data-hover")) === "sphere-world";
  });
  await page.mouse.down();
  await page.mouse.up();
  await expect.poll(() => items(page)).toContain("sphere-world");
});

test("walking back out through the hall puts you back on the lost and found floor", async ({ page }) => {
  await open(page);
  await walkIn(page);
  await page.keyboard.down("KeyW");
  await waitFrames(page, 20);
  await page.keyboard.up("KeyW");
  await page.evaluate(() => window.__lost!.look(1428, 0));
  await page.keyboard.down("KeyW");
  await inFrames(page, 300, "back out", async () => (await lost(page).getAttribute("data-sphere")) === "out");
  await waitFrames(page, 20);
  await page.keyboard.up("KeyW");
  const feet = await page.evaluate(() => window.__lost!.feet());
  expect(feet[2]).toBeLessThan(DOOR.z);
  expect(feet[1]).toBeGreaterThan(-0.2);
});
