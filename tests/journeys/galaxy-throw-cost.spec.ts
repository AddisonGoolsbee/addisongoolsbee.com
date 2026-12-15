import { expect, test } from "@playwright/test";

for (const rate of [1, 4])
  test(`throw lock cost walking toward and away from Tick's cup in the browser at ${rate}x CPU throttle`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.goto("/");
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate });
    const { lines, worst } = await page.evaluate(async (paths) => {
      const [kit, c] = await Promise.all(paths.map((m) => import(/* @vite-ignore */ m)));
      return kit.walkCost(c.setup()) as { lines: string[]; worst: number };
    }, ["/tests/unit/galaxy-throw-kit.ts", "/tests/unit/galaxy-c-kit.ts"]);
    console.log(`${rate}x throttle: ${lines.join("; ")}`);
    expect(worst).toBeLessThan(rate);
  });
