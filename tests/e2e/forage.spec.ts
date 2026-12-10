import type { Locator, Page } from "@playwright/test";
import { generateForest, type Spawn } from "../../src/worlds/arcade/games/forage/forest";
import { expect, test } from "../support/fixtures";

test.describe.configure({ timeout: 150_000 });

const settle = expect.configure({ timeout: 20_000 });
const SEED = 4821;
const forest = generateForest(SEED);
const start = forest.spawns.filter((s) => s.emerge === 0);
const byDistance = (list: Spawn[]) => [...list].sort((a, b) => Math.hypot(a.x, a.z - 1.2) - Math.hypot(b.x, b.z - 1.2));
const safe = byDistance(start.filter((s) => !s.deadly));
const deadly = byDistance(start.filter((s) => s.deadly));

const game = (page: Page) => page.getByTestId("forage");

async function open(page: Page, seed = SEED) {
  await page.goto(`/arcade?game=forage&seed=${seed}`);
  await expect(game(page)).toHaveAttribute("data-phase", "title");
  await expect(game(page)).toHaveAttribute("data-seed", String(seed));
}

async function begin(page: Page, tap = false) {
  const press = (id: string) => (tap ? page.getByTestId(id).tap() : page.getByTestId(id).click());
  await press("forage-begin");
  await expect(game(page)).toHaveAttribute("data-phase", "guide");
  await press("forage-enter");
  await expect(game(page)).toHaveAttribute("data-phase", "play");
}

async function walkTo(page: Page, spawn: Spawn, tap = false) {
  const stage = (await page.getByTestId("arcade-stage").boundingBox())!;
  await expect
    .poll(
      async () => {
        if ((await game(page).getAttribute("data-phase")) === "inspect") {
          if ((await game(page).getAttribute("data-inspecting")) === String(spawn.id)) return true;
          await page.getByTestId("forage-leave").click();
          await settle(game(page)).toHaveAttribute("data-phase", "play");
          return false;
        }
        const spots: [number, number, number][] = JSON.parse((await game(page).getAttribute("data-spots")) ?? "[]");
        const spot = spots.find(([id, , y]) => id === spawn.id && y > 110 && y < stage.height - 90);
        if (spot && tap) await page.touchscreen.tap(stage.x + spot[1], stage.y + spot[2]);
        else if (spot) await page.mouse.click(stage.x + spot[1], stage.y + spot[2]);
        return false;
      },
      { timeout: 45_000, intervals: [1200] },
    )
    .toBe(true);
  await expect(game(page)).toHaveAttribute("data-inspecting", String(spawn.id));
}

async function variance(page: Page, target: Locator) {
  const png = (await target.screenshot()).toString("base64");
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0, 64, 64);
    const px = ctx.getImageData(0, 0, 64, 64).data;
    let sum = 0;
    let sq = 0;
    for (let i = 0; i < px.length; i += 4) {
      const v = (px[i] + px[i + 1] + px[i + 2]) / 3;
      sum += v;
      sq += v * v;
    }
    const n = px.length / 4;
    return sq / n - (sum / n) ** 2;
  }, png);
}

test("opens on a title over a painted forest, then shows the run's field guide", async ({ page }) => {
  await open(page);
  await expect(page.getByTestId("forage-title")).toContainText("not a real identification guide");
  expect(await variance(page, page.locator(".fg-field"))).toBeGreaterThan(150);
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("forage-guide")).toBeVisible();
  await expect(page.getByTestId("forage-species")).toHaveCount(3);
  for (const edible of forest.guide.edible) await expect(page.getByTestId("forage-guide")).toContainText(edible.name);
  for (const twin of forest.guide.twins) await expect(page.getByTestId("forage-guide")).toContainText(twin.name);
  await expect(game(page)).toHaveAttribute("data-thumbs", String(forest.guide.species.length), { timeout: 20_000 });
});

