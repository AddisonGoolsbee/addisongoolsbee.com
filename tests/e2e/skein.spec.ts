import { test, expect } from "../support/fixtures";
import { openHome } from "../support/site";

interface Tick {
  t: number;
  honks: number;
  seen: boolean;
}

for (const [width, height] of [
  [390, 844],
  [1280, 800],
  [2560, 1080],
]) {
  test(`at ${width} wide four skeins' honks end with the last goose leaving the view`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => {
      let s = 11;
      Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    });
    await openHome(page);
    await page.mouse.click(10, height - 200);
    await page.waitForFunction(() => (window as unknown as { __sfx: { state: () => string | null } }).__sfx.state() === "running");
    const ticks: Tick[] = await page.evaluate(async () => {
      const fired = (window as unknown as { __sfx: { fired: string[] } }).__sfx.fired;
      const honks = () => fired.filter((id) => id === "/sounds/kumquat.mp3").length;
      const out: Tick[] = [];
      const t0 = performance.now();
      const { migrate } = await import("/src/secrets/spots/skein.ts" as string);
      for (let k = 0; k < 4; k++) void migrate();
      await new Promise<void>((done) => {
        let started = false;
        const id = setInterval(() => {
          const all = [...document.querySelectorAll<HTMLCanvasElement>('[data-testid="skein"]')];
          if (all.length) started = true;
          if (started && !all.length) {
            clearInterval(id);
            done();
          }
          const seen = all.some((c) => {
            const px = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
            for (let i = 3; i < px.length; i += 16) if (px[i]) return true;
            return false;
          });
          out.push({ t: (performance.now() - t0) / 1000, honks: honks(), seen });
        }, 50);
      });
      return out;
    });
    const lastSeen = ticks.filter((k) => k.seen).at(-1)!.t;
    const honked = ticks.filter((k, i) => i > 0 && k.honks > ticks[i - 1].honks).map((k) => k.t);
    expect(honked.length).toBeGreaterThan(1);
    expect(honked.filter((t) => t > lastSeen + 0.1), `honks after the last goose left at ${lastSeen.toFixed(2)} s`).toEqual([]);
    expect(ticks.at(-1)!.t - lastSeen).toBeLessThan(1);
  });
}
