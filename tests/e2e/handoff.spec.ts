import { expect, test } from "../support/fixtures";

type Harness = typeof import("../support/handoffHarness");
declare global {
  interface Window {
    __harness: Harness;
  }
}

test.beforeEach(async ({ page }) => {
  await page.goto("/handoff-harness");
  await page.evaluate(async () => {
    window.__harness = (await import("/tests/support/handoffHarness.tsx" as string)) as Harness;
  });
});

test("leave freezes the last rendered frame over the canvas without taking input, and dissolve fades it", { tag: "@draw" }, async ({ page }) => {
  const shot = await page.evaluate(() => {
    const h = window.__harness;
    const canvas = document.body.appendChild(document.createElement("canvas"));
    Object.assign(canvas.style, { position: "fixed", left: "10px", top: "20px", width: "200px", height: "100px" });
    canvas.width = 200;
    canvas.height = 100;
    h.paint(canvas, "#ff0000");
    const routes: unknown[] = [];
    h.leave(((route: string, o: unknown) => routes.push(route, o)) as never, "/vault", { edge: "shaft", offset: [0, -3, 0], yaw: 0, pitch: 0, velocity: [0, -5, 0], phase: "fall" }, canvas);
    canvas.remove();
    const el = document.querySelector<HTMLCanvasElement>("[data-testid=handoff-overlay]")!;
    const box = el.getBoundingClientRect();
    return {
      routes,
      box: [box.left, box.top, box.width, box.height],
      pixel: Array.from(el.getContext("2d")!.getImageData(100, 50, 1, 1).data),
      under: document.elementFromPoint(110, 70) === el,
    };
  });
  expect(shot.routes).toEqual(["/vault", { state: { handoff: { edge: "shaft", offset: [0, -3, 0], yaw: 0, pitch: 0, velocity: [0, -5, 0], phase: "fall" } } }]);
  expect(shot.box).toEqual([10, 20, 200, 100]);
  expect(shot.pixel).toEqual([255, 0, 0, 255]);
  expect(shot.under).toBe(false);
  const overlay = page.getByTestId("handoff-overlay");
  await expect(overlay).toHaveCount(1);
  await page.evaluate(() => window.__harness.dissolve());
  await expect(overlay).toHaveCount(0);
});

for (const reduced of [false, true]) {
  test(`HomePill zooms the world out into the home body, then goes home${reduced ? " (reduced motion)" : ""}`, async ({ page }) => {
    if (reduced) await page.emulateMedia({ reducedMotion: "reduce" });
    await page.evaluate(() => window.__harness.mountPill());
    const pill = page.getByTestId("pill");
    await expect(pill).toHaveAttribute("href", "/");
    await pill.click();
    await expect(pill).toHaveAttribute("data-leaving", "true");
    await expect(page.getByTestId("home-zoom")).toHaveCount(1);
    if (!reduced) {
      await page.waitForTimeout(500);
      const scale = await page.getByTestId("pill-scene").evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
      expect(scale).toBeLessThan(0.9);
    }
    await expect.poll(() => page.evaluate(() => location.pathname)).toBe("/");
  });
}
