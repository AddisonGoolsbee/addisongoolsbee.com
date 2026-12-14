import { expect, test } from "@playwright/test";

test("a voice starting mid render quantum plays its own pitch from its first sample, not 440 Hz", async ({ page }) => {
  await page.goto("/");
  const hz = await page.evaluate(async () => {
    const { voices } = (await import("/src/engine/sound/voices.ts" as string)) as typeof import("../../src/engine/sound/voices");
    const sr = 48000;
    const at = 38 * 128 + 64;
    const first = async (build: (v: ReturnType<typeof voices>, t: number) => void) => {
      const ctx = new OfflineAudioContext(1, sr / 4, sr);
      build(voices(ctx, ctx.destination), at / sr);
      return (await ctx.startRendering()).getChannelData(0).slice(at, at + 64);
    };
    const fit = (x: Float32Array) => {
      let best = { hz: 0, res: Infinity };
      for (let hz = 40; hz <= 1200; hz += 5) {
        const w = (2 * Math.PI * hz) / sr;
        const B = Array.from(x, (_, i) => [Math.sin(w * i), Math.cos(w * i), i * Math.sin(w * i), i * Math.cos(w * i)]);
        const M = [0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => B.reduce((s, v) => s + v[r] * v[c], 0)));
        const y = [0, 1, 2, 3].map((r) => B.reduce((s, v, i) => s + v[r] * x[i], 0));
        for (let k = 0; k < 4; k++)
          for (let r = k + 1; r < 4; r++) {
            const m = M[r][k] / M[k][k];
            for (let c = k; c < 4; c++) M[r][c] -= m * M[k][c];
            y[r] -= m * y[k];
          }
        const z = [0, 0, 0, 0];
        for (let k = 3; k >= 0; k--) z[k] = (y[k] - [1, 2, 3].filter((c) => c > k).reduce((s, c) => s + M[k][c] * z[c], 0)) / M[k][k];
        const res = B.reduce((s, v, i) => s + (x[i] - v.reduce((a, b, j) => a + b * z[j], 0)) ** 2, 0);
        if (res < best.res) best = { hz, res };
      }
      return best.hz;
    };
    return {
      pluck: fit(await first((v, t) => v.pluck(t, 110, 0.3, 0.16, 0))),
      glide: fit(await first((v, t) => v.glide(t, 150, 300, 0.3, 0.3))),
    };
  });
  expect(Math.abs(hz.pluck - 110)).toBeLessThanOrEqual(10);
  expect(Math.abs(hz.glide - 150)).toBeLessThanOrEqual(10);
});