test("a seeded run picks safe mushrooms, heads home and raises the best", async ({ page }) => {
  await open(page);
  await expect(page.getByTestId("arcade-best")).toHaveText("0");
  await begin(page);

  await walkTo(page, safe[0]);
  expect(await variance(page, page.getByTestId("forage-specimen"))).toBeGreaterThan(40);
  await page.getByTestId("forage-turn").click();
  await expect(game(page)).toHaveAttribute("data-underside", "1");
  await page.getByTestId("forage-press").click();
  await expect(game(page)).toHaveAttribute("data-pressed", "1");
  await page.getByTestId("forage-pick").click();
  await settle(game(page)).toHaveAttribute("data-phase", "play");
  await expect(game(page)).toHaveAttribute("data-grams", String(safe[0].grams));
  await expect(page.getByTestId("forage-basket")).toContainText(String(safe[0].grams));

  await walkTo(page, safe[1]);
  await page.getByTestId("forage-pick").click();
  const total = safe[0].grams + safe[1].grams;
  await settle(game(page)).toHaveAttribute("data-grams", String(total));
  await expect(game(page)).toHaveAttribute("data-count", "2");

  await page.getByTestId("forage-home").click();
  await expect(page.getByTestId("forage-confirm")).toContainText(`${total} g`);
  await page.getByTestId("forage-confirm-home").click();
  await expect(game(page)).toHaveAttribute("data-end", "home");
  await expect(page.getByTestId("forage-score")).toHaveText(String(total));
  await expect(page.getByTestId("arcade-best")).toHaveText(String(total));

  await page.getByTestId("forage-retry").click();
  await expect(game(page)).toHaveAttribute("data-phase", "guide");
  await expect(game(page)).toHaveAttribute("data-seed", String(SEED));
  await expect(game(page)).toHaveAttribute("data-grams", "0");
});

test("one deadly pick loses the whole basket and shows what gave it away", async ({ page }) => {
  await open(page);
  await begin(page);
  await walkTo(page, safe[0]);
  await page.getByTestId("forage-pick").click();
  await settle(game(page)).toHaveAttribute("data-grams", String(safe[0].grams));
  const bad = deadly[0];
  await walkTo(page, bad);
  await page.getByTestId("forage-pick").click();
  await settle(game(page)).toHaveAttribute("data-end", "deadly");
  const over = page.getByTestId("forage-over");
  await expect(over).toHaveAttribute("data-reason", "deadly");
  await expect(over).toContainText(bad.species ? bad.species.name : "wasn't in your guide");
  await expect(game(page)).toHaveAttribute("data-banked", "0");
  await expect(page.getByTestId("forage-score")).toHaveText("0");
  await expect(over).toContainText(`${safe[0].grams} g picked`);
  await expect(page.getByTestId("forage-culprit").locator("img")).toHaveCount(2);
  await expect(page.getByTestId("forage-off").first()).toBeVisible();
  await expect(page.getByTestId("arcade-best")).toHaveText("0");
});

test("Esc closes the panel it is printed on and pauses instead of leaving", async ({ page }) => {
  await open(page);
  await begin(page);
  await page.keyboard.press("Escape");
  await expect(game(page)).toHaveAttribute("data-menu", "pause");
  await expect(page.getByTestId("forage-paused")).toBeVisible();
  const t = await game(page).getAttribute("data-t");
  await page.waitForTimeout(400);
  await expect(game(page)).toHaveAttribute("data-t", t!);
  await page.keyboard.press("Escape");
  await expect(game(page)).toHaveAttribute("data-menu", "");
  await page.keyboard.press("g");
  await expect(game(page)).toHaveAttribute("data-menu", "guide");
  await page.keyboard.press("Escape");
  await expect(game(page)).toHaveAttribute("data-menu", "");
  await page.keyboard.press("h");
  await expect(game(page)).toHaveAttribute("data-menu", "home");
  await page.keyboard.press("Escape");
  await expect(game(page)).toHaveAttribute("data-menu", "");

  await walkTo(page, safe[0]);
  const turn = page.getByTestId("forage-turn");
  await expect(turn).toContainText("Turn over");
  await page.keyboard.press("f");
  await expect(turn).toContainText("Turn back");
  await page.keyboard.press("f");
  await expect(turn).toContainText("Turn over");
  await expect(game(page)).toHaveAttribute("data-underside", "0");
  await expect(game(page)).toHaveAttribute("data-seen", "1");
  await page.keyboard.press("Escape");
  await settle(game(page)).toHaveAttribute("data-phase", "play");
  await expect(page).toHaveURL(/game=forage/);

  await page.getByTestId("forage-pause").click();
  await page.getByTestId("forage-abandon").click();
  await expect(game(page)).toHaveCount(0);
});

