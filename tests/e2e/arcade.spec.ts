import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { DEFAULT_NAME, nameEl } from "../support/site";

const gameIds = readdirSync(resolve(__dirname, "../../src/worlds/arcade/games"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

test.describe.configure({ timeout: 60_000 });

const arcade = (page: Page) => page.getByTestId("arcade");
const juggle = (page: Page) => page.getByTestId("juggle");
const room = (page: Page) => page.getByTestId("arcade-room");

async function distinctColors(page: Page, testId: string) {
  const shot = await page.getByTestId(testId).screenshot();
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, img.width, img.height).data;
    const colors = new Set<number>();
    for (let i = 0; i < px.length; i += 4 * 53) colors.add(((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4));
    return colors.size;
  }, shot.toString("base64"));
}

async function startBot(page: Page) {
  await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>("[data-testid=juggle]")!;
    const w = window as unknown as { __bot: boolean };
    w.__bot = true;
    let seen = "";
    const tick = () => {
      const zone = el.dataset.zone ?? "";
      if (zone && zone !== seen) {
        for (const hand of zone.split(" "))
          window.dispatchEvent(new KeyboardEvent("keydown", { code: hand === "left" ? "ArrowLeft" : "ArrowRight" }));
      }
      seen = zone;
      if (w.__bot) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

test.describe("arcade room", () => {
  test("floats a lit room with a cabinet for every game folder", async ({ page }) => {
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await expect(arcade(page)).toHaveAttribute("data-game", "");
    await expect(page.getByTestId("arcade-room")).toHaveAttribute("data-frames", /\d+/);
    for (const id of gameIds) await expect(page.getByTestId(`arcade-pick-${id}`)).toBeVisible();
    await expect(page.locator("[data-testid^=arcade-pick-]")).toHaveCount(gameIds.length);
    await expect(page.getByRole("button", { name: "Home", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "High scores" })).toBeVisible();
    expect(await distinctColors(page, "arcade-room")).toBeGreaterThan(40);
    await expect(page.getByTestId("arcade-home")).toHaveAttribute("href", "/");
  });

  test("browses the arc with the arrow keys and wraps around both ends", async ({ page }) => {
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await page.getByTestId("arcade-stop-door").click();
    await expect(arcade(page)).toHaveAttribute("data-focus", "door");
    await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
    await page.keyboard.press("ArrowLeft");
    await expect(arcade(page)).toHaveAttribute("data-focus", "board");
    await expect(page.getByRole("heading", { name: "High scores" })).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(arcade(page)).toHaveAttribute("data-focus", "door");
    await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
  });

  test("a stop chip selects first, and pressing the selected one dollies into the game", async ({ page }) => {
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    const other = gameIds.find((id) => id !== "juggle");
    if (other) {
      await page.getByTestId(`arcade-pick-${other}`).click();
      await expect(arcade(page)).toHaveAttribute("data-focus", other);
      await expect(arcade(page)).toHaveAttribute("data-mode", "room");
      await page.getByTestId("arcade-pick-juggle").click();
      await expect(arcade(page)).toHaveAttribute("data-focus", "juggle");
      await expect(arcade(page)).toHaveAttribute("data-mode", "room");
    }
    await expect(page.getByTestId("arcade-pick-juggle")).toHaveAttribute("aria-current", "true");
    await page.getByTestId("arcade-pick-juggle").click();
    await expect(arcade(page)).toHaveAttribute("data-mode", "entering");
    await expect(arcade(page)).toHaveAttribute("data-game", "juggle");
    await expect(page).toHaveURL(/\?game=juggle$/);
    await expect(page.getByTestId("arcade-stage").locator("canvas")).toBeVisible();
    await expect(juggle(page)).toHaveAttribute("data-state", "ready");
    await expect(page.getByTestId("arcade-best")).toHaveText("0");
    expect(await distinctColors(page, "arcade-stage")).toBeGreaterThan(20);
  });

  test("opens a game straight from ?game=juggle and ignores unknown games", async ({ page }) => {
    await page.goto("/arcade?game=juggle");
    await expect(arcade(page)).toHaveAttribute("data-game", "juggle");
    await expect(juggle(page)).toHaveAttribute("data-state", "ready");
    await page.goto("/arcade?game=nope");
    await expect(arcade(page)).toHaveAttribute("data-game", "");
    await expect(page.getByTestId("arcade-pick-juggle")).toBeVisible();
  });

  test("a scripted juggling run scores, ends on a drop and becomes the best", async ({ page }) => {
    await page.goto("/arcade?game=juggle");
    await expect(juggle(page)).toHaveAttribute("data-state", "ready");
    await startBot(page);
    await page.keyboard.press("ArrowRight");
    await expect(juggle(page)).toHaveAttribute("data-state", "playing");
    await expect.poll(async () => Number(await juggle(page).getAttribute("data-catches")), { timeout: 20_000 }).toBeGreaterThanOrEqual(5);
    expect(Number(await juggle(page).getAttribute("data-balls"))).toBeGreaterThanOrEqual(2);
    await page.evaluate(() => ((window as unknown as { __bot: boolean }).__bot = false));
    await expect(juggle(page)).toHaveAttribute("data-state", "over", { timeout: 15_000 });
    const score = await juggle(page).getAttribute("data-score");
    expect(Number(score)).toBeGreaterThan(0);
    await expect(page.getByTestId("arcade-best")).toHaveText(score!);
    expect(await page.evaluate(() => localStorage.getItem("arcade:juggle:best"))).toBe(score);
    await page.getByTestId("juggle-restart").click();
    await expect(juggle(page)).toHaveAttribute("data-state", "ready");
    await expect(juggle(page)).toHaveAttribute("data-score", "0");
    await page.getByTestId("arcade-exit").click();
    await expect(page.getByTestId("arcade-play")).toBeVisible();
    await expect(page.getByText(`best ${Number(score).toLocaleString("en-US")} points`)).toBeVisible();
    await page.getByTestId("arcade-stop-board").click();
    const row = page.getByTestId("arcade-scores").getByRole("row", { name: /Juggle/ });
    await expect(row).toContainText(Number(score).toLocaleString("en-US"));
    await expect(row).toContainText("points");
  });

  test("a grab before the ball arrives drops it and says which hand and how early", async ({ page }) => {
    await page.goto("/arcade?game=juggle");
    await expect(juggle(page)).toHaveAttribute("data-state", "ready");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowLeft");
    await expect(juggle(page)).toHaveAttribute("data-state", "over", { timeout: 15_000 });
    await expect(juggle(page)).toHaveAttribute("data-score", "0");
    await expect(juggle(page)).toHaveAttribute("data-miss", /^Left hand grabbed \d\.\d\d s early$/);
    await expect(juggle(page).getByText(/Left hand grabbed/)).toBeVisible();
    await expect(juggle(page).getByText("0 catches · 1 ball · 0 perfect · best run 0")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("arcade:juggle:best"))).toBe("0");
    await expect(page.getByTestId("arcade-controls")).toContainText("Esc to leave");
  });

  test("pauses with Escape, keeps the run, and toggles mute", async ({ page }) => {
    await page.goto("/arcade?game=juggle");
    await expect(juggle(page)).toHaveAttribute("data-state", "ready");
    await page.keyboard.press("ArrowRight");
    await expect(juggle(page)).toHaveAttribute("data-state", "playing");
    await page.keyboard.press("Escape");
    await expect(juggle(page)).toHaveAttribute("data-paused", "true");
    await expect(arcade(page)).toHaveAttribute("data-game", "juggle");
    await page.getByTestId("juggle-resume").click();
    await expect(juggle(page)).toHaveAttribute("data-paused", "false");
    await expect(juggle(page)).toHaveAttribute("data-state", "playing");
    await page.getByTestId("juggle-mute").click();
    expect(await page.evaluate(() => localStorage.getItem("arcade:juggle:muted"))).toBe("1");
    await page.keyboard.press("Escape");
    await expect(juggle(page)).toHaveAttribute("data-paused", "true");
    await page.keyboard.press("Escape");
    await expect(arcade(page)).toHaveAttribute("data-game", "");
  });

  test("the high score board is a labeled stop with a readable table", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("arcade:juggle:best", "0"));
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await page.getByRole("button", { name: "High scores" }).click();
    await expect(arcade(page)).toHaveAttribute("data-focus", "board");
    const table = page.getByRole("table", { name: /Your best run on every cabinet/ });
    await expect(table.getByRole("columnheader")).toHaveText(["Game", "Best", "Set"]);
    await expect(table.getByRole("rowheader")).toHaveCount(gameIds.length);
    await expect(table.getByRole("row", { name: /Juggle/ })).toContainText("0 points");
    await expect(page.getByTestId("arcade-reset")).toBeVisible();
    for (const id of gameIds.filter((g) => g !== "juggle"))
      await expect(table.getByRole("row", { name: new RegExp(id, "i") })).toContainText("Not played");
  });

  test("pressing the high score board with a best on record pockets the Holey Token", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("arcade:juggle:best", "5"));
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await page.getByTestId("arcade-stop-board").click();
    await expect(arcade(page)).toHaveAttribute("data-focus", "board");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /\btoken\b/);
    await expect(arcade(page)).toHaveAttribute("data-mode", "room");
  });

  test("the board keeps the token to itself until something has been scored", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("arcade:juggle:best", "0"));
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await page.getByTestId("arcade-stop-board").click();
    await page.getByTestId("arcade-stop-board").click();
    await expect(arcade(page)).toHaveAttribute("data-focus", "board");
    await expect(page.getByTestId("pocket")).not.toHaveAttribute("data-items", /\btoken\b/);
  });

  test("the mouse turns the view without a click, and a click acts on what is under it", async ({ page }) => {
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await page.mouse.move(720, 430);
    await expect(room(page)).toHaveAttribute("data-hover-at", "720,430");
    await expect(room(page)).toHaveAttribute("data-hover", "juggle");
    await expect(page.getByTestId("arcade-hover")).toContainText("Juggle");
    await page.mouse.move(1432, 430, { steps: 10 });
    await expect(arcade(page)).toHaveAttribute("data-focus", "board", { timeout: 15_000 });
    await page.mouse.move(8, 430, { steps: 10 });
    await expect(arcade(page)).toHaveAttribute("data-focus", "door", { timeout: 15_000 });
    await page.mouse.move(720, 40, { steps: 4 });
    await expect(room(page)).toHaveAttribute("data-hover-at", "720,40");
    await expect(room(page)).toHaveAttribute("data-hover", "");
    await page.mouse.click(720, 40);
    await expect(arcade(page)).toHaveAttribute("data-mode", "room");
    await page.getByTestId("arcade-pick-juggle").click();
    await expect(arcade(page)).toHaveAttribute("data-focus", "juggle");
    await page.mouse.move(720, 430);
    await expect(room(page)).toHaveAttribute("data-hover-at", "720,430");
    await expect(room(page)).toHaveAttribute("data-hover", "juggle");
    await page.mouse.click(720, 430);
    await expect(juggle(page)).toHaveAttribute("data-state", "ready");
    await expect(page.getByText("Move the mouse to look")).toHaveCount(0);
  });

  test("exiting a game pulls back out to the room, by button or Escape", async ({ page }) => {
    await page.goto("/arcade?game=juggle");
    await expect(juggle(page)).toBeVisible();
    await page.getByTestId("arcade-exit").click();
    await expect(arcade(page)).toHaveAttribute("data-game", "");
    await expect(arcade(page)).toHaveAttribute("data-mode", "room");
    await expect(juggle(page)).toHaveCount(0);
    await expect(arcade(page)).toHaveAttribute("data-focus", "juggle");
    await page.keyboard.press("Enter");
    await expect(juggle(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(arcade(page)).toHaveAttribute("data-game", "");
    await expect(page.getByTestId("arcade-pick-juggle")).toBeVisible();
  });

  test("leaving for home stops every frame loop, sound and GL context", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __rafFrom: Record<string, number>; __audio: AudioContext[] };
      w.__rafFrom = {};
      w.__audio = [];
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => {
        const from = new Error().stack?.match(/\/src\/worlds\/arcade\/[^\s:?)]+/)?.[0];
        if (from) w.__rafFrom[from] = (w.__rafFrom[from] ?? 0) + 1;
        return raf(cb);
      };
      const Base = window.AudioContext;
      window.AudioContext = class extends Base {
        constructor(options?: AudioContextOptions) {
          super(options);
          w.__audio.push(this);
        }
      };
    });
    await page.goto("/arcade?game=juggle");
    await expect(juggle(page)).toHaveAttribute("data-state", "ready");
    await page.keyboard.press("ArrowRight");
    await expect(juggle(page)).toHaveAttribute("data-state", "playing");
    await page.getByTestId("arcade-exit").click();
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await page.keyboard.press("ArrowLeft");
    await page.evaluate(() => {
      (window as unknown as { __room: HTMLCanvasElement }).__room = document.querySelector("[data-testid=arcade-room]")!;
    });
    await page.getByTestId("arcade-home").click();
    await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
    await expect(arcade(page)).toHaveCount(0);
    await page.evaluate(() => ((window as unknown as { __rafFrom: object }).__rafFrom = {}));
    await page.waitForTimeout(600);
    const after = await page.evaluate(() => {
      const w = window as unknown as { __rafFrom: object; __audio: AudioContext[]; __room: HTMLCanvasElement };
      return {
        frames: w.__rafFrom,
        audio: w.__audio.map((a) => a.state),
        connected: w.__room.isConnected,
        lost: w.__room.getContext("webgl2")?.isContextLost(),
      };
    });
    expect(after.frames).toEqual({});
    expect(after.audio.length).toBeGreaterThan(0);
    expect(after.audio.every((state) => state === "closed")).toBe(true);
    expect(after.connected).toBe(false);
    expect(after.lost).toBe(true);
  });

  test("the door at the end of the arc walks home, and Back returns to the door", async ({ page }) => {
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await page.getByTestId("arcade-stop-door").click();
    await expect(arcade(page)).toHaveAttribute("data-focus", "door");
    await page.getByTestId("arcade-play").click();
    await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
    await page.goBack();
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await expect(arcade(page)).toHaveAttribute("data-focus", "door");
  });
});

