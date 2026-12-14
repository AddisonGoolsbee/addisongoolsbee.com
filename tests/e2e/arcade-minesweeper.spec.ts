import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { openInRoom } from "./arcade-reaction-kit";

const cellPoint = async (page: Page, game: Locator, x: number, y: number) => {
  const [gx, gy, c] = (await game.getAttribute("data-grid"))!.split(",").map(Number);
  const box = (await game.boundingBox())!;
  return { x: box.x + gx + (x + 0.5) * c, y: box.y + gy + (y + 0.5) * c };
};

const board = async (game: Locator) => (await game.getAttribute("data-board"))!.split("/");

test("minesweeper picks a board, opens, flags, pauses on Escape and carries on", async ({ page }) => {
  await page.goto("/arcade?solo=minesweeper");
  const game = page.getByTestId("minesweeper");
  await expect(game).toHaveAttribute("data-state", "menu");
  await page.keyboard.press("ArrowLeft");
  await expect(game).toHaveAttribute("data-size", "small");
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-state", "play");
  const mid = await cellPoint(page, game, 4, 4);
  await page.mouse.click(mid.x, mid.y);
  await expect.poll(async () => (await board(game))[4][4]).toBe("0");
  const rows = await board(game);
  const y = rows.findIndex((r) => r.includes("#"));
  const x = rows[y].indexOf("#");
  const p = await cellPoint(page, game, x, y);
  await page.mouse.click(p.x, p.y, { button: "right" });
  await expect.poll(async () => (await board(game))[y][x]).toBe("F");
  await expect(game).toHaveAttribute("data-lives", "3");
  await page.keyboard.press("Escape");
  await expect(game).toHaveAttribute("data-state", "paused");
  await expect(page.getByTestId("arcade-solo")).not.toHaveAttribute("data-exited", "true");
  await page.keyboard.press("ArrowUp");
  await expect(game).toHaveAttribute("data-state", "play");
});

test("minesweeper mounts on its cabinet and Escape on the menu steps away cleanly", async ({ page }) => {
  await openInRoom(page, "minesweeper");
  const game = page.getByTestId("minesweeper");
  await expect(game).toHaveAttribute("data-state", "menu");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-mode", "room");
  await expect(game).toHaveCount(0);
  await page.evaluate(() => ((window as unknown as { __rafFrom: object }).__rafFrom = {}));
  const room = page.getByTestId("arcade-room");
  const start = Number(await room.getAttribute("data-frames"));
  await expect.poll(async () => Number(await room.getAttribute("data-frames"))).toBeGreaterThanOrEqual(start + 10);
  expect(await page.evaluate(() => Object.keys((window as unknown as { __rafFrom: object }).__rafFrom).filter((k) => k.includes("minesweeper")))).toEqual([]);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("minesweeper taps a board, taps a square open and holds one to flag", async ({ page }) => {
    await page.goto("/arcade?solo=minesweeper");
    const game = page.getByTestId("minesweeper");
    await expect(game).toHaveAttribute("data-state", "menu");
    const box = (await game.boundingBox())!;
    const u = Math.min(box.width / 600, box.height / 450);
    const cw = Math.min(150 * u, (box.width - 68 * u) / 4);
    await page.touchscreen.tap(box.x + box.width / 2 - (cw + 12 * u) / 2, box.y + box.height * 0.34 + 70 * u);
    await expect(game).toHaveAttribute("data-state", "play");
    await expect(game).toHaveAttribute("data-size", "medium");
    const mid = await cellPoint(page, game, 8, 6);
    await page.touchscreen.tap(mid.x, mid.y);
    await expect.poll(async () => (await board(game))[6][8]).toBe("0");
    const rows = await board(game);
    const y = rows.findIndex((r) => r.includes("#"));
    const x = rows[y].indexOf("#");
    const p = await cellPoint(page, game, x, y);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y }] });
    await expect.poll(async () => (await board(game))[y][x], { intervals: [50] }).toBe("F");
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(async () => (await board(game))[y][x]).toBe("F");
  });
});
