import { mkdirSync, writeFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { DIAL, HATCH, LIGHTHOUSE, WHEEL, type Rect, type Sample, clearSamples, gap, overlaps, watchPlacement } from "../support/lines";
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
  { width: 360, height: 640, touch: true },
  { width: 320, height: 568, touch: true },
];

const out = process.env.ARRIVAL_SWEEP ?? "test-results/arrival-sweep";

type Seen = (s: Sample) => boolean;
const always: Seen = () => true;

// The hatch counts on the approach; once docked the camera is in its doorway. The wheel and the lever dial count from docking until the line has faded; the dial is behind you then, so it need not show.
const PLACES = {
  galaxy: { line: "every lamp went out", path: "/galaxy", storage: ["galaxy:v1"], testid: "galaxy-world", arriving: "arrive", hook: "__galaxy", things: { lighthouse: { corners: LIGHTHOUSE, when: always, seen: true } }, hud: ["galaxy-home", "galaxy-tally"] },
  station: {
    line: "a station, slightly derelict",
    path: "/station",
    storage: ["station:v1"],
    testid: "station",
    arriving: "intro",
    hook: "__station",
    things: {
      hatch: { corners: HATCH, when: (s: Sample) => s.docked === false, seen: true },
      wheel: { corners: WHEEL, when: (s: Sample) => s.docked !== false, seen: true },
      dial: { corners: DIAL, when: (s: Sample) => s.docked !== false, seen: false },
    },
    hud: ["station-home"],
  },
} as const;

const opacityOf = (page: Page, text: string) =>
  page.getByText(text).evaluate((p) => {
    let o = 1;
    for (let e: Element | null = p; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
    return o;
  });

function summary(seen: Sample[], size: { width: number; height: number }, things: Record<string, { when: Seen }>) {
  const min = (xs: number[]) => (xs.length ? Math.round(Math.min(...xs)) : null);
  const inside = (r: Rect) => r[0] >= 0 && r[1] >= 0 && r[2] <= size.width && r[3] <= size.height;
  const onScreen = (r: Rect | null): r is Rect => !!r && r[3] > 0 && r[1] < size.height && r[2] > 0 && r[0] < size.width;
  const each: Record<string, { frames: number; hits: number; gap: number | null }> = {};
  for (const [name, { when }] of Object.entries(things)) {
    const up = seen.filter((s) => when(s) && onScreen(s.things[name]));
    each[name] = { frames: up.length, hits: up.filter((s) => overlaps(s.line, s.things[name]!)).length, gap: min(up.map((s) => gap(s.line, s.things[name]!))) };
  }
  return {
    frames: seen.length,
    line: seen[0]?.line.map(Math.round),
    things: each,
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

      test(`stays on screen, clear of the HUD, the touch controls and the ${Object.keys(p.things).join(" and the ")}`, { tag: place === "galaxy" ? ["@realtime"] : [] }, async ({ page }) => {
        test.setTimeout(150_000);
        await watchPlacement(page, p.line, { hook: p.hook, things: Object.fromEntries(Object.entries(p.things).map(([k, v]) => [k, v.corners])), hud: [...p.hud] });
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
        let approach: Buffer | null = null;
        const deadline = Date.now() + 90_000;
        while (Date.now() < deadline && (await world.getAttribute("data-mode")) === p.arriving) {
          const o = await opacityOf(page, p.line);
          const docked = await page.evaluate((hook) => (window as unknown as Record<string, { docked?(): boolean | null } | undefined>)[hook]?.docked?.() ?? null, p.hook);
          const shot = await page.screenshot();
          if (o > 0.5) last = shot;
          if (o > 0.5 && docked === false) approach = shot;
        }
        await expect(world).not.toHaveAttribute("data-mode", p.arriving);
        await expect.poll(() => opacityOf(page, p.line)).toBeLessThan(0.05);
        const seen = await clearSamples(page);
        const s = summary(seen, size, p.things);
        mkdirSync(out, { recursive: true });
        writeFileSync(`${out}/${place}-${size.width}x${size.height}.json`, JSON.stringify({ place, ...size, ...s }));
        if (last) writeFileSync(`${out}/${place}-${size.width}x${size.height}.png`, last);
        if (approach) writeFileSync(`${out}/${place}-${size.width}x${size.height}-approach.png`, approach);
        expect(s.frames, "the line was up").toBeGreaterThan(5);
        expect(last, "a frame with the line up").not.toBeNull();
        expect(s.offScreen, "frames with the line off screen").toBe(0);
        expect(s.hudHits, "frames with the line on the HUD").toBe(0);
        expect(s.controlsHits, "frames with the line on the touch controls").toBe(0);
        for (const [name, t] of Object.entries(s.things)) if ((p.things as Record<string, { seen: boolean }>)[name].seen) expect(t.frames, `frames with the ${name} on screen while the line was up`).toBeGreaterThan(0);
        const hits = Object.fromEntries(Object.entries(s.things).map(([name, t]) => [name, t.hits]));
        expect(hits, "frames with the line on each").toEqual(Object.fromEntries(Object.keys(hits).map((name) => [name, 0])));
      });
    });
  }
}
