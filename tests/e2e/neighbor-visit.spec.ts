import { expect, test } from "../support/fixtures";
import type { Page } from "@playwright/test";
import { moveMouse, pageTime } from "../support/site";

type Point = [number, number, number];
interface Door {
  door: Point;
  front: Point;
  yard: Point;
  talk: string | null;
}

const MITTENS = "quiet-power-mittens";
const world = (page: Page) => page.getByTestId("moon-world");
const moon = <T,>(page: Page, fn: string, ...args: unknown[]) => page.evaluate(([fn, args]) => (window as unknown as { __moon: Record<string, (...a: unknown[]) => unknown> }).__moon[fn as string](...(args as unknown[])), [fn, args] as const) as Promise<T>;
const door = (page: Page) => moon<Door>(page, "neighbor");
const house = <T,>(page: Page, fn: string, ...args: unknown[]) => page.evaluate(([fn, args]) => window.__house![fn as string](...(args as unknown[])), [fn, args] as const) as Promise<T>;
const visit = async (page: Page) => (await house<{ visit: string; line: number }>(page, "state")).visit;
const mittens = (page: Page) => page.evaluate((id) => window.__pocket!.found(id), MITTENS);
const centre = (page: Page) => [page.viewportSize()!.width / 2, page.viewportSize()!.height / 2] as const;

test.use({ viewport: { width: 1440, height: 900 } });

test("the door holds you until it slides open, then the mittens wait for his whole welcome", { tag: "@realtime" }, async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("pocket") !== null) return;
    const ids = ["neighbor-noise-complaint", "neighbor-cease-and-desist"];
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ids, found: ids, held: null }));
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
  await moon(page, "stand", d.yard, d.door);
  await page.waitForFunction(() => window.__realm!.stats().ready.includes("neighbor"), null, { timeout: 40_000 });
  await moon(page, "stand", d.front, d.door);
  await page.mouse.click(...centre(page));

  await page.keyboard.down("KeyW");
  await pageTime(page, 1_500);
  await page.keyboard.up("KeyW");
  await expect(page).toHaveURL(/\/moon$/);
  await expect(world(page)).toHaveAttribute("data-neighbor-door", "shut");

  await page.evaluate((id) => window.__pocket!.hold(id), "neighbor-cease-and-desist");
  await page.getByTestId("neighbor-letter-close").click();
  await expect(page.getByTestId("neighbor-letter")).toHaveCount(0, { timeout: 3_000 });
  await moon(page, "stand", d.front, d.door);
  await moveMouse(page, ...centre(page));
  await moon(page, "face", d.door);
  await expect(world(page)).toHaveAttribute("data-hover", "neighbor-door");
  await page.mouse.click(...centre(page));
  await expect(world(page)).toHaveAttribute("data-neighbor-talk", "cease", { timeout: 5_000 });
  await expect
    .poll(async () => {
      await page.evaluate(() => (window as unknown as { __moon: { neighbor(): { skip(): void } } }).__moon.neighbor().skip());
      return (await door(page)).talk;
    }, { intervals: [40], timeout: 10_000 })
    .toBeFalsy();
  await expect(world(page)).toHaveAttribute("data-neighbor-door", "open", { timeout: 3_000 });
  expect(await mittens(page)).toBe(false);

  const opened = Date.now();
  await moon(page, "face", d.door);
  await page.keyboard.down("KeyW");
  await expect(page).toHaveURL(/\/neighbor$/, { timeout: 5_000 });
  await page.keyboard.up("KeyW");
  expect(Date.now() - opened).toBeLessThan(5_000);

  await page.waitForFunction(() => !!window.__house, null, { timeout: 10_000 });
  await expect.poll(() => visit(page), { timeout: 5_000 }).toBe("talking");
  await house(page, "skip");
  await house(page, "skip");
  const line = (await house<{ line: number }>(page, "state")).line;
  await house(page, "stand", -4, 0, -3.5);
  await expect.poll(() => visit(page), { timeout: 3_000 }).toBe("away");
  await pageTime(page, 2_000);
  expect((await house<{ line: number }>(page, "state")).line).toBe(line);
  expect(await mittens(page)).toBe(false);

  await house(page, "stand", 0, 0, 4.4);
  await expect.poll(() => visit(page), { timeout: 3_000 }).toBe("talking");
  await expect
    .poll(async () => {
      await house(page, "skip");
      return visit(page);
    }, { intervals: [40], timeout: 10_000 })
    .toBe("after");
  await expect.poll(() => mittens(page), { timeout: 3_000 }).toBe(true);
});