test("plays from the keyboard: walk, inspect, turn, press, leave and pick", async ({ page }) => {
  await open(page);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(game(page)).toHaveAttribute("data-phase", "play");
  const [x0] = ((await game(page).getAttribute("data-player")) ?? "").split(",").map(Number);
  await page.keyboard.down("a");
  await page.waitForTimeout(500);
  await page.keyboard.up("a");
  await expect.poll(async () => Number(((await game(page).getAttribute("data-player")) ?? "").split(",")[0])).toBeLessThan(x0 - 0.3);

  await walkTo(page, safe[0]);
  await page.keyboard.press("Escape");
  await settle(game(page)).toHaveAttribute("data-phase", "play");
  await expect(game(page)).toHaveAttribute("data-near", /\d+/);
  const near = Number(await game(page).getAttribute("data-near"));
  await page.keyboard.press("e");
  await expect(game(page)).toHaveAttribute("data-inspecting", String(near));
  await page.keyboard.press("f");
  await expect(game(page)).toHaveAttribute("data-underside", "1");
  await page.keyboard.press("Space");
  await expect(game(page)).toHaveAttribute("data-pressed", "1");
  const spawn = forest.spawns[near];
  await page.keyboard.press(spawn.deadly ? "Escape" : "Enter");
  await settle(game(page)).toHaveAttribute("data-phase", "play");
  await expect(game(page)).toHaveAttribute("data-grams", spawn.deadly ? "0" : String(spawn.grams));

  await page.keyboard.press("g");
  await expect(page.getByTestId("forage-guide")).toBeVisible();
  await page.keyboard.press("g");
  await expect(page.getByTestId("forage-guide")).toHaveCount(0);
  await page.keyboard.press("h");
  await page.keyboard.press("Enter");
  await expect(game(page)).toHaveAttribute("data-phase", "over");
});

test("every key shown on screen works, even right after clicking a button", async ({ page }) => {
  await open(page);
  await expect(page.getByTestId("forage-begin")).toContainText("Enter");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("forage-enter")).toContainText("Enter");
  await page.keyboard.press("Enter");
  await expect(game(page)).toHaveAttribute("data-phase", "play");

  await page.getByTestId("forage-guide-toggle").click();
  await expect(page.getByTestId("forage-enter")).toContainText("G");
  await page.keyboard.press("g");
  await expect(page.getByTestId("forage-guide")).toHaveCount(0);

  await walkTo(page, safe[0]);
  await page.getByTestId("forage-turn").click();
  await expect(page.getByTestId("forage-press")).toContainText("Space");
  await page.keyboard.press("Space");
  await expect(game(page)).toHaveAttribute("data-pressed", "1");
  const words = { none: "No bruise", blue: "Bruised blue", red: "Bruised red" }[safe[0].traits.bruise];
  await expect(page.getByTestId("forage-outcome")).toHaveText(words);
  await expect(page.getByTestId("forage-outcome")).toHaveAttribute("data-bruise", safe[0].traits.bruise);
  await expect(page.getByTestId("forage-leave")).toContainText("Esc");
  await page.keyboard.press("Escape");
  await settle(game(page)).toHaveAttribute("data-phase", "play");
  await walkTo(page, safe[0]);
  await expect(page.getByTestId("forage-outcome")).toHaveText(words);
  await page.getByTestId("forage-turn").click();
  await expect(page.getByTestId("forage-pick")).toContainText("Enter");
  await page.keyboard.press("Enter");
  await settle(game(page)).toHaveAttribute("data-grams", String(safe[0].grams));

  await page.getByTestId("forage-home").click();
  await expect(page.getByTestId("forage-confirm")).toContainText("Esc");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("forage-confirm")).toHaveCount(0);
  await page.getByTestId("forage-home").click();
  await expect(page.getByTestId("forage-confirm-home")).toContainText("Enter");
  await page.keyboard.press("Enter");
  await expect(game(page)).toHaveAttribute("data-end", "home");
  await expect(page.getByTestId("arcade-best")).toHaveText(String(safe[0].grams));
  await expect(page.getByTestId("forage-exit")).toHaveText("Back to arcade");
  await expect(page.getByTestId("forage-retry")).toContainText("R");
  await page.keyboard.press("r");
  await expect(game(page)).toHaveAttribute("data-phase", "guide");
  await expect(game(page)).toHaveAttribute("data-seed", String(SEED));
  await page.keyboard.press("Enter");
  await expect(game(page)).toHaveAttribute("data-phase", "play");
  await page.keyboard.press("h");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("forage-again")).toContainText("Enter");
  await page.keyboard.press("Enter");
  await expect(game(page)).toHaveAttribute("data-phase", "guide");
  await expect(game(page)).not.toHaveAttribute("data-seed", String(SEED));
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("plays with one thumb and survives a rotation", async ({ page }) => {
    await open(page);
    await expect(game(page)).toHaveAttribute("data-narrow", "1");
    await page.getByTestId("forage-begin").tap();
    await expect(page.getByTestId("forage-guide")).toBeVisible();
    await page.locator(".fg-sheet-body").evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await expect(page.getByTestId("forage-species").last()).toBeInViewport();
    await expect(page.getByTestId("forage-enter")).toBeInViewport();
    await page.getByTestId("forage-enter").tap();
    await expect(game(page)).toHaveAttribute("data-phase", "play");
    await walkTo(page, safe[0], true);
    await page.getByTestId("forage-pick").tap();
    await settle(game(page)).toHaveAttribute("data-grams", String(safe[0].grams));
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(game(page)).toHaveAttribute("data-narrow", "0");
    await expect.poll(async () => (await page.locator(".fg-field").boundingBox())?.width).toBe((await page.getByTestId("arcade-stage").boundingBox())?.width);
    expect((await page.getByTestId("arcade-stage").boundingBox())!.width).toBeGreaterThan(780);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(game(page)).toHaveAttribute("data-narrow", "1");
    expect(await variance(page, page.locator(".fg-field"))).toBeGreaterThan(150);
  });
});

