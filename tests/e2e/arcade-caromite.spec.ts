import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";

test.describe.configure({ timeout: 90_000 });

const game = (page: Page) => page.getByTestId("caromite");
const stat = async (page: Page, key: string) => (await game(page).getAttribute(`data-${key}`)) ?? "";
const ticks = async (page: Page) => Number(await stat(page, "tick"));

async function inTicks(page: Page, n: number, what: string, done: () => Promise<boolean>) {
  const start = await ticks(page);
  let outcome = "waiting";
  await expect
    .poll(
      async () => {
        const now = await ticks(page);
        outcome = (await done()) ? "reached" : now - start > n ? `not after ${now - start} ticks` : "waiting";
        return outcome;
      },
      { timeout: 80_000 },
    )
    .not.toBe("waiting");
  expect(outcome, what).toBe("reached");
}

async function distinctColors(page: Page) {
  const shot = await game(page).screenshot();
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
    for (let i = 0; i < px.length; i += 4 * 29) colors.add(((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4));
    return colors.size;
  }, shot.toString("base64"));
}

async function at(page: Page, x: number, y: number) {
  const box = (await game(page).boundingBox())!;
  return { x: box.x + (box.width * x) / 800, y: box.y + (box.height * y) / 600 };
}

test.describe("caromite", () => {
  test("solo: a still title, the first key starts, a held click wrecks the first post, pause and restart record the run", async ({ page }) => {
    await page.goto("/arcade?solo=caromite");
    await expect(game(page)).toHaveAttribute("data-state", "ready");
    await inTicks(page, 30, "demo running", async () => (await ticks(page)) > 20);
    expect(await distinctColors(page)).toBeGreaterThan(20);
    await expect(page.getByTestId("arcade-stage").getByText(/click|press|drag|swipe|tap|WASD|move|aim/i)).toHaveCount(0);

    await page.keyboard.press("Space");
    await expect(game(page)).toHaveAttribute("data-state", "playing");
    await expect(game(page)).toHaveAttribute("data-arena", "1");
    await expect(game(page)).toHaveAttribute("data-foes", "1");
    await inTicks(page, 200, "intro over", async () => (await stat(page, "phase")) === "fight");

    const post = await at(page, 700, 300);
    await page.mouse.move(post.x, post.y);
    await page.mouse.down();
    await inTicks(page, 60, "a shell in flight", async () => Number(await stat(page, "shells")) > 0);
    await inTicks(page, 1800, "arena two", async () => (await stat(page, "arena")) === "2");
    await page.mouse.up();
    const score = Number(await stat(page, "score"));
    expect(score).toBeGreaterThanOrEqual(350);

    await page.keyboard.press("Escape");
    await expect(game(page)).toHaveAttribute("data-state", "paused");
    await expect(page.getByTestId("arcade-solo")).not.toHaveAttribute("data-exited", "true");
    await page.getByTestId("caromite-restart").click();
    await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", String(score));
    await expect(game(page)).toHaveAttribute("data-state", "playing");
    await expect(game(page)).toHaveAttribute("data-arena", "1");
    await expect(game(page)).toHaveAttribute("data-score", "0");
  });

  test("solo: driving with the keys moves the tank, sitting on your own mines ends the run in a plain game over", async ({ page }) => {
    await page.goto("/arcade?solo=caromite");
    await expect(game(page)).toHaveAttribute("data-state", "ready");
    await page.keyboard.press("KeyD");
    await inTicks(page, 200, "intro over", async () => (await stat(page, "phase")) === "fight");
    const from = await stat(page, "at");
    await page.keyboard.down("KeyS");
    await inTicks(page, 120, "moved", async () => (await stat(page, "at")) !== from);
    await page.keyboard.up("KeyS");
    await page.keyboard.down("KeyW");
    await inTicks(page, 120, "back in the post's row", async () => (await stat(page, "at")) === from);
    await page.keyboard.up("KeyW");
    for (const lives of ["2", "1", "0"]) {
      await inTicks(page, 200, "fighting", async () => (await stat(page, "phase")) === "fight");
      await page.keyboard.press("KeyE");
      await inTicks(page, 30, "mine down", async () => Number(await stat(page, "mines")) > 0);
      await inTicks(page, 60 * 6, `lives ${lives}`, async () => (await stat(page, "lives")) === lives || (await stat(page, "state")) === "over");
    }
    await expect(game(page)).toHaveAttribute("data-state", "over");
    await expect(game(page)).toHaveAttribute("data-lives", "0");
    await expect(page.getByText("Wrecked")).toBeVisible();
    await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", "0");
    await page.getByTestId("caromite-again").click();
    await expect(game(page)).toHaveAttribute("data-state", "playing");
    await expect(game(page)).toHaveAttribute("data-lives", "3");
  });

  test("solo: reaching a checkpoint arena offers it as a start on the title and after a run", async ({ page }) => {
    await page.goto("/arcade?solo=caromite");
    await expect(game(page)).toHaveAttribute("data-state", "ready");
    await expect(page.getByTestId("caromite-starts").getByRole("button")).toHaveCount(0);
    await page.evaluate(() => localStorage.setItem("arcade:caromite:reached", "12"));
    await page.goto("/arcade?solo=caromite");
    const starts = page.getByTestId("caromite-starts").getByRole("button");
    await expect(starts).toHaveText(["1", "6", "11"]);
    await starts.filter({ hasText: "11" }).click();
    await expect(game(page)).toHaveAttribute("data-state", "playing");
    await expect(game(page)).toHaveAttribute("data-arena", "11");
    await expect(game(page)).toHaveAttribute("data-score", "0");
    await expect(page.getByTestId("caromite-starts")).toBeHidden();
  });

  test("in the room: plays on the cabinet, Escape pauses then steps away, and nothing keeps running", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __rafFrom: Record<string, number>; __audio: AudioContext[] };
      w.__rafFrom = {};
      w.__audio = [];
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => {
        const from = new Error().stack?.match(/\/src\/worlds\/arcade\/games\/caromite\/[^\s:?)]+/)?.[0];
        if (from) w.__rafFrom[from] = (w.__rafFrom[from] ?? 0) + 1;
        return raf(cb);
      };
      const Base = window.AudioContext;
      window.AudioContext = class extends Base {
        constructor(options?: AudioContextOptions) {
          super(options);
          if (new Error().stack?.includes("/games/caromite/")) w.__audio.push(this);
        }
      };
    });
    await page.goto("/arcade?game=caromite");
    const arcade = page.getByTestId("arcade");
    await expect(arcade).toHaveAttribute("data-game", "caromite");
    await expect(game(page)).toHaveAttribute("data-state", "ready");
    await page.keyboard.press("Enter");
    await expect(game(page)).toHaveAttribute("data-state", "playing");
    await page.keyboard.press("Escape");
    await expect(game(page)).toHaveAttribute("data-state", "paused");
    await expect(arcade).toHaveAttribute("data-game", "caromite");
    await page.keyboard.press("Escape");
    await expect(arcade).toHaveAttribute("data-mode", "room");
    await expect(game(page)).toHaveCount(0);
    await page.evaluate(() => ((window as unknown as { __rafFrom: object }).__rafFrom = {}));
    await page.waitForTimeout(400);
    const after = await page.evaluate(() => {
      const w = window as unknown as { __rafFrom: object; __audio: AudioContext[] };
      return { frames: w.__rafFrom, audio: w.__audio.map((a) => a.state) };
    });
    expect(after.frames).toEqual({});
    expect(after.audio.length).toBeGreaterThan(0);
    expect(after.audio.every((s) => s === "closed")).toBe(true);
    await expect(page.getByTestId("arcade-solo")).toHaveCount(0);
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    test("twin thumbs drive and fire, and the mine button lays a mine", async ({ page }) => {
      await page.goto("/arcade?solo=caromite");
      await expect(game(page)).toHaveAttribute("data-state", "ready");
      await expect(page.getByTestId("caromite-mine")).toBeHidden();
      const box = (await game(page).boundingBox())!;
      expect(box.width).toBeLessThanOrEqual(390);
      const start = await at(page, 400, 300);
      await page.touchscreen.tap(start.x, start.y);
      await expect(game(page)).toHaveAttribute("data-state", "playing");
      await expect(page.getByTestId("caromite-mine")).toBeVisible();
      await inTicks(page, 200, "intro over", async () => (await stat(page, "phase")) === "fight");

      const touch = (type: string, id: number, x: number, y: number) =>
        page.evaluate(
          ([type, id, x, y]) => {
            const target = type === "pointerdown" ? document.querySelector("[data-testid=caromite]")! : window;
            target.dispatchEvent(new PointerEvent(type as string, { pointerId: id as number, pointerType: "touch", clientX: x as number, clientY: y as number, bubbles: true, isPrimary: id === 1 }));
          },
          [type, id, x, y] as const,
        );
      const left = await at(page, 120, 460);
      const from = await stat(page, "at");
      await touch("pointerdown", 1, left.x, left.y);
      await touch("pointermove", 1, left.x, left.y - 40);
      await inTicks(page, 120, "moved up", async () => (await stat(page, "at")) !== from);
      await touch("pointerup", 1, left.x, left.y - 40);

      const right = await at(page, 680, 460);
      await touch("pointerdown", 2, right.x, right.y);
      await touch("pointermove", 2, right.x + 40, right.y);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      await touch("pointerup", 2, right.x + 40, right.y);
      await inTicks(page, 60, "fired", async () => Number(await stat(page, "shells")) > 0);

      await page.getByTestId("caromite-mine").tap();
      await inTicks(page, 30, "mine down", async () => Number(await stat(page, "mines")) > 0);
    });
  });
});
