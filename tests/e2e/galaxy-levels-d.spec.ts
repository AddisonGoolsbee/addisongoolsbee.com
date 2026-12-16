import { test, expect } from "../support/fixtures";
import type { Page } from "@playwright/test";

const world = (page: Page) => page.getByTestId("galaxy-world");

function distinctColors(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) =>
        requestAnimationFrame(() => {
          const source = document.querySelector<HTMLCanvasElement>("[data-testid=galaxy-canvas]")!;
          const sample = document.createElement("canvas");
          sample.width = 64;
          sample.height = 40;
          const ctx = sample.getContext("2d")!;
          ctx.drawImage(source, 0, 0, 64, 40);
          const data = ctx.getImageData(0, 0, 64, 40).data;
          const seen = new Set<number>();
          for (let i = 0; i < data.length; i += 4) seen.add(((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4));
          resolve(seen.size);
        }),
      ),
  );
}

test.describe("the group d planets", () => {
  test.slow();

  test("stands you on Hush, Mote, Lull, Divot and Yonder, each drawn and live", { tag: "@draw" }, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto("/");
    await page.evaluate(() => {
      localStorage.removeItem("galaxy:v1");
      sessionStorage.removeItem("galaxy:here");
    });
    await page.goto("/galaxy");
    await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
    await page.waitForFunction(() => !!(window as unknown as { __galaxy?: unknown }).__galaxy);
    for (const [planet, key] of [
      ["hush", "hush-state"],
      ["mote", "mote-burr"],
      ["lull", "planet"],
      ["divot", "divot-gate"],
      ["yonder", "yonder-pier"],
    ]) {
      await page.evaluate((p) => (window as unknown as { __galaxy: { stand(s: string): void } }).__galaxy.stand(p), planet);
      await expect(world(page)).toHaveAttribute("data-planet", planet, { timeout: 5_000 });
      await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 5_000 });
      await expect(world(page)).toHaveAttribute(`data-${key}`, /.+/);
      await expect.poll(() => distinctColors(page), { timeout: 10_000 }).toBeGreaterThan(10);
    }
    await expect(world(page)).toHaveAttribute("data-deaths", "0");
    expect(errors).toEqual([]);
  });
});