test("pauses while the tab is hidden", async ({ page }) => {
  await open(page);
  await begin(page);
  const setHidden = (hidden: boolean) =>
    page.evaluate((h) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await setHidden(true);
  await expect(game(page)).toHaveAttribute("data-paused", "1");
  const t = await game(page).getAttribute("data-t");
  await page.waitForTimeout(600);
  await expect(game(page)).toHaveAttribute("data-t", t!);
  await setHidden(false);
  await expect(game(page)).toHaveAttribute("data-paused", "0");
  await expect.poll(async () => Number(await game(page).getAttribute("data-t"))).toBeGreaterThan(Number(t));
});

test("honours reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await expect(game(page)).toHaveAttribute("data-reduced", "1");
  await begin(page);
  await walkTo(page, safe[0]);
  await page.getByTestId("forage-pick").click();
  await settle(game(page)).toHaveAttribute("data-grams", String(safe[0].grams));
});

test("leaving stops the game, frees the GPU and audio, and the way home still works", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __gl: WebGLRenderingContext[]; __audio: AudioContext[]; __frames: number };
    w.__gl = [];
    w.__audio = [];
    w.__frames = 0;
    const getContext = HTMLCanvasElement.prototype.getContext as (...args: unknown[]) => unknown;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
      const ctx = getContext.apply(this, args);
      if (String(args[0]).startsWith("webgl") && ctx && new Error().stack?.includes("/games/forage/")) w.__gl.push(ctx as WebGLRenderingContext);
      return ctx;
    } as typeof HTMLCanvasElement.prototype.getContext;
    const Audio = window.AudioContext;
    window.AudioContext = class extends Audio {
      constructor(...args: ConstructorParameters<typeof AudioContext>) {
        super(...args);
        w.__audio.push(this);
      }
    };
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      const ours = new Error().stack?.includes("/games/forage/");
      return raf((t) => {
        if (ours) w.__frames++;
        cb(t);
      });
    };
  });
  await open(page);
  await begin(page);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __frames: number }).__frames)).toBeGreaterThan(3);
  await page.getByTestId("arcade-exit").click();
  await expect(game(page)).toHaveCount(0);
  await expect(page.getByTestId("arcade-stage")).toHaveCount(0);
  const state = await page.evaluate(() => {
    const w = window as unknown as { __gl: WebGLRenderingContext[]; __audio: AudioContext[]; __frames: number };
    return { gl: w.__gl.map((c) => c.isContextLost()), audio: w.__audio.map((a) => a.state), frames: w.__frames };
  });
  expect(state.gl.length).toBeGreaterThanOrEqual(2);
  expect(state.gl.every(Boolean)).toBe(true);
  expect(state.audio).toHaveLength(1);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __audio: AudioContext[] }).__audio[0].state)).toBe("closed");
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as unknown as { __frames: number }).__frames)).toBe(state.frames);
  await page.goto("/");
  await expect(page.getByTestId("name")).toBeVisible();
});
