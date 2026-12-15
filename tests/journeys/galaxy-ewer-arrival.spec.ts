import type { Page } from "@playwright/test";
import { test, expect } from "./play";
import { galaxy, type V } from "./galaxy-b";

const hook = <T,>(page: Page, fn: string, ...args: unknown[]) => page.evaluate(([f, a]) => ((window as unknown as { __galaxy: Record<string, (...x: unknown[]) => unknown> }).__galaxy[f as string] as (...x: unknown[]) => unknown)(...(a as unknown[])), [fn, args] as const) as Promise<T>;
const dist = (a: number[], b: number[]) => Math.hypot(...a.map((c, i) => c - b[i]));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon", "galaxy"] })));
});

test("ewer: a jug's seafoam ring column is in view from the arrival on the lid, at once or after one quarter turn", async ({ page, play }) => {
  test.setTimeout(120_000);
  const g = galaxy(page, play);
  await g.open("ewer");
  const C = await g.points<V>("/src/worlds/galaxy/layout.ts", "mod.EWER.center");
  const rise = await g.points<number>("/src/worlds/galaxy/planets/ewer.ts", "mod.RISE");
  const jugs = (await hook<V[]>(page, "bodies", "jug")).filter((j) => dist(j, C) < 12);
  expect(jugs.length).toBe(2);
  const columns = jugs.map((j) => {
    const n = dist(j, C);
    return Array.from({ length: 12 }, (_, k) => j.map((c, i) => c + ((c - C[i]) / n) * rise * ((k + 1) / 12)) as V);
  });
  const seen = async (label: string) => {
    const counts: number[] = [];
    for (const col of columns) {
      let n = 0;
      for (const p of col) {
        const v = await hook<{ frame: boolean; clear: boolean }>(page, "inView", p);
        if (v.frame && v.clear) n++;
      }
      counts.push(n);
    }
    console.log(`ewer arrival ${label}: ring column samples in view and clear of the jug ${counts.join(", ")} of 12`);
    await g.shot(test.info().outputPath(`ewer-arrival-${label}.png`));
    return Math.max(...counts);
  };
  const views = [await seen("default")];
  await play.look(90, 0, 300);
  await play.sleep(400);
  views.push(await seen("turn-a"));
  await play.look(-180, 0, 500);
  await play.sleep(400);
  views.push(await seen("turn-b"));
  expect(views[0] >= 3 || views[1] >= 3 || views[2] >= 3, "a ring column shows at least a quarter of its height").toBe(true);
});
