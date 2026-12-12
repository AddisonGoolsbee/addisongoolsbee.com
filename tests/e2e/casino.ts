import type { Page } from "@playwright/test";
import { expect } from "../support/fixtures";

export const game = (page: Page, id: string) => page.getByTestId(id);
export const soloBest = (page: Page) => page.getByTestId("arcade-solo");

export async function seed(page: Page, values: Record<string, string>) {
  await page.addInitScript((v) => {
    if (sessionStorage.getItem("__casinoSeeded")) return;
    sessionStorage.setItem("__casinoSeeded", "1");
    for (const [k, x] of Object.entries(v)) localStorage.setItem(k, x);
  }, values);
}

export async function solo(page: Page, id: string) {
  await page.goto(`/arcade?solo=${id}`);
  await expect(game(page, id)).toHaveAttribute("data-state", "idle");
}

export async function painted(page: Page, id: string) {
  await expect
    .poll(() =>
      page.evaluate((id) => {
        const canvas = document.querySelector<HTMLCanvasElement>(`[data-testid=${id}] canvas`)!;
        const px = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
        const seen = new Set<number>();
        for (let i = 0; i < px.length; i += 4 * 97) seen.add(((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4));
        return seen.size;
      }, id),
    )
    .toBeGreaterThan(25);
}

export const data = (page: Page, id: string, key: string) => game(page, id).getAttribute(`data-${key}`);
export const num = async (page: Page, id: string, key: string) => Number(await data(page, id, key));

export async function bestIsCoins(page: Page, id: string) {
  const coins = await data(page, id, "coins");
  await expect(soloBest(page)).toHaveAttribute("data-best", coins!);
}

export async function throughRoom(page: Page, id: string, play: () => Promise<void>) {
  await page.goto(`/arcade?game=${id}`);
  const arcade = page.getByTestId("arcade");
  await expect(arcade).toHaveAttribute("data-mode", "game");
  await expect(arcade).toHaveAttribute("data-game", id);
  await expect(game(page, id)).toHaveAttribute("data-state", "idle");
  await play();
  await page.keyboard.press("Escape");
  await expect(arcade).toHaveAttribute("data-mode", "room");
  await expect(game(page, id)).toHaveCount(0);
}

export async function watchLoops(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __rafFrom: Record<string, number>; __audio: AudioContext[] };
    w.__rafFrom = {};
    w.__audio = [];
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      const from = new Error().stack?.match(/\/src\/(worlds\/arcade\/(games|casino)|vendor)\/[^\s:?)]+/)?.[0];
      if (from) w.__rafFrom[from] = (w.__rafFrom[from] ?? 0) + 1;
      return raf(cb);
    };
    const Base = window.AudioContext;
    window.AudioContext = class extends Base {
      constructor(options?: AudioContextOptions) {
        super(options);
        if (/\/src\/vendor\/chipstack\//.test(new Error().stack ?? "")) w.__audio.push(this);
      }
    };
  });
}

export async function loopsStopped(page: Page) {
  await page.evaluate(() => ((window as unknown as { __rafFrom: object }).__rafFrom = {}));
  const room = page.getByTestId("arcade-room");
  const frames = Number(await room.getAttribute("data-frames"));
  await expect.poll(async () => Number(await room.getAttribute("data-frames"))).toBeGreaterThan(frames + 8);
  const after = await page.evaluate(() => {
    const w = window as unknown as { __rafFrom: object; __audio: AudioContext[] };
    return { frames: w.__rafFrom, audio: w.__audio.map((a) => a.state) };
  });
  expect(after.frames).toEqual({});
  expect(after.audio.length).toBeGreaterThan(0);
  expect(after.audio.every((s) => s === "closed")).toBe(true);
}

export async function tapAt(page: Page, id: string, fx: number, fy: number) {
  const box = (await game(page, id).boundingBox())!;
  await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
}

export const coinsAre = (page: Page, id: string, n: number) => expect(game(page, id)).toHaveAttribute("data-coins", String(n));
