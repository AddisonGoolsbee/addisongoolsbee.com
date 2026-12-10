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

type Probe = {
  stand(key: string, distance: number): void;
  face(key: string): void;
  feet(): number[];
  thrown(): number;
};

const probe = <T,>(page: Page, fn: (p: Probe) => T) => page.evaluate(fn, undefined as never) as Promise<T>;

async function standAt(page: Page, key: string, distance: number) {
  await page.evaluate(([k, d]) => (window as unknown as { __arcade: Probe }).__arcade.stand(k as string, d as number), [key, distance] as const);
}

async function center(page: Page) {
  const box = (await room(page).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function clickAhead(page: Page) {
  const c = await center(page);
  await page.mouse.move(c.x, c.y);
  await page.mouse.click(c.x, c.y);
}

async function pressAt(page: Page, key: string) {
  const c = await center(page);
  await page.mouse.move(c.x, c.y);
  await expect(room(page)).toHaveAttribute("data-hover", key);
  await page.mouse.click(c.x, c.y);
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
  test("floats a walkable room with a reachable cabinet for every game folder and no instructions", async ({ page }) => {
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await expect(arcade(page)).toHaveAttribute("data-game", "");
    await expect(room(page)).toHaveAttribute("data-frames", /\d+/);
    const reachable = page.getByRole("group", { name: "Things you can reach" });
    await expect(reachable.getByRole("button")).toHaveCount(gameIds.length + 1);
    expect(await distinctColors(page, "arcade-room")).toBeGreaterThan(40);
    await expect(page.getByTestId("arcade-home")).toHaveAttribute("href", "/");
    await expect(page.getByText(/click|press|drag|swipe|WASD/i)).toHaveCount(0);
  });

  test("a cabinet out of reach ignores the click; walk up to it and the click plays", async ({ page }) => {
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await standAt(page, "juggle", 4);
    await clickAhead(page);
    await page.waitForTimeout(300);
    await expect(arcade(page)).toHaveAttribute("data-mode", "room");
    await standAt(page, "juggle", 1.6);
    const c = await center(page);
    await page.mouse.move(c.x, c.y);
    await expect(room(page)).toHaveAttribute("data-hover", "juggle");
    await expect(page.getByTestId("interact-label")).toHaveText("Juggle");
    await page.mouse.click(c.x, c.y);
    await expect(arcade(page)).toHaveAttribute("data-game", "juggle");
    await expect(page).toHaveURL(/\?game=juggle$/);
    await expect(juggle(page)).toHaveAttribute("data-state", "ready");
    await expect(page).toHaveTitle("Juggle · Arcade · Addison Goolsbee");
    expect(await distinctColors(page, "arcade-stage")).toBeGreaterThan(20);
    await page.keyboard.press("Escape");
    await expect(arcade(page)).toHaveAttribute("data-mode", "room");
    await expect(page).toHaveURL(/\/arcade$/);
    await expect(page).toHaveTitle("Arcade · Addison Goolsbee");
  });

  test("walks with the movement keys and turns with the mouse", async ({ page }) => {
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    const before = await probe(page, () => (window as unknown as { __arcade: Probe }).__arcade.feet());
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(600);
    await page.keyboard.up("KeyW");
    const after = await probe(page, () => (window as unknown as { __arcade: Probe }).__arcade.feet());
    expect(Math.hypot(after[0] - before[0], after[2] - before[2])).toBeGreaterThan(0.5);
    const yaw = await page.evaluate(() => window.__look!.yaw);
    await page.evaluate(() => window.__look!.move(300, 0));
    expect(Math.abs((await page.evaluate(() => window.__look!.yaw)) - yaw)).toBeGreaterThan(0.5);
  });

  test("opens a game straight from ?game=juggle and drops unknown games from the URL", async ({ page }) => {
    await page.goto("/arcade?game=juggle");
    await expect(arcade(page)).toHaveAttribute("data-game", "juggle");
    await expect(juggle(page)).toHaveAttribute("data-state", "ready");
    await page.getByTestId("arcade-exit").click();
    await expect(arcade(page)).toHaveAttribute("data-mode", "room");
    await expect(juggle(page)).toHaveCount(0);
    await page.goto("/arcade?game=nope");
    await expect(arcade(page)).toHaveAttribute("data-game", "");
    await expect(page).toHaveURL(/\/arcade$/);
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
    await expect(arcade(page)).toHaveAttribute("data-mode", "room");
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

  test("the score board keeps every record with its unit, and reset clears them", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("arcade:juggle:best", "0"));
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    const table = page.getByRole("table", { name: /Your best run on every cabinet/ });
    await expect(table.getByRole("columnheader")).toHaveText(["Game", "Best", "Set"]);
    await expect(table.getByRole("rowheader")).toHaveCount(gameIds.length);
    await expect(table.getByRole("row", { name: /Juggle/ })).toContainText("0 points");
    for (const id of gameIds.filter((g) => g !== "juggle"))
      await expect(table.getByRole("row", { name: new RegExp(id, "i") })).toContainText("Not played");
    await page.getByTestId("arcade-reset").focus();
    await page.keyboard.press("Enter");
    await expect(table.getByRole("row", { name: /Juggle/ })).toContainText("Not played");
    expect(await page.evaluate(() => localStorage.getItem("arcade:juggle:best"))).toBeNull();
  });

  test("pressing the high score board with a best on record pockets the Holey Token", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("arcade:juggle:best", "5"));
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await standAt(page, "board", 1.6);
    await pressAt(page, "board");
    await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /\btoken\b/);
    expect(await probe(page, () => (window as unknown as { __arcade: Probe }).__arcade.thrown())).toBe(1);
    await expect(arcade(page)).toHaveAttribute("data-mode", "room");
  });

  test("the board keeps the token to itself until something has been scored", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("arcade:juggle:best", "0"));
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await standAt(page, "board", 1.6);
    await pressAt(page, "board");
    await page.waitForTimeout(300);
    await expect(page.getByTestId("pocket")).not.toHaveAttribute("data-items", /\btoken\b/);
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

  test("walking through the door goes home, and Back returns to the arcade", async ({ page }) => {
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await standAt(page, "door", 1.2);
    await page.keyboard.down("KeyW");
    await expect(nameEl(page)).toHaveText(DEFAULT_NAME, { timeout: 10_000 });
    await page.keyboard.up("KeyW");
    await page.goBack();
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
  });
});

test.describe("arcade on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("shows the stick and jump, a tap on a cabinet in reach plays, and it survives rotation", async ({ page }) => {
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await expect(page.getByTestId("touch-jump")).toBeVisible();
    await standAt(page, "juggle", 1.6);
    const box = (await room(page).boundingBox())!;
    await page.touchscreen.tap(box.x + box.width * 0.55, box.y + box.height * 0.5);
    await expect(juggle(page)).toHaveAttribute("data-state", "ready");
    const stage = (await page.getByTestId("arcade-stage").boundingBox())!;
    await page.touchscreen.tap(stage.x + stage.width * 0.75, stage.y + stage.height * 0.6);
    await expect(juggle(page)).toHaveAttribute("data-state", "playing");
    await page.setViewportSize({ width: 844, height: 390 });
    await expect
      .poll(() => page.getByTestId("arcade-stage").locator("canvas").evaluate((c: HTMLCanvasElement) => c.width > c.height))
      .toBe(true);
    expect(await distinctColors(page, "arcade-stage")).toBeGreaterThan(20);
  });
});
