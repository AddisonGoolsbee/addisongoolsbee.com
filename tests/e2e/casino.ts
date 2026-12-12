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

export async function bestIsChips(page: Page, id: string) {
  const chips = await data(page, id, "chips");
  await expect(soloBest(page)).toHaveAttribute("data-best", chips!);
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
