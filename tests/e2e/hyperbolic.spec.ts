import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";

type Hyper = {
  root: string;
  inside: boolean;
  cell: string;
  seen: number;
  instances: number;
  plan: { pentagon: string[]; behind: string; plinth: string; gallery: string[]; hall: string[]; ring: string[]; pickups: string[] };
  pose(): { dx: number; dy: number; angle: number };
  travel(a: number, b: number): void;
  center(): void;
  visit(key: string): boolean;
  approach(id: string, back?: number): void;
  face(key: string, y?: number, toward?: string): boolean;
  edges(key: string): string[] | null;
  jug(): { position: [number, number, number]; visible: boolean; fill: number; held: boolean };
  cost(): number;
  intrusions(): string[];
};

declare global {
  interface Window {
    __hyper: Hyper;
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

test("a door standing alone at the edge of the lost and found opens onto curved space", { tag: "@draw" }, async ({ page }) => {
  await open(page);
  await page.evaluate((d) => {
    window.__lost.stand(d.x, d.z - 3);
    window.__lost.facePoint(d.x, 1.2, d.z + 4);
  }, DOOR);
  await waitFrames(page, 6);
  expect(await page.evaluate(() => window.__lost.colors())).toBeGreaterThan(12);
  expect(await page.evaluate(() => window.__hyper.instances)).toBeGreaterThan(100);
  expect(await page.evaluate(() => window.__hyper.intrusions()), "nothing in the lost and found reaches past the door into the rooms behind it").toEqual([]);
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

test("however far you walk, the rooms in view and the frame cost stay bounded", { tag: "@realtime" }, async ({ page }) => {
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
  await waitFrames(page, 20);
  expect(await page.evaluate(() => window.__hyper.cost())).toBeLessThan(25);
});

test("walking back out through the door puts you back on the lost and found floor", async ({ page }) => {
  await open(page);
  await walkIn(page);
  await page.keyboard.down("KeyW");
  await waitFrames(page, 30);
  await page.keyboard.up("KeyW");
  await page.evaluate(() => window.__lost.look(1428, 0));
  await page.keyboard.down("KeyW");
  await inFrames(page, 300, "back out", async () => (await lost(page).getAttribute("data-hyper")) === "out");
  await waitFrames(page, 20);
  await page.keyboard.up("KeyW");
  const feet = await page.evaluate(() => window.__lost.feet());
  expect(feet[2]).toBeLessThan(DOOR.z);
  expect(feet[1]).toBeGreaterThan(-0.2);
});

const found = (page: Page, id: string) => page.evaluate((x) => window.__pocket.found(x), id);
const items = async (page: Page) => ((await page.getByTestId("pocket").getAttribute("data-items")) ?? "").split(" ");

async function aroundFrom(page: Page, first: number, rooms: number) {
  await page.evaluate(() => window.__hyper.center());
  for (let i = 0; i < rooms; i++) {
    await page.evaluate(
      ([mid, a]) => window.__hyper.travel(2 * mid * Math.cos(a), 2 * mid * Math.sin(a)),
      [MID, ((first + i) * Math.PI) / 2],
    );
    await waitFrames(page, 3);
  }
}

test("once round the lantern is five rooms and five right angles, and four rooms round the post by the door come out behind it", async ({ page }) => {
  await open(page);
  await walkIn(page);
  const plan = await page.evaluate(() => window.__hyper.plan);
  await aroundFrom(page, 0, 4);
  expect(await found(page, "hyper-five")).toBe(false);
  await page.evaluate(([mid, a]) => window.__hyper.travel(2 * mid * Math.cos(a), 2 * mid * Math.sin(a)), [MID, 2 * Math.PI]);
  await waitFrames(page, 3);
  expect(await page.evaluate(() => window.__hyper.cell === window.__hyper.root)).toBe(true);
  expect(await found(page, "hyper-five")).toBe(true);

  const behind = await page.evaluate((k) => window.__hyper.edges(k), plan.behind);
  expect(behind!.filter((e) => e === "door")).toHaveLength(1);
  expect(behind!.filter((e) => e === "portal")).toHaveLength(1);
  expect(behind!.filter((e) => e === "solid")).toHaveLength(2);
  expect(await found(page, "hyper-behind")).toBe(false);
  await aroundFrom(page, 1, 4);
  expect(await page.evaluate(() => window.__hyper.cell)).toBe(plan.behind);
  expect(await found(page, "hyper-behind")).toBe(true);
});

test("the sock on the plinth, the end of the row that drifts away and the top of the spire each give up something", async ({ page }) => {
  await open(page);
  await page.mouse.move(640, 400);
  await walkIn(page);
  const plan = await page.evaluate(() => window.__hyper.plan);
  for (const id of ["hyper-sock", "hyper-parallels", "hyper-point"]) {
    await page.evaluate((x) => window.__hyper.approach(x, x === "hyper-point" ? 0.06 : 0.24), id);
    await waitFrames(page, 4);
    await page.mouse.move(641, 400);
    await page.mouse.move(640, 400);
    await inFrames(page, 60, `${id} in reach`, async () => {
      await page.evaluate((x) => window.__hyper.face("", 0, x), id);
      return (await page.getByTestId("interact").getAttribute("data-hover")) === id;
    });
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(() => items(page)).toContain(id);
  }
  expect(plan.pickups).toHaveLength(3);
  await page.evaluate(() => window.__pocket.hold("hyper-parallels"));
  await expect.poll(() => page.evaluate(() => (window as unknown as { __pocket: { use(): boolean } }).__pocket.use()), { timeout: 10_000 }).toBe(true);
  await expect.poll(() => items(page)).toContain("hyper-saddle");
});

test("a capped jug in the room of five corners can be picked up and carried, and a lost umbrella can be carried in through the door", async ({ page }) => {
  await open(page);
  await page.mouse.move(640, 400);
  await page.evaluate((d) => {
    window.__lost.move("umbrella", d.x, 0.3, d.z - 1.1);
    window.__lost.stand(d.x, d.z - 2.6);
  }, DOOR);
  await waitFrames(page, 30);
  await page.mouse.move(641, 400);
  await page.mouse.move(640, 400);
  await inFrames(page, 60, "umbrella in reach", async () => {
    await page.evaluate(() => window.__lost.face("umbrella"));
    return (await page.getByTestId("interact").getAttribute("data-hover")) === "umbrella";
  });
  await page.mouse.down();
  await page.mouse.up();
  await expect(lost(page)).toHaveAttribute("data-held", "umbrella");
  await page.evaluate((d) => window.__lost.facePoint(d.x, 1.4, d.z + 6), DOOR);
  await page.keyboard.down("KeyW");
  await inFrames(page, 300, "through the door", async () => (await lost(page).getAttribute("data-hyper")) === "in");
  await page.keyboard.up("KeyW");
  await page.evaluate(() => window.__hyper.travel(2.6, 0));
  await waitFrames(page, 20);
  const carried = await page.evaluate(() => ({ u: window.__lost.position("umbrella")!, f: window.__lost.feet() }));
  expect(Math.hypot(carried.u[0] - carried.f[0], carried.u[2] - carried.f[2])).toBeLessThan(2.5);
  await expect(lost(page)).toHaveAttribute("data-held", "umbrella");

  await page.keyboard.press("KeyE");
  await expect(lost(page)).toHaveAttribute("data-held", "");
  const plan = await page.evaluate(() => window.__hyper.plan);
  await page.evaluate((k) => window.__hyper.visit(k), plan.pentagon[2]);
  await waitFrames(page, 20);
  const before = await page.evaluate(() => window.__hyper.jug());
  expect(before.visible).toBe(true);
  expect(before.position[1]).toBeGreaterThan(-0.1);
  expect(before.position[1]).toBeLessThan(0.6);
  await inFrames(page, 60, "jug in reach", async () => {
    await page.evaluate(() => {
      const p = window.__hyper.jug().position;
      window.__lost.facePoint(p[0], p[1], p[2]);
    });
    return (await page.getByTestId("interact").getAttribute("data-hover")) === "hyper-jug";
  });
  await page.mouse.down();
  await page.mouse.up();
  await expect.poll(async () => (await page.evaluate(() => window.__hyper.jug())).held).toBe(true);
  await page.evaluate(() => window.__hyper.travel(0.5, 0.2));
  await waitFrames(page, 30);
  const held = await page.evaluate(() => ({ j: window.__hyper.jug(), f: window.__lost.feet() }));
  expect(Math.hypot(held.j.position[0] - held.f[0], held.j.position[2] - held.f[2])).toBeLessThan(2.5);
  await page.keyboard.press("KeyE");
  await inFrames(page, 120, "the jug lands", async () => {
    const j = await page.evaluate(() => window.__hyper.jug());
    return !j.held && j.position[1] < 0.6 && j.position[1] > -0.1;
  });
  expect((await page.evaluate(() => window.__hyper.jug())).fill).toBeCloseTo(0.7, 2);
});

test("going all the way round the outside of the hall takes forty-eight rooms, and only a full lap counts", async ({ page }) => {
  test.setTimeout(120_000);
  await open(page);
  await walkIn(page);
  const ring = await page.evaluate(() => window.__hyper.plan.ring);
  expect(ring).toHaveLength(48);
  for (let i = 0; i < ring.length; i++) {
    expect(await page.evaluate((k) => window.__hyper.visit(k), ring[i])).toBe(true);
    await waitFrames(page, 2);
  }
  expect(await found(page, "hyper-long")).toBe(false);
  await page.evaluate((k) => window.__hyper.visit(k), ring[0]);
  await waitFrames(page, 2);
  expect(await found(page, "hyper-long")).toBe(true);
});