test.describe("arcade on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("swipes between cabinets, taps to play and survives rotation", async ({ page }) => {
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    const start = await arcade(page).getAttribute("data-focus");
    const touch = await page.context().newCDPSession(page);
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 330, y: 400 }] });
    for (let x = 320; x >= 60; x -= 26) await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: 400 }] });
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(arcade(page)).not.toHaveAttribute("data-focus", start!);
    await expect(async () => {
      await page.getByTestId("arcade-pick-juggle").tap();
      await expect(arcade(page)).toHaveAttribute("data-focus", "juggle", { timeout: 1000 });
    }).toPass();
    await page.getByTestId("arcade-pick-juggle").tap();
    await expect(juggle(page)).toHaveAttribute("data-state", "ready");
    await expect(page.getByTestId("arcade-controls")).toHaveText("Tap a side just as its ball drops into the ring");
    const box = (await page.getByTestId("arcade-stage").boundingBox())!;
    await page.touchscreen.tap(box.x + box.width * 0.75, box.y + box.height * 0.6);
    await expect(juggle(page)).toHaveAttribute("data-state", "playing");
    await page.setViewportSize({ width: 844, height: 390 });
    await expect
      .poll(() => page.getByTestId("arcade-stage").locator("canvas").evaluate((c: HTMLCanvasElement) => c.width > c.height))
      .toBe(true);
    expect(await distinctColors(page, "arcade-stage")).toBeGreaterThan(20);
  });
});
