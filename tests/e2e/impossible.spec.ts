import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";

type Fold = {
  cell(): string;
  open(angle: number): void;
  origin(): number[];
  stand(x: number, y: number, z: number, cell: string, up?: [number, number, number]): void;
  face(x: number, y: number, z: number): void;
  jugCell(id: string): string | null;
  jugSize(id: string): number | null;
  put(id: string, x: number, y: number, z: number, cell: string, push?: [number, number, number]): void;
  feet(): number[];
  layout(): string;
  up(): number[];
  exit(): number;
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
  await expect(lab(page)).toHaveAttribute("data-frame", /^\d+$/);
  await frames(page, 3);
}

const DOOR = [-3.7, -5.4];

async function faceFold(page: Page, x: number, y: number, z: number) {
  await page.evaluate(([px, py, pz]) => window.__lab.fold.face(px, py, pz), [x, y, z] as const);
}

async function hold(page: Page, key: string, until: () => Promise<boolean>, max: number) {
  await page.keyboard.down(key);
  const start = await frame(page);
  await expect.poll(async () => (await until()) || (await frame(page)) - start > max, { timeout: 60_000 }).toBe(true);
  await page.keyboard.up(key);
}

async function walk(page: Page, until: (route: string) => boolean, max = 400, key = "KeyW") {
  await hold(page, key, async () => until(await data(page, "foldRoute")), max);
  return data(page, "foldRoute");
}

const stand = (page: Page, x: number, y: number, z: number, cell: string, up: [number, number, number] = [0, 1, 0]) =>
  page.evaluate(([px, py, pz, c, u]) => window.__lab.fold.stand(px, py, pz, c, u), [x, y, z, cell, up] as const);
const up = (page: Page) => page.evaluate(() => window.__lab.fold.up());
const feet = (page: Page) => page.evaluate(() => window.__lab.fold.feet());
const count = (route: string, id: string) => route.split(" ").filter((r) => r === id).length;

