import type { Page } from "@playwright/test";

export async function watchLine(page: Page, text: string) {
  await page.addInitScript((text) => {
    const w = window as unknown as { __lines?: Record<string, number> };
    const peaks = (w.__lines ??= {});
    peaks[text] = 0;
    const tick = () => {
      for (const p of document.querySelectorAll("p")) {
        if (p.textContent !== text) continue;
        let opacity = 1;
        for (let e: Element | null = p; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
        peaks[text] = Math.max(peaks[text], opacity);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, text);
}

export const linePeak = (page: Page, text: string) => page.evaluate((t) => (window as unknown as { __lines: Record<string, number> }).__lines[t], text);

// Wick's lighthouse in world space: rings at base, gallery, lantern and roof (src/worlds/galaxy/planets/wick.ts).
export const LIGHTHOUSE: number[][] = [];
for (const [h, r] of [[0, 1.24], [2.62, 2.25], [2.78, 2.25], [4.3, 1.25], [6.6, 1.32], [6.69, 1.32]]) {
  for (let i = 0; i < 10; i++) LIGHTHOUSE.push([Math.cos((i / 10) * Math.PI * 2) * r, 6.6 + h, Math.sin((i / 10) * Math.PI * 2) * r]);
}

export type Rect = [number, number, number, number];
export interface Sample {
  t: number;
  opacity: number;
  line: Rect;
  things: Record<string, Rect | null>;
  docked: boolean | null;
  controls: Rect[];
  hud: Rect[];
}

const ring = (y: number, z: number, r: number) => Array.from({ length: 16 }, (_, i) => [Math.cos((i / 16) * Math.PI * 2) * r, y + Math.sin((i / 16) * Math.PI * 2) * r, z]);

// The station's outer hatch (COLLAR and the module behind it in src/worlds/station/exterior.ts), the airlock's valve wheel and the lever dial (src/worlds/station/airlockView.ts).
export const HATCH = [...ring(1.15, 8.7, 1.7), ...ring(1.15, 8.4, 1.7)];
export const WHEEL = Array.from({ length: 16 }, (_, i) => [-1.33, 1.45 + Math.cos((i / 16) * Math.PI * 2) * 0.52, 2.5 + Math.sin((i / 16) * Math.PI * 2) * 0.52]);
export const DIAL = Array.from({ length: 16 }, (_, i) => [1.33, 2 + Math.cos((i / 16) * Math.PI * 2) * 0.1, 0.42 + Math.sin((i / 16) * Math.PI * 2) * 0.1]);

export async function watchPlacement(page: Page, text: string, { hook = "__galaxy", things = {}, hud = [] }: { hook?: string; things?: Record<string, number[][]>; hud?: string[] }) {
  await page.addInitScript(
    ([text, hook, things, hud]) => {
      type Hook = { screen(p: number[]): number[]; docked?(): boolean | null };
      const w = window as unknown as { __clear?: Sample[] } & Record<string, Hook | undefined>;
      const samples: Sample[] = (w.__clear = []);
      const box = (e: Element): Rect => {
        const r = e.getBoundingClientRect();
        return [r.left, r.top, r.right, r.bottom];
      };
      const shown = (e: Element) => {
        let opacity = 1;
        for (let x: Element | null = e; x; x = x.parentElement) {
          const style = getComputedStyle(x);
          if (style.display === "none") return 0;
          opacity *= Number(style.opacity);
        }
        return opacity;
      };
      const tick = () => {
        requestAnimationFrame(tick);
        const p = [...document.querySelectorAll("p")].find((e) => e.textContent === text);
        if (!p) return;
        const opacity = shown(p);
        if (opacity < 0.05) return;
        const names = Object.keys(things);
        const g = w[hook];
        if (names.length && !g) return;
        const rects: Record<string, Rect | null> = {};
        for (const name of names) {
          const xy = things[name].map((c) => g!.screen(c)).filter((q) => Math.abs(q[2]) <= 1);
          const xs = xy.map((q) => q[0]);
          const ys = xy.map((q) => q[1]);
          rects[name] = xy.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : null;
        }
        const controls = [...document.querySelectorAll("[data-testid=touch-stick], [data-testid=touch-controls] button")].filter((e) => shown(e) > 0.05).map(box);
        const huds = hud.flatMap((id) => [...document.querySelectorAll(`[data-testid=${id}]`)]).filter((e) => shown(e) > 0.05).map(box);
        samples.push({ t: performance.now(), opacity, line: box(p), things: rects, docked: g?.docked?.() ?? null, controls, hud: huds });
      };
      requestAnimationFrame(tick);
    },
    [text, hook, things, hud] as const,
  );
}

export const clearSamples = (page: Page) => page.evaluate(() => (window as unknown as { __clear: Sample[] }).__clear);

export const overlaps = (a: Rect, b: Rect) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

export const gap = (a: Rect, b: Rect) => Math.hypot(Math.max(0, b[0] - a[2], a[0] - b[2]), Math.max(0, b[1] - a[3], a[1] - b[3]));
