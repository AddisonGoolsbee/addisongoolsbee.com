import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";

const plan = JSON.parse(readFileSync(resolve(__dirname, "../playtest/hopspire/plan.json"), "utf8")) as { runs: [number, number, number][] };
const game = (page: Page) => page.getByTestId("hopspire");

async function countFrames(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __frames: number };
    w.__frames = 0;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      if (new Error().stack?.includes("/games/hopspire/")) w.__frames++;
      return raf(cb);
    };
  });
}
const frames = (page: Page) => page.evaluate(() => (window as unknown as { __frames: number }).__frames);
const inFrames = async (page: Page, n: number) => {
  const start = await frames(page);
  await expect.poll(() => frames(page)).toBeGreaterThanOrEqual(start + n);
};

test("hopspire paints the mountain, starts on the first input and jumps further the longer the spring is held", async ({ page }) => {
  await countFrames(page);
  await page.goto("/arcade?solo=hopspire");
  await expect(game(page)).toHaveAttribute("data-state", "ready");
  await inFrames(page, 3);
  const paint = await page.locator("[data-testid=hopspire] canvas").evaluate((c: HTMLCanvasElement) => {
    const { data } = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
    const colors = new Set<number>();
    for (let i = 0; i < data.length; i += 4 * 5) colors.add(((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4));
    return colors.size;
  });
  expect(paint).toBeGreaterThan(30);
  await expect(page.getByTestId("arcade-stage").getByText(/press|tap|click|hold/i)).toHaveCount(0);

  const tops = await page.evaluate(() => {
    const p = (window as unknown as { __hopspire: { pause(on: boolean): void; place(x: number, y: number): void; act(s: object[]): { height: number } } }).__hopspire;
    p.pause(true);
    return [60, 700].map((ms) => {
      p.place(-18, 0);
      p.act([{ aim: 0, hold: true, ms }, { aim: 0, hold: false, ms: 8 }]);
      let top = 0;
      for (let i = 0; i < 40; i++) top = Math.max(top, p.act([{ aim: 0, hold: true, ms: 25 }]).height);
      p.pause(false);
      return top;
    });
  });
  expect(tops[0]).toBeLessThan(0.6);
  expect(tops[1]).toBeGreaterThan(tops[0] + 3);

  await page.keyboard.down("Space");
  await expect(game(page)).toHaveAttribute("data-state", "climbing");
  await expect(game(page)).toHaveAttribute("data-mode", "planted");
  await page.keyboard.up("Space");
  await expect(game(page)).toHaveAttribute("data-mode", "air");
});

test("the mouse tilts the stick toward where it points", async ({ page }) => {
  await countFrames(page);
  await page.goto("/arcade?solo=hopspire");
  await expect(game(page)).toHaveAttribute("data-state", "ready");
  const box = (await page.getByTestId("arcade-stage").boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.85, box.y + box.height / 2);
  await inFrames(page, 4);
  await expect.poll(async () => Number(await game(page).getAttribute("data-aim"))).toBeGreaterThan(0.5);
  await page.mouse.move(box.x + box.width * 0.15, box.y + box.height / 2);
  await expect.poll(async () => Number(await game(page).getAttribute("data-aim"))).toBeLessThan(-0.5);
});

test("the search bot's inputs climb the real game to the bell and record height and time", async ({ page }) => {
  await page.goto("/arcade?solo=hopspire");
  await expect(game(page)).toHaveAttribute("data-state", "ready");
  const out = await page.evaluate((runs) => {
    const p = (window as unknown as { __hopspire: { pause(on: boolean): void; reset(): void; play(r: unknown): { done: boolean; peak: number } } }).__hopspire;
    p.pause(true);
    p.reset();
    return p.play(runs);
  }, plan.runs);
  expect(out.done).toBe(true);
  expect(out.peak).toBe(202);
  await expect(game(page)).toHaveAttribute("data-state", "summit");
  await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", "202");
  expect(Number(await page.evaluate(() => localStorage.getItem("arcade:hopspire:time")))).toBeGreaterThan(30);
  await expect(page.getByText("Summit")).toBeVisible();
});

test("Escape mid-climb pauses with the controls legend, any key resumes, Escape again steps away", async ({ page }) => {
  await page.goto("/arcade?game=hopspire");
  const arcade = page.getByTestId("arcade");
  await expect(arcade).toHaveAttribute("data-mode", "game");
  await expect(game(page)).toHaveAttribute("data-state", "ready");
  await page.keyboard.down("Space");
  await expect(game(page)).toHaveAttribute("data-state", "climbing");
  await page.keyboard.up("Space");
  await expect(page.getByTestId("arcade-legend")).toHaveAttribute("data-open", "false");
  await page.keyboard.press("Escape");
  await expect(game(page)).toHaveAttribute("data-paused", "true");
  await expect(page.getByTestId("arcade-legend")).toHaveAttribute("data-open", "true");
  await expect(page.getByTestId("arcade-legend")).toContainText("lanterns");
  const at = await game(page).getAttribute("data-time");
  await page.evaluate(() => new Promise((r) => setTimeout(r, 300)));
  await expect(game(page)).toHaveAttribute("data-time", at!);
  await page.keyboard.press("ArrowLeft");
  await expect(game(page)).toHaveAttribute("data-paused", "false");
  await expect(page.getByTestId("arcade-legend")).toHaveAttribute("data-open", "false");
  await page.keyboard.press("Escape");
  await expect(game(page)).toHaveAttribute("data-paused", "true");
  await page.keyboard.press("Escape");
  await expect(arcade).toHaveAttribute("data-mode", "room");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("a thumb on the right holds the spring and a drag on the left tilts", async ({ page }) => {
    await page.goto("/arcade?solo=hopspire");
    await expect(game(page)).toHaveAttribute("data-state", "ready");
    const box = (await page.getByTestId("arcade-stage").boundingBox())!;
    const touch = (type: string, id: number, x: number) =>
      page.dispatchEvent("[data-testid=hopspire]", type, { pointerId: id, pointerType: "touch", isPrimary: id === 1, clientX: box.x + x, clientY: box.y + box.height * 0.8, button: 0, bubbles: true });
    await touch("pointerdown", 2, box.width * 0.85);
    await expect(game(page)).toHaveAttribute("data-mode", "planted");
    await touch("pointerdown", 1, box.width * 0.2);
    for (const dx of [10, 20, 30, 40]) await page.evaluate(([x, y]) => window.dispatchEvent(new PointerEvent("pointermove", { pointerId: 1, pointerType: "touch", clientX: x, clientY: y })), [box.x + box.width * 0.2 + dx, box.y + box.height * 0.8]);
    await expect.poll(async () => Number(await game(page).getAttribute("data-aim"))).toBeGreaterThan(0.3);
    await page.evaluate(() => window.dispatchEvent(new PointerEvent("pointerup", { pointerId: 2, pointerType: "touch" })));
    await expect(game(page)).toHaveAttribute("data-mode", "air");
  });
});

test("in the room it plays on the cabinet, Escape pauses then steps away and nothing keeps running", async ({ page }) => {
  await countFrames(page);
  await page.goto("/arcade?game=hopspire");
  const arcade = page.getByTestId("arcade");
  await expect(arcade).toHaveAttribute("data-mode", "game");
  await expect(arcade).toHaveAttribute("data-game", "hopspire");
  await expect(game(page)).toHaveAttribute("data-state", "ready");
  await page.keyboard.down("Space");
  await expect(game(page)).toHaveAttribute("data-state", "climbing");
  await page.keyboard.up("Space");
  await inFrames(page, 2);
  await page.keyboard.press("Escape");
  await expect(game(page)).toHaveAttribute("data-paused", "true");
  await page.keyboard.press("Escape");
  await expect(arcade).toHaveAttribute("data-mode", "room");
  await expect(game(page)).toHaveCount(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("arcade:hopspire:run") ?? "null"));
  expect(saved?.started).toBe(true);
  const after = await frames(page);
  await page.evaluate(() => new Promise((r) => setTimeout(r, 300)));
  expect(await frames(page)).toBe(after);
});
