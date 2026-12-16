import { test, expect } from "./play";
import { galaxy } from "./galaxy-b";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("keys", JSON.stringify({ v: 1, keys: ["moon", "galaxy"] })));
});

for (let n = 1; n <= 3; n++)
  test(`Divot home bloom flight ${n}: longest frame gap from the jump to landing on Wick`, async ({ page, play }) => {
    test.setTimeout(300_000);
    const g = galaxy(page, play);
    await g.open("divot:tee");
    await page.evaluate(() => (window as unknown as { __galaxy: { pad(id: string): boolean } }).__galaxy.pad("divot-home"));
    await g.until((s) => s.grounded, 5000);
    await play.sleep(10_000);
    await page.evaluate(() => {
      const w = window as unknown as { __gaps: number[]; __gapsOn: boolean };
      w.__gaps = [];
      w.__gapsOn = true;
      let last = performance.now();
      const tick = (now: number) => {
        w.__gaps.push(now - last);
        last = now;
        if (w.__gapsOn) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await play.hold("Space", 120);
    await expect.poll(async () => (await g.seen()).planet, { timeout: 20_000 }).toBe("wick");
    await g.until((s) => s.grounded, 10_000);
    await play.sleep(500);
    const r = await page.evaluate(() => {
      const w = window as unknown as { __gaps: number[]; __gapsOn: boolean };
      w.__gapsOn = false;
      return { gaps: w.__gaps };
    });
    const sorted = [...r.gaps].sort((a, b) => b - a);
    console.log(`flight ${n}: ${r.gaps.length} frames, longest ${sorted.slice(0, 5).map((x) => x.toFixed(0)).join(", ")} ms, over 100 ms: ${r.gaps.filter((x) => x > 100).length}, median ${sorted[Math.floor(sorted.length / 2)].toFixed(1)} ms`);
  });
