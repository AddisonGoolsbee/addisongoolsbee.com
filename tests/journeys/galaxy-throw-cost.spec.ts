import { expect, test } from "@playwright/test";

test("throw lock arc steps walking toward and away from Tick's cup in the browser stay under the unit budget", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/");
  const { lines, mean, peak, budget } = await page.evaluate(async (paths) => {
    const [kit, c] = await Promise.all(paths.map((m) => import(/* @vite-ignore */ m)));
    return { ...(kit.walkCost(c.setup()) as { lines: string[]; mean: number; peak: number }), budget: kit.STEPS as { mean: number; peak: number } };
  }, ["/tests/unit/galaxy-throw-kit.ts", "/tests/unit/galaxy-c-kit.ts"]);
  console.log(`browser: ${lines.join("; ")}`);
  expect(mean).toBeLessThan(budget.mean);
  expect(peak).toBeLessThan(budget.peak);
});
