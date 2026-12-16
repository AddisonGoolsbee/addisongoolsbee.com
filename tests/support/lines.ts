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
  thing: Rect | null;
  controls: Rect[];
  hud: Rect[];
}

export async function watchPlacement(page: Page, text: string, { corners = [], hud = [] }: { corners?: number[][]; hud?: string[] }) {
  await page.addInitScript(
    ([text, corners, hud]) => {
      const w = window as unknown as { __clear?: Sample[]; __galaxy?: { screen(p: number[]): number[] } };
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
        let thing: Rect | null = null;
        if (corners.length) {
          const g = w.__galaxy;
          if (!g) return;
          const xy = corners.map((c) => g.screen(c)).filter((q) => Math.abs(q[2]) <= 1);
          if (xy.length) {
            const xs = xy.map((q) => q[0]);
            const ys = xy.map((q) => q[1]);
            thing = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
          }
        }
        const controls = [...document.querySelectorAll("[data-testid=touch-stick], [data-testid=touch-controls] button")].filter((e) => shown(e) > 0.05).map(box);
        const huds = hud.flatMap((id) => [...document.querySelectorAll(`[data-testid=${id}]`)]).filter((e) => shown(e) > 0.05).map(box);
        samples.push({ t: performance.now(), opacity, line: box(p), thing, controls, hud: huds });
      };
      requestAnimationFrame(tick);
    },
    [text, corners, hud] as const,
  );
}

export const clearSamples = (page: Page) => page.evaluate(() => (window as unknown as { __clear: Sample[] }).__clear);

export const overlaps = (a: Rect, b: Rect) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

export const gap = (a: Rect, b: Rect) => Math.hypot(Math.max(0, b[0] - a[2], a[0] - b[2]), Math.max(0, b[1] - a[3], a[1] - b[3]));
