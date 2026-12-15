import { expect, type Page } from "@playwright/test";

export const LONG = 600_000;
export const STREAM_FRAMES = 3_000;
export const RIDE_FRAMES = 900;

export interface Realm {
  frame: number;
  loaded: string[];
  ready: string[];
  current: string;
  deaths: number;
}

export const realm = (page: Page) =>
  page.evaluate((): Realm => {
    const s = window.__realm!.stats();
    const deaths = Number(document.querySelector("[data-testid=galaxy-world]")?.getAttribute("data-deaths") ?? 0);
    return { frame: s.frame, loaded: s.loaded, ready: s.ready, current: s.current, deaths };
  });

export async function until(page: Page, what: string, done: (s: Realm) => boolean, frames: number) {
  let s = await realm(page);
  const first = s.frame;
  let deaths = s.deaths;
  while (!done(s)) {
    expect(s.frame - first, `${what} within ${frames} frames`).toBeLessThan(frames);
    await page.waitForTimeout(250);
    s = await realm(page);
    deaths = Math.max(deaths, s.deaths);
  }
  return { ...s, deaths };
}

export async function within(page: Page, what: string, done: () => Promise<boolean>, frames: number) {
  const first = (await realm(page)).frame;
  while (!(await done())) {
    expect((await realm(page)).frame - first, `${what} within ${frames} frames`).toBeLessThan(frames);
    await page.waitForTimeout(250);
  }
}
