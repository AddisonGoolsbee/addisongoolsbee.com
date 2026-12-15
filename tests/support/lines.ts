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
