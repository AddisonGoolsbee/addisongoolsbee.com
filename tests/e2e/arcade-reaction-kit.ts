import type { Locator, Page } from "@playwright/test";
import { expect } from "../support/fixtures";

export async function frames(game: Locator, n: number) {
  const start = Number(await game.getAttribute("data-frame"));
  await expect.poll(async () => Number(await game.getAttribute("data-frame")), { timeout: 60_000 }).toBeGreaterThanOrEqual(start + n);
}

export async function untilState(game: Locator, state: string, n: number) {
  const start = Number(await game.getAttribute("data-frame"));
  let outcome = "waiting";
  await expect
    .poll(
      async () => {
        const [now, s] = await Promise.all([game.getAttribute("data-frame"), game.getAttribute("data-state")]);
        outcome = s === state ? "reached" : Number(now) - start > n ? `still ${s} after ${Number(now) - start} frames` : "waiting";
        return outcome;
      },
      { timeout: 120_000, intervals: [10] },
    )
    .not.toBe("waiting");
  expect(outcome, `data-state ${state}`).toBe("reached");
}

export function probeLeaving(page: Page) {
  return page.addInitScript(() => {
    const w = window as unknown as { __rafFrom: Record<string, number>; __audio: AudioContext[] };
    w.__rafFrom = {};
    w.__audio = [];
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      const from = new Error().stack?.match(/\/src\/worlds\/arcade\/games\/[^\s:?)]+/)?.[0];
      if (from) w.__rafFrom[from] = (w.__rafFrom[from] ?? 0) + 1;
      return raf(cb);
    };
    const Base = window.AudioContext;
    window.AudioContext = class extends Base {
      constructor(options?: AudioContextOptions) {
        super(options);
        if (/vendor\/pulsegrid/.test(new Error().stack ?? "")) w.__audio.push(this);
      }
    };
  });
}

export async function openInRoom(page: Page, id: string) {
  await probeLeaving(page);
  await page.goto(`/arcade?game=${id}`);
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-mode", "game");
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-game", id);
}

export async function leftCleanly(page: Page) {
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-mode", "room");
  await page.evaluate(() => ((window as unknown as { __rafFrom: object }).__rafFrom = {}));
  const room = page.getByTestId("arcade-room");
  const start = Number(await room.getAttribute("data-frames"));
  await expect.poll(async () => Number(await room.getAttribute("data-frames")), { timeout: 60_000 }).toBeGreaterThanOrEqual(start + 20);
  const after = await page.evaluate(() => {
    const w = window as unknown as { __rafFrom: object; __audio: AudioContext[] };
    return { frames: w.__rafFrom, audio: w.__audio.map((a) => a.state) };
  });
  expect(after.frames).toEqual({});
  expect(after.audio.length).toBeGreaterThan(0);
  expect(after.audio.every((s) => s === "closed")).toBe(true);
}
