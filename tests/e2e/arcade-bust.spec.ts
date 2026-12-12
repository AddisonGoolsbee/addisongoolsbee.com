import { expect, test } from "../support/fixtures";
import { data, game, painted, seed, solo, throughRoom, bestIsChips } from "./casino";

const bust = (page: Parameters<typeof game>[0]) => game(page, "bust");

test.describe("bust", () => {
  test("deals a hand, plays it out and keeps the chip count as the best", async ({ page }) => {
    await solo(page, "bust");
    await painted(page, "bust");
    await expect(page.getByText(/click|press|drag|swipe|tap to|WASD/i)).toHaveCount(0);
    await page.keyboard.press("Space");
    await expect(bust(page)).toHaveAttribute("data-state", /player|settled/);
    await expect(bust(page)).toHaveAttribute("data-chips", "475");
    if ((await data(page, "bust", "state")) === "player") await page.keyboard.press("KeyS");
    await expect(bust(page)).toHaveAttribute("data-state", "settled");
    await expect(bust(page)).toHaveAttribute("data-outcome", /blackjack|win|push|lose|bust/);
    await bestIsChips(page, "bust");
  });

  test("hits until the hand ends and moves the bet with its own controls", async ({ page }) => {
    await solo(page, "bust");
    await page.getByTestId("bust-more").click();
    await expect(bust(page)).toHaveAttribute("data-bet", "50");
    await page.keyboard.press("Minus");
    await page.keyboard.press("Minus");
    await expect(bust(page)).toHaveAttribute("data-bet", "10");
    await page.getByTestId("bust-deal").click();
    await expect(page.getByTestId("bust-less")).toBeDisabled();
    await expect(bust(page)).toHaveAttribute("data-state", /player|settled/);
    for (let i = 0; i < 12 && (await data(page, "bust", "state")) === "player"; i++) {
      const before = await data(page, "bust", "player");
      await page.keyboard.press("KeyH");
      await expect.poll(async () => (await data(page, "bust", "state")) !== "player" || (await data(page, "bust", "player")) !== before).toBe(true);
    }
    await expect(bust(page)).toHaveAttribute("data-state", "settled");
  });

  test("shares one stack across the casino and refills it after a wait when broke", async ({ page }) => {
    await seed(page, { "arcade:casino:chips": "3", "arcade:casino:broke-at": String(Date.now()) });
    await solo(page, "bust");
    await expect(bust(page)).toHaveAttribute("data-broke", "true");
    await expect(page.getByTestId("bust-deal")).toBeDisabled();
    await page.evaluate(() => localStorage.setItem("arcade:casino:broke-at", String(Date.now() - 90_000)));
    await expect(bust(page)).toHaveAttribute("data-broke", "false");
    await expect(bust(page)).toHaveAttribute("data-chips", "103");
    await page.goto("/arcade?solo=streak");
    await expect(game(page, "streak")).toHaveAttribute("data-chips", "103");
  });

  test("on the cabinet, stepping away mid hand settles it and stops every loop and sound", async ({ page }) => {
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
    await throughRoom(page, "bust", async () => {
      await page.keyboard.press("Space");
      await expect(bust(page)).toHaveAttribute("data-state", /dealing|player|settled/);
    });
    await expect.poll(() => page.evaluate(() => localStorage.getItem("arcade:bust:best"))).toMatch(/^\d+$/);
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
  });
});
