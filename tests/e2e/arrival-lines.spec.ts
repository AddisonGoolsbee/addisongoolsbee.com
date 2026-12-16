import { mkdirSync, writeFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { LIGHTHOUSE, type Rect, type Sample, clearSamples, gap, overlaps, watchPlacement } from "../support/lines";
import { STREAM_FRAMES, until } from "../support/realm";

const SIZES = [
  { width: 1920, height: 1080, touch: false },
  { width: 1680, height: 1050, touch: false },
  { width: 1440, height: 900, touch: false },
  { width: 1366, height: 768, touch: false },
  { width: 1280, height: 800, touch: false },
  { width: 1024, height: 768, touch: false },
  { width: 1024, height: 1366, touch: true },
  { width: 820, height: 1180, touch: true },
  { width: 768, height: 1024, touch: true },
  { width: 600, height: 960, touch: true },
  { width: 430, height: 932, touch: true },
  { width: 414, height: 896, touch: true },
  { width: 393, height: 852, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 375, height: 667, touch: true },
  { width: 360, height: 800, touch: true },
  { width: 320, height: 568, touch: true },
];

const out = process.env.ARRIVAL_SWEEP ?? "test-results/arrival-sweep";

const PLACES = {
  galaxy: { line: "every lamp went out", path: "/galaxy", storage: ["galaxy:v1"], testid: "galaxy-world", arriving: "arrive", corners: LIGHTHOUSE, hud: ["galaxy-home", "galaxy-tally"] },
  station: { line: "a station, slightly derelict", path: "/station", storage: ["station:v1"], testid: "station", arriving: "intro", corners: [], hud: ["station-home"] },
} as const;

const opacityOf = (page: Page, text: string) =>
  page.getByText(text).evaluate((p) => {
    let o = 1;
    for (let e: Element | null = p; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
    return o;
  });

function summary(seen: Sample[], size: { width: number; height: number }) {
  const min = (xs: number[]) => (xs.length ? Math.round(Math.min(...xs)) : null);
  const inside = (r: Rect) => r[0] >= 0 && r[1] >= 0 && r[2] <= size.width && r[3] <= size.height;
  const towered = seen.filter((s) => s.thing && s.thing[3] > 0 && s.thing[1] < size.height && s.thing[2] > 0 && s.thing[0] < size.width);
  return {
    frames: seen.length,
    line: seen[0]?.line.map(Math.round),
    lighthouseFrames: towered.length,
    lighthouseHits: seen.filter((s) => s.thing && overlaps(s.line, s.thing)).length,
    lighthouseGap: min(towered.map((s) => gap(s.line, s.thing!))),
    controlsFrames: seen.filter((s) => s.controls.length).length,
    controlsHits: seen.filter((s) => s.controls.some((c) => overlaps(s.line, c))).length,
    controlsGap: min(seen.flatMap((s) => s.controls.map((c) => gap(s.line, c)))),
    hudHits: seen.filter((s) => s.hud.some((c) => overlaps(s.line, c))).length,
    hudGap: min(seen.flatMap((s) => s.hud.map((c) => gap(s.line, c)))),
    offScreen: seen.filter((s) => !inside(s.line)).length,
  };
}

for (const [place, p] of Object.entries(PLACES)) {
  for (const size of SIZES) {
    test.describe(`${place} line at ${size.width}x${size.height}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch });

      test(`stays on screen, clear of the HUD, the touch controls${p.corners.length ? " and the lighthouse" : ""}`, async ({ page }) => {
        test.setTimeout(150_000);
        await watchPlacement(page, p.line, { corners: [...p.corners], hud: [...p.hud] });
        await page.goto("/");
        await page.evaluate((keys) => {
          for (const k of keys) localStorage.removeItem(k);
          sessionStorage.clear();
        }, [...p.storage]);
        await page.goto(p.path);
        await page.waitForFunction(() => !!window.__realm, null, { timeout: 60_000 });
        await until(page, `the ${place} builds`, (s) => s.ready.includes(place), STREAM_FRAMES);
        const world = page.getByTestId(p.testid);
        await expect(world).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
        let last: Buffer | null = null;
        const deadline = Date.now() + 90_000;
        while (Date.now() < deadline && (await world.getAttribute("data-mode")) === p.arriving) {
          const o = await opacityOf(page, p.line);
          const shot = await page.screenshot();
          if (o > 0.5) last = shot;
        }
        await expect(world).not.toHaveAttribute("data-mode", p.arriving);
        await expect.poll(() => opacityOf(page, p.line)).toBeLessThan(0.05);
        const seen = await clearSamples(page);
        const s = summary(seen, size);
        mkdirSync(out, { recursive: true });
        writeFileSync(`${out}/${place}-${size.width}x${size.height}.json`, JSON.stringify({ place, ...size, ...s }));
        if (last) writeFileSync(`${out}/${place}-${size.width}x${size.height}.png`, last);
        expect(s.frames, "the line was up").toBeGreaterThan(5);
        expect(last, "a frame with the line up").not.toBeNull();
        expect(s.offScreen, "frames with the line off screen").toBe(0);
        expect(s.hudHits, "frames with the line on the HUD").toBe(0);
        expect(s.controlsHits, "frames with the line on the touch controls").toBe(0);
        expect(s.lighthouseHits, "frames with the line on the lighthouse").toBe(0);
      });
    });
  }
}
