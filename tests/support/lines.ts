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

export type Rect = [number, number, number, number];
export interface Sample {
  t: number;
  opacity: number;
  line: Rect;
  thing: Rect;
}

export async function watchClear(page: Page, text: string, corners: number[][]) {
  await page.addInitScript(
    ([text, corners]) => {
      const w = window as unknown as { __clear?: Sample[]; __galaxy?: { screen(p: number[]): number[] } };
      const samples: Sample[] = (w.__clear = []);
      const tick = () => {
        requestAnimationFrame(tick);
        const g = w.__galaxy;
        const p = [...document.querySelectorAll("p")].find((e) => e.textContent === text);
        if (!g || !p) return;
        let opacity = 1;
        for (let e: Element | null = p; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
        if (opacity < 0.05) return;
        const r = p.getBoundingClientRect();
        const xy = corners.map((c) => g.screen(c)).filter((q) => Math.abs(q[2]) <= 1);
        if (!xy.length) return;
        const xs = xy.map((q) => q[0]);
        const ys = xy.map((q) => q[1]);
        samples.push({ t: performance.now(), opacity, line: [r.left, r.top, r.right, r.bottom], thing: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] });
      };
      requestAnimationFrame(tick);
    },
    [text, corners] as const,
  );
}

export const clearSamples = (page: Page) => page.evaluate(() => (window as unknown as { __clear: Sample[] }).__clear);

export const overlaps = (a: Rect, b: Rect) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
