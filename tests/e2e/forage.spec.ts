import type { Locator, Page } from "@playwright/test";
import { generateForest, segmentDistance, type Spawn } from "../../src/worlds/arcade/games/forage/forest";
import { expect, test } from "../support/fixtures";

test.describe.configure({ timeout: 150_000 });

type Probe = {
  stand(x: number, z: number): void;
  face(id: number): void;
  basket(): void;
  look(dx: number, dy: number): void;
  screen(id: number): { x: number; y: number };
};

declare global {
  interface Window {
    __forage?: Probe;
  }
}

const settle = expect.configure({ timeout: 20_000 });
const SEED = 4821;
const forest = generateForest(SEED);
const start = forest.spawns.filter((s) => s.emerge === 0 && s.traits.substrate !== "wood");
function standFor(spawn: Spawn) {
  const d = Math.hypot(spawn.x, spawn.z - 1.2) || 1;
  return { x: spawn.x - (spawn.x / d) * 1.3, z: spawn.z - ((spawn.z - 1.2) / d) * 1.3 };
}
const clear = (x: number, z: number) =>
  forest.trees.every((t) => Math.hypot(x - t.x, z - t.z) > t.r + 0.6) &&
  forest.rocks.every((r) => Math.hypot(x - r.x, z - r.z) > r.r * 1.3 + 0.6) &&
  forest.stumps.every((t) => Math.hypot(x - t.x, z - t.z) > t.r * 1.5 + 0.6) &&
  forest.logs.every((l) => segmentDistance(l, x, z) > l.r + 0.6) &&
  Math.hypot(x - forest.jug.x, z - forest.jug.z) > 1;
