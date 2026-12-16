import { test, expect } from "../support/fixtures";
import { RECORDINGS } from "../../src/engine/sound/recordings";
import { LOOKS } from "../../src/features/clapskins/skins";
import { openHome } from "../support/site";

test("every sound effect recording decodes mono, short, and starts within 3 ms", async ({ page }) => {
  await openHome(page);
  const all = [...Object.values(RECORDINGS).map((r) => r.url), ...Object.values(LOOKS).flatMap((l) => l.voice.recording ?? [])];
  const urls = [...new Set(all)].filter((u) => u.startsWith("/sounds/sfx/"));
  expect(urls.length).toBeGreaterThan(4);
  const decoded = await page.evaluate(async (list) => {
    const ctx = new OfflineAudioContext(1, 1, 44100);
    return Promise.all(
      list.map(async (url) => {
        const b = await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
        const d = b.getChannelData(0);
        let peak = 0;
        for (const x of d) peak = Math.max(peak, Math.abs(x));
        const onset = d.findIndex((x) => Math.abs(x) > peak * 0.05);
        return { url, channels: b.numberOfChannels, seconds: b.duration, onsetMs: (onset / b.sampleRate) * 1000 };
      }),
    );
  }, urls);
  for (const d of decoded) {
    expect(d.channels, d.url).toBe(1);
    expect(d.seconds, d.url).toBeLessThan(3);
    expect(d.onsetMs, d.url).toBeLessThan(3);
  }
});
