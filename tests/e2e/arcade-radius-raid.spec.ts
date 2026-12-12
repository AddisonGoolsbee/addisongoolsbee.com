import type { Frame, Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { exitsSolo, gameFrame, inked, phone, stepsAway } from "./arcade-frame-kit";

type Raid = Window & { $: { state: string; cmg: HTMLCanvasElement; cw: number; cOffset: { k: number }; setState: (s: string) => void } };
const state = (frame: Frame) => frame.evaluate(() => (window as unknown as Raid).$.state);
const nextFrames = (frame: Frame) =>
  frame.evaluate(
    () =>
      new Promise((done) => {
        let n = 3;
        const tick = () => (--n ? requestAnimationFrame(tick) : done(null));
        requestAnimationFrame(tick);
      }),
  );

async function hold(frame: Frame, down: () => Promise<unknown>, up: () => Promise<unknown>) {
  await nextFrames(frame);
  await down();
  await expect.poll(() => state(frame)).toBe("play");
  await up();
}

async function playButton(page: Page, frame: Frame) {
  const box = (await page.getByTestId("arcade-frame").boundingBox())!;
  const at = await frame.evaluate(() => {
    const $ = (window as unknown as Raid).$;
    const r = $.cmg.getBoundingClientRect();
    return { x: r.left + 400 * $.cOffset.k, y: r.top + 277 * $.cOffset.k };
  });
  return { x: box.x + at.x, y: box.y + at.y };
}

test.describe("Radius Raid", () => {
  test("fits the board to the screen, plays from the menu by mouse and reports the run", async ({ page }) => {
    await page.goto("/arcade?solo=radius-raid");
    const frame = await gameFrame(page, "radius-raid");
    await expect.poll(() => state(frame)).toBe("menu");
    await expect.poll(() => inked(frame, "#cmg")).toBeGreaterThan(200);
    const fit = await frame.evaluate(() => {
      const r = document.getElementById("wrap")!.getBoundingClientRect();
      return r.width <= innerWidth + 1 && r.height <= innerHeight + 1 && (window as unknown as Raid).$.cOffset.k < 1;
    });
    expect(fit).toBe(true);
    const play = await playButton(page, frame);
    await page.mouse.move(play.x, play.y);
    await hold(frame, () => page.mouse.down(), () => page.mouse.up());
    await frame.evaluate(() => (window as unknown as Raid).$.setState("gameover"));
    await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", /^\d+$/);
    expect(await page.evaluate(() => localStorage.getItem("radiusraid"))).toBeNull();
  });

  test.describe("on a phone", () => {
    test.use(phone);
    test("a touch plays from the menu and the stick sends movement keys", async ({ page }) => {
      await page.goto("/arcade?solo=radius-raid");
      const frame = await gameFrame(page, "radius-raid");
      await expect.poll(() => state(frame)).toBe("menu");
      const play = await playButton(page, frame);
      const cdp = await page.context().newCDPSession(page);
      const touch = (type: "touchStart" | "touchEnd") => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: play.x, y: play.y }] });
      await hold(frame, () => touch("touchStart"), () => touch("touchEnd"));
      await frame.evaluate(() => {
        const w = window as unknown as { __keys: string[] };
        w.__keys = [];
        addEventListener("keydown", (e) => w.__keys.push(`${e.code}:${e.keyCode}`));
      });
      const box = (await page.getByTestId("arcade-frame").boundingBox())!;
      const stick = await frame.evaluate(() => {
        const r = [...document.querySelectorAll<HTMLElement>("body > div")].find((d) => d.style.borderRadius === "50%")!.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + 4 };
      });
      await page.touchscreen.tap(box.x + stick.x, box.y + stick.y);
      await expect.poll(() => frame.evaluate(() => (window as unknown as { __keys: string[] }).__keys)).toContain("KeyW:87");
    });
  });

  exitsSolo("radius-raid");
  stepsAway("radius-raid", (frame) => expect.poll(() => state(frame)).toBe("menu"));
});