const reachable = (spawn: Spawn) => {
  const p = standFor(spawn);
  return clear(p.x, p.z) && clear((p.x + spawn.x) / 2, (p.z + spawn.z) / 2);
};
const byDistance = (list: Spawn[]) => [...list].filter(reachable).sort((a, b) => Math.hypot(a.x, a.z - 1.2) - Math.hypot(b.x, b.z - 1.2));
const safe = byDistance(start.filter((s) => !s.deadly));
const deadly = byDistance(start.filter((s) => s.deadly));
const frame = (page: Page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

const game = (page: Page) => page.getByTestId("forage");

async function open(page: Page, seed = SEED) {
  await page.goto(`/arcade?game=forage&seed=${seed}`);
  await expect(game(page)).toHaveAttribute("data-phase", "guide");
  await expect(game(page)).toHaveAttribute("data-seed", String(seed));
}

const freeMouse = (page: Page) =>
  page.addInitScript(() => {
    Element.prototype.requestPointerLock = () => Promise.reject(new Error("the mouse stays free in this test"));
  });

async function begin(page: Page, tap = false) {
  const press = (id: string) => (tap ? page.getByTestId(id).tap() : page.getByTestId(id).click());
  await press("forage-enter");
  await expect(game(page)).toHaveAttribute("data-phase", "play");
}

async function centre(page: Page) {
  const box = (await page.getByTestId("arcade-stage").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x + 1, y);
  await page.mouse.move(x, y);
  return { x, y };
}

async function stand(page: Page, spawn: Spawn) {
  const { x, z } = standFor(spawn);
  await page.evaluate(([x, z, id]) => {
    window.__forage!.stand(x, z);
    window.__forage!.face(id);
  }, [x, z, spawn.id] as const);
  await frame(page);
}

async function approach(page: Page, spawn: Spawn) {
  await centre(page);
  await stand(page, spawn);
  await expect(game(page)).toHaveAttribute("data-near", String(spawn.id));
}

async function bend(page: Page, until: (p: Page) => Promise<boolean>) {
  const { x, y } = await centre(page);
  await page.mouse.down();
  for (let i = 1; i <= 150 && !(await until(page)); i++) await page.mouse.move(x, y - i * 2);
  await page.mouse.up();
}

const underside = async (page: Page) => (await game(page).getAttribute("data-underside")) === "1";
const holding = async (page: Page) => (await game(page).getAttribute("data-held")) !== "";

async function pick(page: Page, spawn: Spawn) {
  await approach(page, spawn);
  await bend(page, holding);
  await expect(game(page)).toHaveAttribute("data-held", String(spawn.id));
}

async function basket(page: Page) {
  await page.evaluate(() => window.__forage!.basket());
  await settle(game(page)).toHaveAttribute("data-over", "1");
  await page.mouse.down();
  await page.mouse.up();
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

test.beforeEach(async ({ page }) => {
  await page.mouse.move(400, 300);
});

test("opens straight on the run's field guide over a painted forest, with no controls card", async ({ page }) => {
  await open(page);
  await expect(page.getByTestId("forage-guide")).toContainText("Not a real identification guide");
  await expect(page.locator("kbd")).toHaveCount(0);
  expect(await variance(page, page.locator(".fg-field"))).toBeGreaterThan(150);
  await expect(page.getByTestId("forage-species")).toHaveCount(3);
  for (const edible of forest.guide.edible) await expect(page.getByTestId("forage-guide")).toContainText(edible.name);
  for (const twin of forest.guide.twins) await expect(page.getByTestId("forage-guide")).toContainText(twin.name);
  await expect(game(page)).toHaveAttribute("data-thumbs", String(forest.guide.species.length), { timeout: 20_000 });
});

test("pushing a mushroom over shows its underside, a click bruises it, and pushing it past the snap puts it in hand", async ({ page }) => {
  await freeMouse(page);
  await open(page);
  await begin(page);
  const s = safe[0];
  await approach(page, s);
  await expect(game(page).getByTestId("interact-label")).toHaveCSS("opacity", "0");
  await bend(page, underside);
  await expect(game(page)).toHaveAttribute("data-held", "");
  await expect(game(page)).toHaveAttribute("data-underside", "0");
  await approach(page, s);
  await page.mouse.down();
  await page.mouse.up();
  await expect(game(page)).toHaveAttribute("data-pressed", String(s.id));
  await bend(page, holding);
  await expect(game(page)).toHaveAttribute("data-held", String(s.id));
});

test("safe mushrooms go in the basket, a tossed one stays out, and heading home raises the best", async ({ page }) => {
  await freeMouse(page);
  await open(page);
  await expect(page.getByTestId("arcade-best")).toHaveText("0");
  await begin(page);
  await pick(page, safe[0]);
  await basket(page);
  await expect(game(page)).toHaveAttribute("data-grams", String(safe[0].grams));
  await expect(page.getByTestId("forage-basket")).toContainText(String(safe[0].grams));

  await pick(page, safe[1]);
  await page.evaluate(() => window.__forage!.look(0, -300));
  await expect(game(page)).toHaveAttribute("data-over", "0");
  await page.mouse.down();
  await page.mouse.up();
  await expect(game(page)).toHaveAttribute("data-held", "");
  await expect(game(page)).toHaveAttribute("data-count", "1");

  await page.getByTestId("forage-home").click();
  await expect(page.getByTestId("forage-confirm")).toContainText(`${safe[0].grams} g`);
  await page.getByTestId("forage-confirm-home").click();
  await expect(game(page)).toHaveAttribute("data-end", "home");
  await expect(page.getByTestId("forage-score")).toHaveText(String(safe[0].grams));
  await expect(page.getByTestId("arcade-best")).toHaveText(String(safe[0].grams));
  await page.getByTestId("forage-retry").click();
  await expect(game(page)).toHaveAttribute("data-phase", "guide");
  await expect(game(page)).toHaveAttribute("data-seed", String(SEED));
  await expect(game(page)).toHaveAttribute("data-grams", "0");
});

test("a deadly one in the basket ends the run, names it and shows it beside the guide's", async ({ page }) => {
  await freeMouse(page);
  await open(page);
  await begin(page);
  const bad = deadly[0];
  await pick(page, bad);
  await basket(page);
  await settle(game(page)).toHaveAttribute("data-end", "deadly");
  const over = page.getByTestId("forage-over");
  await expect(over).toHaveAttribute("data-reason", "deadly");
  await expect(over).toContainText(bad.species ? bad.species.name : "wasn't in your guide");
  await expect(page.getByTestId("forage-culprit")).toBeVisible();
  await expect(page.getByTestId("forage-score")).toHaveText("0");
});

test("walks with the keys, Esc frees the mouse then pauses, and G and H work the guide and the way home", async ({ page }) => {
  await open(page);
  await begin(page);
  const [x0] = ((await game(page).getAttribute("data-player")) ?? "").split(",").map(Number);
  await page.keyboard.down("a");
  await page.waitForTimeout(500);
  await page.keyboard.up("a");
  await expect.poll(async () => Number(((await game(page).getAttribute("data-player")) ?? "").split(",")[0])).toBeLessThan(x0 - 0.3);
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForTimeout(500);
  await page.keyboard.press("Escape");
  await expect(game(page)).toHaveAttribute("data-menu", "pause");
  await expect(page).toHaveURL(/game=forage/);
  await page.keyboard.press("Escape");
  await expect(game(page)).toHaveAttribute("data-menu", "");
  await page.keyboard.press("g");
  await expect(page.getByTestId("forage-guide")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("forage-guide")).toHaveCount(0);
  await page.keyboard.press("h");
  await expect(page.getByTestId("forage-confirm")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(game(page)).toHaveAttribute("data-phase", "over");
});

test("the water jug in the woods gets its one line", async ({ page }) => {
  await open(page);
  await begin(page);
  await expect(page.getByTestId("forage-toast")).toHaveCount(0);
  const { x, z } = forest.jug;
  await page.evaluate(([x, z]) => window.__forage!.stand(x, z), [x + 1.2, z] as const);
  await expect(page.getByTestId("forage-toast")).toHaveText("A five gallon water jug, alone in the woods. Somebody's art installation.");
  await settle(page.getByTestId("forage-toast")).toHaveCount(0);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("a thumb push snaps a mushroom free, a tap drops it in the basket, and it survives a rotation", async ({ page }) => {
    await open(page);
    await expect(game(page)).toHaveAttribute("data-narrow", "1");
    await begin(page, true);
    const s = safe[0];
    await stand(page, s);
    const at = await page.evaluate((id) => window.__forage!.screen(id), s.id);
    const touch = (type: string, x: number, y: number) =>
      page.evaluate(
        ([type, x, y]) => {
          const target = type === "pointerdown" ? document.querySelector(".fg-field")! : window;
          target.dispatchEvent(new PointerEvent(type as string, { pointerId: 9, pointerType: "touch", clientX: x as number, clientY: y as number, bubbles: true }));
        },
        [type, x, y] as const,
      );
    await touch("pointerdown", at.x, at.y);
    for (let i = 1; i <= 120 && !(await holding(page)); i++) await touch("pointermove", at.x, at.y - i * 2);
    await touch("pointerup", at.x, at.y - 240);
    await expect(game(page)).toHaveAttribute("data-held", String(s.id));
    await page.evaluate(() => window.__forage!.basket());
    await settle(game(page)).toHaveAttribute("data-over", "1");
    await touch("pointerdown", 300, 500);
    await touch("pointerup", 300, 500);
    await settle(game(page)).toHaveAttribute("data-grams", String(s.grams));
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(game(page)).toHaveAttribute("data-narrow", "0");
    await expect.poll(async () => (await page.locator(".fg-field").boundingBox())?.width).toBe((await page.getByTestId("arcade-stage").boundingBox())?.width);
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
  await freeMouse(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await expect(game(page)).toHaveAttribute("data-reduced", "1");
  await begin(page);
  await pick(page, safe[0]);
  await basket(page);
  await settle(game(page)).toHaveAttribute("data-grams", String(safe[0].grams));
});

test("leaving stops the game, frees the GPU, plays through the shared audio, and the way home still works", async ({ page }) => {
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
  await expect.poll(() => page.evaluate(() => (window as unknown as { __audio: AudioContext[] }).__audio.map((a) => a.state))).toEqual(["running"]);
  await page.evaluate(() => document.exitPointerLock());
  await page.getByTestId("arcade-exit").click();
  await expect(game(page)).toHaveCount(0);
  await expect(page.getByTestId("arcade-stage")).toHaveCount(0);
  const state = await page.evaluate(() => {
    const w = window as unknown as { __gl: WebGLRenderingContext[]; __audio: AudioContext[]; __frames: number };
    return { gl: w.__gl.map((c) => c.isContextLost()), audio: w.__audio.map((a) => a.state), frames: w.__frames };
  });
  expect(state.gl.length).toBeGreaterThanOrEqual(2);
  expect(state.gl.every(Boolean)).toBe(true);
  expect(state.audio).toEqual(["running"]);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as unknown as { __frames: number }).__frames)).toBe(state.frames);
  expect(await page.evaluate(() => "__forage" in window)).toBe(false);
  await page.goto("/");
  await expect(page.getByTestId("name")).toBeVisible();
});
