import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";

type Fold = {
  cell(): string;
  open(angle: number): void;
  origin(): number[];
  stand(x: number, y: number, z: number, cell: string): void;
  face(x: number, y: number, z: number): void;
  jugCell(id: string): string | null;
};

type Probe = {
  fold: Fold;
  stand(x: number, z: number): void;
  facePoint(x: number, y: number, z: number): void;
  colors(): number;
  view(): { eye: number[]; dir: number[] };
};

declare global {
  interface Window {
    __lab: Probe;
  }
}

const lab = (page: Page) => page.getByTestId("lab");
const frame = (page: Page) => page.evaluate(() => Number(document.querySelector<HTMLElement>("[data-testid=lab]")!.dataset.frame));
const data = (page: Page, key: string) => page.evaluate((k) => document.querySelector<HTMLElement>("[data-testid=lab]")!.dataset[k] ?? "", key);

async function frames(page: Page, n: number) {
  const from = await frame(page);
  await expect.poll(() => frame(page)).toBeGreaterThanOrEqual(from + n);
}

async function open(page: Page) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.mouse.move(640, 400);
  await page.goto("/lab");
  await expect(lab(page)).toHaveAttribute("data-ready", "1");
  await frames(page, 3);
}

const DOOR = [-3.7, -5.4];

async function faceFold(page: Page, x: number, y: number, z: number) {
  await page.evaluate(([px, py, pz]) => window.__lab.fold.face(px, py, pz), [x, y, z] as const);
}

async function walk(page: Page, until: (route: string) => boolean, max = 400) {
  await page.keyboard.down("KeyW");
  const start = await frame(page);
  await expect.poll(async () => until(await data(page, "foldRoute")) || (await frame(page)) - start > max, { timeout: 60_000 }).toBe(true);
  await page.keyboard.up("KeyW");
  return data(page, "foldRoute");
}

test("the free standing lab door swings open by hand onto a room that is not behind it", async ({ page }) => {
  await page.addInitScript(() => {
    Element.prototype.requestPointerLock = () => Promise.reject(new Error("the mouse stays free in this test"));
  });
  await open(page);
  await page.evaluate(([x, z]) => {
    window.__lab.stand(x + 1.9, z - 0.15);
    window.__lab.facePoint(x + 0.05, 1.2, z + 0.25);
  }, DOOR);
  await page.mouse.move(641, 400);
  await page.mouse.move(640, 400);
  await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "fold-door");
  await expect(page.getByTestId("interact-label")).toHaveText("Door");
  expect(await data(page, "foldPasses")).toBe("1");
  await page.mouse.down();
  await expect(page.getByTestId("interact")).toHaveAttribute("data-grip", "1");
  for (let y = 410; y <= 720; y += 10) await page.mouse.move(640, y);
  await page.mouse.up();
  await expect.poll(async () => Number(await data(page, "foldDoor"))).toBeGreaterThan(0.4);
  await expect.poll(async () => Number(await data(page, "foldPasses"))).toBeGreaterThan(1);
  await expect.poll(async () => Number(await data(page, "foldDepth"))).toBeGreaterThan(1);
  expect(await page.evaluate(() => window.__lab.colors())).toBeGreaterThan(12);
});

test("walking through the door lands in the Fold facing on, and back out into the lab", async ({ page }) => {
  await open(page);
  await page.evaluate(([x, z]) => {
    window.__lab.fold.open(1.4);
    window.__lab.stand(x + 2, z);
    window.__lab.facePoint(x, 1.6, z);
  }, DOOR);
  await frames(page, 2);
  expect((await page.evaluate(() => window.__lab.view().dir))[0]).toBeLessThan(-0.99);
  expect(await walk(page, (r) => r.includes("lab-door:a"))).toContain("lab-door:a");
  await expect(lab(page)).toHaveAttribute("data-fold-cell", "foyer");
  await expect(page.getByTestId("lab-place")).toHaveText("The Fold");
  expect((await page.evaluate(() => window.__lab.view().dir))[0]).toBeGreaterThan(0.99);
  await page.evaluate(() => {
    window.__lab.fold.stand(-3.2, 0, 0, "foyer");
  });
  await faceFold(page, -6, 1.6, 0);
  expect(await walk(page, (r) => r.endsWith("lab-door:b"))).toMatch(/lab-door:b$/);
  await expect(lab(page)).toHaveAttribute("data-fold-cell", "room");
  await expect(page.getByTestId("lab-place")).toHaveText("Physics lab");
});

test("the corridor is short going in and long coming back, and only the long way passes the jug", async ({ page }) => {
  test.slow();
  await open(page);
  await page.evaluate(() => window.__lab.fold.stand(3.4, 0, -2.6, "foyer"));
  await faceFold(page, 8, 1.6, -2.6);
  const there = await walk(page, (r) => r.includes("corridor-end:a"));
  expect(there.split(" ").slice(-3)).toEqual(["corridor:a", "skip", "corridor-end:a"]);
  await expect(lab(page)).toHaveAttribute("data-fold-cell", "hall");
  await page.evaluate(() => window.__lab.fold.stand(-25.5, 0, -5.4, "hall"));
  await faceFold(page, -30, 1.6, -5);
  await walk(page, (r) => r.endsWith("corridor-end:b"));
  await faceFold(page, 21, 1.6, -40);
  const back = await walk(page, (r) => r.endsWith("corridor:b"), 900);
  expect(back.split(" ").slice(-2)).toEqual(["corridor-end:b", "corridor:b"]);
  await expect(lab(page)).toHaveAttribute("data-fold-cell", "foyer");
  expect(await page.evaluate(() => window.__lab.fold.jugCell("fold-jug-middle"))).toBe("corridor");
});

test("leaving from inside the Fold stops everything", async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.__lab.fold.stand(-2, 0, 1, "foyer"));
  await frames(page, 3);
  await page.getByTestId("lab-home").click();
  await expect(page).toHaveURL(/\/$/);
  expect(await page.evaluate(() => "__lab" in window)).toBe(false);
});