test("the free standing lab door swings open by hand onto a room that is not behind it", { tag: "@draw" }, async ({ page }) => {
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
  const shut = Number(await data(page, "foldPasses"));
  await page.mouse.down();
  await expect(page.getByTestId("interact")).toHaveAttribute("data-grip", "1");
  for (let y = 410; y <= 720; y += 10) await page.mouse.move(640, y);
  await page.mouse.up();
  await expect.poll(async () => Number(await data(page, "foldDoor"))).toBeGreaterThan(0.4);
  await expect.poll(async () => Number(await data(page, "foldPasses"))).toBeGreaterThan(shut);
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

test("four right turns do not bring you back to the door you came in by", async ({ page }) => {
  test.slow();
  await open(page);
  await stand(page, -3.7, 0, -20.6, "squareA");
  await faceFold(page, -3.7, 1.6, -15);
  expect(await walk(page, (r) => r.endsWith("square:b"))).toMatch(/square:b$/);
  await expect(lab(page)).toHaveAttribute("data-fold-cell", "foyer");
  await stand(page, 3.7, 0, -20.3, "squareA");
  await faceFold(page, -4, 1.6, -20.3);
  await walk(page, (r) => r.endsWith("ring:a"));
  await expect(lab(page)).toHaveAttribute("data-fold-cell", "squareB");
  await stand(page, -3.7, 0, 27.4, "squareB");
  await faceFold(page, -3.7, 1.6, 33);
  const before = await data(page, "foldRoute");
  await hold(page, "KeyW", async () => false, 90);
  expect(await data(page, "foldRoute")).toBe(before);
  await expect(lab(page)).toHaveAttribute("data-fold-cell", "squareB");
  await stand(page, -3.7, 0, 20.6, "squareB");
  await faceFold(page, -3.7, 1.6, 15);
  await walk(page, (r) => r.endsWith("onward:a"));
  await expect(lab(page)).toHaveAttribute("data-fold-cell", "stairs");
});

test("the stairs down never end, unless you go down them backwards", { tag: ["@draw", "@realtime"] }, async ({ page }) => {
  test.slow();
  await open(page);
  await stand(page, -42, 3.6, -7, "stairs");
  await faceFold(page, -42, 0.8, 3);
  const down = await walk(page, (r) => count(r, "loop") >= 2, 900);
  expect(count(down, "loop")).toBeGreaterThanOrEqual(2);
  expect((await feet(page))[1]).toBeGreaterThan(0.4);
  await stand(page, -42, 3.6, -6.4, "stairs");
  await faceFold(page, -42, 5.5, -14);
  const loops = count(await data(page, "foldRoute"), "loop");
  await hold(page, "KeyS", async () => (await feet(page))[2] > 1.6, 900);
  expect(count(await data(page, "foldRoute"), "loop")).toBe(loops);
  const bottom = await feet(page);
  expect(bottom[1]).toBeLessThan(0.1);
  expect(bottom[2]).toBeGreaterThan(1.6);
  await faceFold(page, -42, 1.6, 6);
  await hold(page, "KeyW", async () => (await data(page, "foldCell")) === "overlook", 400);
  await expect(lab(page)).toHaveAttribute("data-fold-cell", "overlook");
});

test("the window shows the room you stand in, and the picture lets you out onto the lab shelf", async ({ page }) => {
  await open(page);
  await stand(page, -40.4, 0, 23.6, "overlook");
  await faceFold(page, -38, 1.8, 22);
  await expect.poll(async () => Number(await data(page, "foldDepth"))).toBeGreaterThanOrEqual(2);
  await stand(page, -44.6, 0, 24.6, "overlook");
  await faceFold(page, -44.6, 1.6, 30);
  await walk(page, (r) => r.endsWith("picture:a"));
  await expect(lab(page)).toHaveAttribute("data-fold-cell", "room");
  await frames(page, 20);
  const eye = (await page.evaluate(() => window.__lab.view().eye)) as number[];
  expect(eye[1]).toBeGreaterThan(3.5);
  expect(eye[0]).toBeLessThan(-5);
  expect(eye[2]).toBeGreaterThan(-4.3);
  await expect(page.getByTestId("lab-place")).toHaveText("Physics lab");
});

test("two jugs open the south door, and the tiny one has to grow through the mouse hole first", async ({ page }) => {
  test.slow();
  await open(page);
  await page.evaluate(() => {
    window.__lab.fold.put("fold-jug-middle", 0.7, 0.3, 4.1, "foyer");
    window.__lab.fold.put("fold-jug-tiny", 3.7, 0.1, 4.1, "foyer");
  });
  await stand(page, 2.2, 0, 1.6, "foyer");
  await faceFold(page, 2.2, 1, 5);
  await expect(lab(page)).toHaveAttribute("data-fold-lit", "1");
  await frames(page, 30);
  expect(Number(await data(page, "foldSlab"))).toBe(0);
  expect(await page.evaluate(() => window.__lab.fold.jugSize("fold-jug-tiny"))).toBeCloseTo(0.25, 3);
  await page.evaluate(() => window.__lab.fold.put("fold-jug-tiny", -15.4, 0.1, 8, "hall", [4, 0, 0]));
  await expect.poll(() => page.evaluate(() => window.__lab.fold.jugCell("fold-jug-tiny"))).toBe("burrow");
  expect(await page.evaluate(() => window.__lab.fold.jugSize("fold-jug-tiny"))).toBeCloseTo(1, 3);
  await page.evaluate(() => window.__lab.fold.put("fold-jug-tiny", 3.7, 0.3, 4.1, "foyer"));
  await expect(lab(page)).toHaveAttribute("data-fold-lit", "2");
  await expect.poll(async () => Number(await data(page, "foldSlab"))).toBeGreaterThan(2.2);
  await walk(page, (r) => r.endsWith("watched:a"));
  await expect(lab(page)).toHaveAttribute("data-fold-cell", "watched");
});

test("the furniture only moves while nobody is looking at it", async ({ page }) => {
  test.slow();
  await open(page);
  await stand(page, 23.2, 0, 30.1, "watched");
  await faceFold(page, 23.2, 1.4, 38);
  await frames(page, 10);
  const watched = await page.evaluate(() => window.__lab.fold.layout());
  await frames(page, 60);
  expect(await page.evaluate(() => window.__lab.fold.layout())).toBe(watched);
  await faceFold(page, 23.2, 1.4, 25);
  await expect.poll(() => page.evaluate(() => window.__lab.fold.layout())).not.toBe(watched);
  await faceFold(page, 23.2, 1.4, 38);
  await frames(page, 10);
  const again = await page.evaluate(() => window.__lab.fold.layout());
  await frames(page, 60);
  expect(await page.evaluate(() => window.__lab.fold.layout())).toBe(again);
});

test("the burrow shrinks you into the hall through a mouse hole, and going back grows you", async ({ page }) => {
  test.slow();
  await open(page);
  await stand(page, -30, 0, -25, "burrow");
  await faceFold(page, -30, 1, -19);
  await walk(page, (r) => r.endsWith("mouse:a"));
  await expect(lab(page)).toHaveAttribute("data-fold-cell", "hall");
  expect(Number(await data(page, "foldSize"))).toBeCloseTo(1.75 * 0.25, 2);
  await faceFold(page, -14, 0.3, 8);
  await walk(page, (r) => r.endsWith("mouse:b"), 900);
  await expect(lab(page)).toHaveAttribute("data-fold-cell", "burrow");
  expect(Number(await data(page, "foldSize"))).toBeCloseTo(1.75, 2);
});

test("the round room wraps forwards, and backing out of it lands in lost and found", async ({ page }) => {
  test.slow();
  await open(page);
  await stand(page, -23, 0, 40, "torus");
  await faceFold(page, -18, 1.6, 40);
  await walk(page, (r) => r.endsWith("wrap-ew:a"));
  await expect(lab(page)).toHaveAttribute("data-fold-cell", "torus");
  await stand(page, -20.6, 0, 40, "torus");
  await faceFold(page, -26, 1.6, 40);
  await page.keyboard.down("KeyS");
  await expect(page).toHaveURL(/\/lost$/, { timeout: 30_000 });
  await page.keyboard.up("KeyS");
  await expect(page.getByTestId("lost")).toBeVisible();
});

test("the round room keeps well under the pass budget looking along its wraps", async ({ page }) => {
  await open(page);
  for (const [x, z, tx, tz] of [
    [-23.8, 40.3, -19, 40],
    [-22.3, 42.2, -21.8, 36],
    [-24.2, 42.4, -19.5, 37.5],
  ]) {
    await stand(page, x, 0, z, "torus");
    await faceFold(page, tx, 1.3, tz);
    await frames(page, 4);
    expect(Number(await data(page, "foldPasses"))).toBeLessThan(18);
  }
});

test("the plum door turns the room on its side, and its stairs climb the wall to a room that is upright", { tag: "@realtime" }, async ({ page }) => {
  test.slow();
  await open(page);
  await stand(page, 3.4, 0, 2.6, "foyer");
  await faceFold(page, 8, 1.6, 2.6);
  await walk(page, (r) => r.endsWith("sideways:a"));
  await expect(lab(page)).toHaveAttribute("data-fold-cell", "sideways");
  await expect.poll(async () => (await up(page))[0]).toBeGreaterThan(0.99);
  await stand(page, -3, -19.25, 1.6, "sideways", [1, 0, 0]);
  await faceFold(page, -1.4, -19.25, 9);
  await walk(page, (r) => r.endsWith("sideways-out:a"), 900);
  await expect(lab(page)).toHaveAttribute("data-fold-cell", "mirrorA");
  await expect.poll(async () => (await up(page))[1]).toBeGreaterThan(0.99);
});

test("the mirror is a room you walk into, and its reflection has a door that leads into the jug", async ({ page }) => {
  test.slow();
  await open(page);
  await stand(page, 39.5, 0, -31.4, "mirrorA");
  await faceFold(page, 44, 1.6, -31.4);
  await walk(page, (r) => r.endsWith("mirror:a"));
  await expect(lab(page)).toHaveAttribute("data-fold-cell", "mirrorB");
  await expect.poll(() => page.evaluate(() => window.__lab.fold.exit())).toBeGreaterThan(2.2);
  await stand(page, -12, 0, -41.6, "mirrorB");
  await faceFold(page, -12, 1.6, -36);
  await page.keyboard.down("KeyW");
  await expect(page).toHaveURL(/\/inside$/, { timeout: 30_000 });
  await page.keyboard.up("KeyW");
  await expect(page.getByTestId("inside")).toHaveAttribute("data-ready", "1");
  await expect.poll(() => page.evaluate(() => (window as unknown as { __inside: { feet(): { grounded: boolean } } }).__inside.feet().grounded), { timeout: 20_000 }).toBe(true);
  await expect(page).toHaveURL(/\/inside$/);
});

test.describe("with only the lab key", () => {
  test.use({ access: "none" });

  test("without the lost key, backing out of the round room puts you back in the foyer", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["lab"] })));
    await open(page);
    await stand(page, -20.6, 0, 40, "torus");
    await faceFold(page, -26, 1.6, 40);
    await walk(page, (r) => r.endsWith("back-out"), 400, "KeyS");
    await expect(lab(page)).toHaveAttribute("data-fold-cell", "foyer");
    await expect(page).toHaveURL(/\/lab$/);
  });

  test("without the inside key, the door in the reflection stays stuck", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["lab"] })));
    await open(page);
    await stand(page, -12, 0, -41.6, "mirrorB");
    await faceFold(page, -12, 1.6, -36);
    await hold(page, "KeyW", async () => false, 120);
    await expect(lab(page)).toHaveAttribute("data-fold-cell", "mirrorB");
    await expect(page).toHaveURL(/\/lab$/);
    expect(await page.evaluate(() => window.__lab.fold.exit())).toBeLessThan(0.1);
  });
});
