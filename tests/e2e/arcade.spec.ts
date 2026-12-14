import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { DEFAULT_NAME, nameEl } from "../support/site";
import { audioReleased, markWorldBus } from "../support/audio";

const games = readdirSync(resolve(__dirname, "../../src/worlds/arcade/games"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => {
    const meta = readFileSync(resolve(__dirname, "../../src/worlds/arcade/games", entry.name, "meta.ts"), "utf8");
    const built = existsSync(resolve(__dirname, "../../public/arcade-games", entry.name, "index.html"));
    return { id: entry.name, title: /title: "([^"]+)"/.exec(meta)![1], present: built || !/optional: true/.test(meta) };
  })
  .filter((g) => g.present);
const exactly = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");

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

type Oddities = {
  claw: { phase: string; credits: number; won: number; x: number; z: number; prizes: number[][] };
  tilts: Record<string, number>;
  spins: Record<string, number>;
  loose: { item: string; y: number }[];
  jugs: { id: string; spilling: boolean; at: number[] }[];
  glitching: boolean;
};

type Probe = {
  stand(key: string, distance: number, side?: number): void;
  face(key: string): void;
  walk(x: number, z: number): void;
  press(code: string, down: boolean): void;
  feet(): number[];
  thrown(): number;
  aim(part: string): void;
  oddities(): Oddities;
  dock(): { ride: string; pod: number; swing: number; locked: boolean; seat: number[] };
  standDock(distance: number): void;
  standFoot(): void;
  places(): { key: string }[];
};

type Handed = { edge: string; offset: number[]; yaw: number; pitch: number; velocity: number[]; phase?: string; t?: number };

function recordHandoffs(page: Page) {
  return page.addInitScript(() => {
    const w = window as unknown as { __handed: unknown[] };
    w.__handed = [];
    const push = history.pushState.bind(history);
    history.pushState = (state, unused, url) => {
      if (state && typeof state === "object" && "handoff" in state) w.__handed.push((state as { handoff: unknown }).handoff);
      push(state, unused, url);
    };
  });
}

const handed = (page: Page) => page.evaluate(() => (window as unknown as { __handed: Handed[] }).__handed);

async function arrive(page: Page, handoff: Handed) {
  await page.goto("/");
  await page.evaluate((h) => {
    history.pushState({ handoff: h }, "", "/arcade");
    dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
  }, handoff);
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-room", "ready", { timeout: 20_000 });
}


const probe = <T,>(page: Page, fn: (p: Probe) => T) => page.evaluate(fn, undefined as never) as Promise<T>;
const call = <T,>(page: Page, fn: (p: Probe) => T) => page.evaluate(`(${fn.toString()})(window.__arcade)`) as Promise<T>;

async function standAt(page: Page, key: string, distance: number, side = 0) {
  await page.evaluate(([k, d, s]) => (window as unknown as { __arcade: Probe }).__arcade.stand(k as string, d as number, s as number), [key, distance, side] as const);
}

const twoFrames = (page: Page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

async function center(page: Page) {
  const box = (await room(page).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const locked = (page: Page) => page.evaluate(() => !!document.pointerLockElement);

async function capture(page: Page) {
  if (await locked(page)) return;
  const c = await center(page);
  await page.mouse.click(c.x, c.y);
  await expect.poll(() => locked(page)).toBe(true);
}

async function clickRoom(page: Page, c: { x: number; y: number }) {
  await capture(page);
  await page.mouse.click(c.x, c.y);
}

async function clickAhead(page: Page) {
  const c = await center(page);
  await page.mouse.move(c.x, c.y);
  await clickRoom(page, c);
}

async function pressAt(page: Page, key: string) {
  const c = await center(page);
  await page.mouse.move(c.x, c.y);
  await expect(room(page)).toHaveAttribute("data-hover", key);
  await clickRoom(page, c);
}

const odd = (page: Page) => page.evaluate(() => (window as unknown as { __arcade: Probe }).__arcade.oddities());
const pocketCall = (page: Page, method: "give" | "hold" | "has" | "found", id: string) =>
  page.evaluate(([m, i]) => (window as unknown as { __pocket: Record<string, (id: string) => unknown> }).__pocket[m](i), [method, id] as const);

async function aimAt(page: Page, part: string) {
  const c = await center(page);
  await page.mouse.move(c.x, c.y);
  await page.waitForTimeout(300);
  for (let k = 0; k < 2; k++) {
    await page.evaluate((p) => (window as unknown as { __arcade: Probe }).__arcade.aim(p), part);
    await page.waitForTimeout(150);
  }
  return c;
}

async function dropEveryHeart(page: Page) {
  for (const left of ["2", "1", "0"]) {
    await expect(juggle(page)).toHaveAttribute("data-lives", left, { timeout: 15_000 });
    if (left === "0") break;
    await expect(juggle(page)).toHaveAttribute("data-state", "ready", { timeout: 15_000 });
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowLeft");
  }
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
    await expect(reachable.getByRole("button")).toHaveCount(0);
    const c = await center(page);
    for (const g of games) {
      await standAt(page, g.id, 1.6);
      await page.mouse.move(c.x + 1, c.y);
      await page.mouse.move(c.x, c.y);
      await expect(reachable.getByRole("button"), g.id).toHaveText([exactly(g.title)]);
    }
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
    await clickRoom(page, c);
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

  test("after Esc out of a game, the click that takes the mouse back only takes the mouse", async ({ page }) => {
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await standAt(page, "juggle", 1.6);
    const c = await center(page);
    await page.mouse.move(c.x, c.y);
    await expect(room(page)).toHaveAttribute("data-hover", "juggle");
    await clickRoom(page, c);
    await expect(arcade(page)).toHaveAttribute("data-mode", "game");
    await page.keyboard.press("Escape");
    await expect(arcade(page)).toHaveAttribute("data-mode", "room");
    await expect.poll(() => locked(page)).toBe(false);
    await page.mouse.click(c.x, c.y);
    await expect.poll(() => locked(page)).toBe(true);
    await page.waitForTimeout(400);
    await expect(arcade(page)).toHaveAttribute("data-mode", "room");
    await page.mouse.click(c.x, c.y);
    await expect(arcade(page)).toHaveAttribute("data-mode", "game");
  });

  test("a game with its own sound holds the room's shared audio until you come back", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __shared: AudioContext[] };
      w.__shared = [];
      const Base = window.AudioContext;
      window.AudioContext = class extends Base {
        constructor(options?: AudioContextOptions) {
          super(options);
          if (new Error().stack?.includes("/engine/audio/")) w.__shared.push(this);
        }
      };
    });
    const shared = () =>
      page.evaluate(() => (window as unknown as { __shared: (AudioContext & { world: GainNode })[] }).__shared.map((a) => `${a.state} ${a.world.gain.value < 0.05 ? "held" : a.world.gain.value > 0.95 ? "open" : "fading"}`));
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await standAt(page, "juggle", 1.6);
    await pressAt(page, "juggle");
    await expect(juggle(page)).toHaveAttribute("data-state", "ready");
    await expect.poll(shared).toEqual(["running held"]);
    await page.keyboard.press("Escape");
    await expect(arcade(page)).toHaveAttribute("data-mode", "room");
    await expect.poll(shared).toEqual(["running open"]);
  });

  test("the game fills the view on a dark backdrop with no cabinet around it", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("arcade:juggle:best", "3"));
    await page.goto("/arcade?game=juggle");
    await expect(juggle(page)).toHaveAttribute("data-state", "ready");
    const screen = await page.evaluate(() => (window as unknown as { __arcade: { screen(): { width: number; height: number; transform: string } } }).__arcade.screen());
    expect(screen.width / screen.height).toBeCloseTo(4 / 3, 1);
    expect(screen.transform).toMatch(/^matrix3d\(/);
    const stage = (await page.getByTestId("arcade-stage").boundingBox())!;
    const view = page.viewportSize()!;
    expect(stage.height).toBeGreaterThan(view.height * 0.9);
    expect(Math.abs(stage.x + stage.width / 2 - view.width / 2)).toBeLessThan(4);
    await expect(page.getByTestId("arcade-backdrop")).toHaveCSS("opacity", "1");
    await expect(page.getByTestId("arcade-backdrop")).toBeInViewport({ ratio: 1 });
    const pills = [page.getByTestId("arcade-exit"), page.getByTestId("arcade-best").locator("..")];
    for (const [width, height] of [[844, 390], [700, 500], [900, 300], [390, 844], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      await expect
        .poll(async () => {
          const s = (await page.getByTestId("arcade-stage").boundingBox())!;
          const clear = await Promise.all(pills.map(async (p) => {
            const b = (await p.boundingBox())!;
            return b.x + b.width <= s.x || b.x >= s.x + s.width || b.y + b.height <= s.y || b.y >= s.y + s.height;
          }));
          return clear.every(Boolean) && s.y >= 0 && s.y + s.height <= height && (s.height > height * 0.95 || s.width > width * 0.95 || s.width >= width - 280);
        }, { message: `${width}x${height}` })
        .toBe(true);
    }
    await page.mouse.click(view.width - 30, view.height - 30);
    await expect(arcade(page)).toHaveAttribute("data-mode", "room");
    await expect(juggle(page)).toHaveCount(0);
  });

  test("a framed game posts its score and steps away by message", async ({ page }) => {
    await page.addInitScript(() => ((window as unknown as { __arcadeStubFrames: number }).__arcadeStubFrames = 1));
    await page.route("**/arcade-games/stub-frame-0/index.html*", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<body style="margin:0;background:#2dd4bf"><script>
          const q = new URLSearchParams(location.search);
          document.body.dataset.reduced = q.get("reduced");
          addEventListener("keydown", (e) => {
            if (e.key === "s") parent.postMessage({ arcade: "score", score: 42 }, location.origin);
            if (e.key === "l") parent.postMessage({ arcade: "legend", open: true }, location.origin);
            if (e.key === "Escape") parent.postMessage({ arcade: "exit" }, location.origin);
          });
        </script></body>`,
      }),
    );
    await page.goto("/arcade?game=stub-frame-0");
    const frame = page.frameLocator("[data-testid=arcade-frame]");
    await expect(frame.locator("body")).toHaveAttribute("data-reduced", /[01]/);
    const legend = page.getByTestId("arcade-legend");
    await expect(legend).toHaveAttribute("data-open", "true");
    await page.getByTestId("arcade-frame").click();
    await expect(legend).toHaveAttribute("data-open", "false");
    await page.keyboard.press("l");
    await expect(legend).toHaveAttribute("data-open", "true");
    await page.keyboard.press("s");
    await expect(legend).toHaveAttribute("data-open", "false");
    await expect(page.getByTestId("arcade-best")).toHaveText("42");
    expect(await page.evaluate(() => localStorage.getItem("arcade:stub-frame-0:best"))).toBe("42");
    await page.keyboard.press("Escape");
    await expect(arcade(page)).toHaveAttribute("data-mode", "room");
    await expect(page.getByTestId("arcade-frame")).toHaveCount(0);
  });

  test("a game opens with its goal and keys on the shared legend, and the first key closes it", async ({ page }) => {
    await page.goto("/arcade?game=juggle");
    await expect(juggle(page)).toHaveAttribute("data-state", "ready");
    const legend = page.getByTestId("arcade-legend");
    await expect(legend).toHaveAttribute("data-open", "true");
    await expect(legend).toContainText("Juggle");
    await expect(legend).toContainText("Catch each ball in the hand it falls to");
    await expect(legend.getByText("ESC", { exact: true })).toBeVisible();
    await expect(legend.getByText("leave", { exact: true })).toBeVisible();
    const card = (await legend.locator(".paper").boundingBox())!;
    const stage = (await page.getByTestId("arcade-stage").boundingBox())!;
    expect(card.x).toBeGreaterThanOrEqual(stage.x);
    expect(card.x + card.width).toBeLessThanOrEqual(stage.x + stage.width);
    await page.keyboard.press("ArrowLeft");
    await expect(legend).toHaveAttribute("data-open", "false");
    await expect(legend).toHaveCSS("opacity", "0");
  });

  test("a DEV solo route runs one game alone at its cabinet size", async ({ page }) => {
    await page.goto("/arcade?solo=juggle");
    await expect(juggle(page)).toHaveAttribute("data-state", "ready");
    await expect(room(page)).toHaveCount(0);
    const stage = (await page.getByTestId("arcade-stage").boundingBox())!;
    expect(stage.width / stage.height).toBeCloseTo(4 / 3, 1);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowLeft");
    await dropEveryHeart(page);
    await expect(juggle(page)).toHaveAttribute("data-state", "over", { timeout: 15_000 });
    await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", "0");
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
    await dropEveryHeart(page);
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
    await dropEveryHeart(page);
    await expect(juggle(page)).toHaveAttribute("data-state", "over", { timeout: 15_000 });
    await expect(juggle(page)).toHaveAttribute("data-score", "0");
    await expect(juggle(page)).toHaveAttribute("data-miss", /^Left hand grabbed \d\.\d\d s early$/);
    await expect(juggle(page).getByText(/Left hand grabbed/)).toBeVisible();
    await expect(juggle(page).getByText("0 catches · 1 ball · 0 perfect · best run 0")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("arcade:juggle:best"))).toBe("0");
  });

  test("pauses with Escape and keeps the run", async ({ page }) => {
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
    await expect(table.getByRole("rowheader")).toHaveCount(games.length);
    await expect(table.getByRole("row", { name: /Juggle/ })).toContainText("0 points");
    for (const g of games.filter((g) => g.id !== "juggle"))
      await expect(table.getByRole("row").filter({ has: page.getByRole("rowheader", { name: g.title, exact: true }) })).toContainText("Not played");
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
    const board = page.getByTestId("arcade-board");
    await expect(board).toBeInViewport({ ratio: 1 });
    await expect(board.getByRole("listitem").filter({ hasText: "Juggle" })).toContainText("5 points");
    await expect(board.getByRole("listitem")).toHaveCount(games.length);
    const order = await probe(page, () => (window as unknown as { __arcade: Probe }).__arcade.places().map((p) => p.key));
    const titles = order.flatMap((id) => games.filter((g) => g.id === id).map((g) => g.title));
    await expect(board.getByRole("listitem")).toHaveText(titles.map((t) => new RegExp(`^${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`)));
    const view = page.viewportSize()!;
    await expect.poll(async () => { const b = (await page.getByTestId("arcade-board-panel").boundingBox())!; return Math.max(b.width / view.width, b.height / view.height); }).toBeGreaterThan(0.85);
    expect(await page.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>("[data-testid=arcade-board-face]")!; const d = c.getContext("2d")!.getImageData(0, Math.round(c.height * 0.15), c.width, 1).data; let top = 0; for (let i = 0; i < d.length; i += 4) top = Math.max(top, d[i] + d[i + 1]); return top; })).toBeGreaterThan(300);
    await page.keyboard.press("Escape");
    await expect(board).toHaveCount(0);
    await pressAt(page, "board");
    await page.getByTestId("arcade-board-close").click();
    await expect(board).toHaveCount(0);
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
    await markWorldBus(page, "__audio");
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
    await expect.poll(() => audioReleased(page, "__audio")).toBe(true);
    expect(after.connected).toBe(false);
    expect(after.lost).toBe(true);
  });

  test("walking through the LAUNCH door hands off to the galaxy, and Back returns to the arcade", async ({ page }) => {
    await recordHandoffs(page);
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await standAt(page, "door", 1.2);
    await page.keyboard.down("KeyW");
    await expect(page).toHaveURL(/\/galaxy$/, { timeout: 10_000 });
    await page.keyboard.up("KeyW");
    const [h] = await handed(page);
    expect(h.edge).toBe("berry-launch");
    expect(h.velocity[2]).toBeLessThan(-0.5);
    await page.goBack();
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
  });

  test("walking off the disc lands on the berry planet, and the stairs climb back up", async ({ page }) => {
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await call(page, (p) => p.walk(-7.4, 0));
    await page.waitForTimeout(2500);
    const down = await call(page, (p) => p.feet());
    expect(down[1]).toBeLessThan(-5.5);
    expect(down[1]).toBeGreaterThan(-6.6);
    await expect(page).toHaveURL(/\/arcade$/);
    await call(page, (p) => p.standFoot());
    await call(page, (p) => p.press("KeyW", true));
    await expect.poll(async () => (await call(page, (p) => p.feet()))[1], { timeout: 15_000 }).toBeGreaterThan(-0.05);
    await call(page, (p) => p.press("KeyW", false));
    const up = await call(page, (p) => p.feet());
    expect(Math.hypot(up[0], up[2])).toBeLessThan(6.4);
  });

  test("arriving from home flies down onto the berry planet at the foot of the stairs", async ({ page }) => {
    await arrive(page, { edge: "home-berry", offset: [0, 0, 0], yaw: 0, pitch: 0, velocity: [0, 0, 0] });
    await expect(room(page)).toHaveAttribute("data-phase", "land");
    await expect(room(page)).toHaveAttribute("data-phase", "walk", { timeout: 15_000 });
    const feet = await call(page, (p) => p.feet());
    expect(feet[1]).toBeLessThan(-5.5);
    expect(Math.hypot(feet[0], feet[2])).toBeGreaterThan(13);
  });

  test("the FREIGHT padlock opens for the Hatch Key in hand, then the cabinet seats you in the capsule and rides down to the vault", async ({ page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem("__locksShut")) return;
      sessionStorage.setItem("__locksShut", "1");
      localStorage.setItem("locks", JSON.stringify({ v: 1, open: [] }));
    });
    await recordHandoffs(page);
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await call(page, (p) => p.standDock(3.4));
    const c = await aimAt(page, "lock:arcade-freight");
    await expect(room(page)).toHaveAttribute("data-hover", "lock:arcade-freight");
    await page.mouse.click(c.x, c.y);
    await page.waitForTimeout(400);
    expect((await call(page, (p) => p.dock())).locked).toBe(true);
    await page.evaluate(() => (window as unknown as { __pocket: { hold(id: string): void } }).__pocket.hold("key:vault"));
    await page.mouse.click(c.x, c.y);
    await expect.poll(async () => (await call(page, (p) => p.dock())).locked, { timeout: 5_000 }).toBe(false);
    await call(page, (p) => p.standDock(3.4));
    await call(page, (p) => p.press("KeyW", true));
    await expect(room(page)).toHaveAttribute("data-phase", "ride", { timeout: 10_000 });
    await call(page, (p) => p.press("KeyW", false));
    await expect(page).toHaveURL(/\/vault$/, { timeout: 15_000 });
    const [h] = await handed(page);
    expect(h.edge).toBe("freight");
    expect(h.phase).toBe("ride");
    expect(h.offset[0]).toBeCloseTo(0, 1);
    expect(h.offset[2]).toBeCloseTo(-1.5, 1);
    expect(h.offset[1]).toBeGreaterThan(5);
    expect(h.velocity[1]).toBeLessThan(-5);
  });

  test("arriving by freight rides up into the cabinet and steps out into the room", async ({ page }) => {
    await arrive(page, { edge: "freight", offset: [0, 9.06, -1.5], yaw: 0, pitch: 0, velocity: [0, 11.2, 0], phase: "ride", t: 2.3 });
    await expect(room(page)).toHaveAttribute("data-phase", "ride");
    await expect(room(page)).toHaveAttribute("data-phase", "walk", { timeout: 10_000 });
    expect((await call(page, (p) => p.dock())).pod).toBeCloseTo(0.1, 2);
    await call(page, (p) => p.press("KeyW", true));
    await page.waitForTimeout(1200);
    await call(page, (p) => p.press("KeyW", false));
    const feet = await call(page, (p) => p.feet());
    expect(feet[1]).toBeGreaterThan(-0.1);
    expect(Math.hypot(feet[0], feet[2])).toBeLessThan(4);
  });
});

test.describe("arcade oddities", () => {
  test.describe.configure({ timeout: 120_000 });
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      Element.prototype.requestPointerLock = function () {
        return Promise.resolve();
      };
    });
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
  });

  test("rattling a coin return shakes a slug loose, and it can be picked up", async ({ page }) => {
    await standAt(page, "juggle", 0.9);
    const c = await aimAt(page, "juggle:return");
    await expect(room(page)).toHaveAttribute("data-hover", "juggle:return");
    await page.mouse.down();
    for (let k = 0; k < 6; k++) {
      await page.mouse.move(c.x, c.y + 72, { steps: 4 });
      await page.waitForTimeout(40);
      await page.mouse.move(c.x, c.y - 72, { steps: 8 });
      await page.waitForTimeout(40);
    }
    await page.mouse.up();
    await expect.poll(async () => (await odd(page)).loose.some((l) => l.item === "arcade-slug")).toBe(true);
    await page.waitForTimeout(1200);
    await aimAt(page, "loose:arcade-slug");
    await page.mouse.click(c.x, c.y);
    await expect.poll(() => pocketCall(page, "has", "arcade-slug")).toBe(true);
  });

  test("a slug held at the claw machine buys a go", async ({ page }) => {
    await pocketCall(page, "give", "arcade-slug");
    await page.evaluate(() => (window as unknown as { __arcade: Probe }).__arcade.walk(0, 2.6));
    await pocketCall(page, "hold", "arcade-slug");
    const c = await aimAt(page, "claw");
    await page.mouse.click(c.x, c.y);
    await expect.poll(async () => (await odd(page)).claw.phase, { timeout: 20_000 }).toBe("ready");
    await expect.poll(() => pocketCall(page, "found", "arcade-credit")).toBe(true);
    expect(await pocketCall(page, "has", "arcade-slug")).toBe(false);
  });

  test("the claw machine takes a coin, follows the mouse, and a drop over a prize lands it in the chute", async ({ page }) => {
    await page.evaluate(() => (window as unknown as { __arcade: Probe }).__arcade.walk(0, 2.6));
    const c = await aimAt(page, "claw");
    await page.mouse.click(c.x, c.y);
    await expect(page.getByTestId("arcade-claw")).toBeVisible();
    await expect(page.getByTestId("arcade-legend")).toHaveAttribute("data-open", "true");
    await expect.poll(async () => (await odd(page)).claw.phase).toBe("ready");
    await page.waitForTimeout(1000);
    const prize = (await odd(page)).claw.prizes[0];
    const [x, y] = await page.evaluate(([px, py, pz]) => (window as unknown as { __arcade: { screenOf(x: number, y: number, z: number): number[] } }).__arcade.screenOf(px, py, pz), prize);
    await page.mouse.move(x, y, { steps: 8 });
    await expect(page.getByTestId("arcade-legend")).toHaveAttribute("data-open", "true");
    await page.keyboard.press("ArrowLeft");
    await page.mouse.move(x + 1, y);
    await page.mouse.move(x, y);
    await expect(page.getByTestId("arcade-legend")).toHaveAttribute("data-open", "false");
    let last = "";
    await expect
      .poll(async () => {
        const { x: cx, z: cz } = (await odd(page)).claw;
        const now = `${cx.toFixed(3)} ${cz.toFixed(3)}`;
        const still = now === last;
        last = now;
        return still;
      }, { intervals: [400], timeout: 15_000 })
      .toBe(true);
    await expect(page.getByTestId("arcade-claw-tries")).toHaveAttribute("data-tries", "3");
    await page.mouse.click(x, y);
    await expect(page.getByTestId("arcade-claw-tries")).toHaveAttribute("data-tries", "2");
    await expect.poll(async () => (await odd(page)).claw.phase).not.toBe("ready");
    await expect.poll(async () => (await odd(page)).claw.won, { timeout: 25_000 }).toBeGreaterThan(0);
    await expect.poll(async () => (await odd(page)).claw.phase, { timeout: 15_000 }).toBe("ready");
    await expect(page.getByTestId("arcade-claw")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("arcade-claw")).toHaveCount(0);
    await page.waitForTimeout(1500);
    const again = await aimAt(page, "claw");
    await page.mouse.click(again.x, again.y);
    await expect(page.getByTestId("arcade-claw")).toBeVisible();
    await expect(page.getByTestId("arcade-legend")).toHaveAttribute("data-open", "false");
  });

  test("a won capsule turns you to the tray, a capsule left there never blocks the next go, and a click takes it", async ({ page }) => {
    const capsule = () => page.evaluate(() => (window as unknown as { __arcade: { partAt(p: string): number[] | null } }).__arcade.partAt("claw:capsule"));
    const claw = () => odd(page).then((o) => o.claw as Oddities["claw"] & { tray: boolean; capsule: boolean });
    await page.evaluate(() => (window as unknown as { __arcade: Probe }).__arcade.walk(0, 2.6));
    const c = await aimAt(page, "claw");
    await page.mouse.click(c.x, c.y);
    await expect.poll(async () => (await claw()).phase).toBe("ready");
    await page.waitForTimeout(1000);
    const [x, y] = await page.evaluate((p) => (window as unknown as { __arcade: { screenOf(x: number, y: number, z: number): number[] } }).__arcade.screenOf(p![0], p![1], p![2]), await capsule());
    await page.mouse.move(x, y, { steps: 8 });
    let last = "";
    await expect
      .poll(async () => {
        const { x: cx, z: cz } = await claw();
        const now = `${cx.toFixed(3)} ${cz.toFixed(3)}`;
        const still = now === last;
        last = now;
        return still;
      }, { intervals: [400], timeout: 15_000 })
      .toBe(true);
    await page.mouse.click(x, y);
    await expect.poll(async () => (await claw()).tray, { timeout: 30_000 }).toBe(true);
    await expect(page.getByTestId("arcade-claw")).toHaveCount(0, { timeout: 5000 });
    await page.mouse.move(c.x, c.y);
    await expect(room(page)).toHaveAttribute("data-hover", "claw:capsule", { timeout: 5000 });
    await aimAt(page, "claw");
    await page.mouse.click(c.x, c.y);
    await expect(page.getByTestId("arcade-claw")).toBeVisible();
    await page.waitForTimeout(2000);
    await expect(page.getByTestId("arcade-claw")).toBeVisible();
    const left = Number(await page.getByTestId("arcade-claw-tries").getAttribute("data-tries"));
    await page.mouse.click(c.x, c.y);
    await expect(page.getByTestId("arcade-claw-tries")).toHaveAttribute("data-tries", String(left - 1));
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("arcade-claw")).toHaveCount(0);
    await page.waitForTimeout(1500);
    await aimAt(page, "claw:capsule");
    await expect(room(page)).toHaveAttribute("data-hover", "claw:capsule");
    await page.mouse.click(c.x, c.y);
    await expect.poll(() => pocketCall(page, "has", "arcade-capsule")).toBe(true);
    expect((await claw()).capsule).toBe(false);
  });

  test("held arrow keys sweep the claw across the case in about a second and a half", async ({ page }) => {
    await page.evaluate(() => (window as unknown as { __arcade: Probe }).__arcade.walk(0, 2.6));
    const c = await aimAt(page, "claw");
    await page.mouse.click(c.x, c.y);
    await expect.poll(async () => (await odd(page)).claw.phase).toBe("ready");
    const start = (await odd(page)).claw.x;
    await page.keyboard.down("ArrowLeft");
    await page.waitForTimeout(1500);
    await page.keyboard.up("ArrowLeft");
    expect(Math.abs((await odd(page)).claw.x - start)).toBeGreaterThan(0.4);
  });

  test("rocking a cabinet by its side knocks the cartridge off the top", async ({ page }) => {
    await standAt(page, "jugs", 0.1, -0.95);
    const c = await aimAt(page, "jugs:side0");
    await expect(room(page)).toHaveAttribute("data-hover", "jugs:side0");
    await page.mouse.down();
    await expect(page.getByTestId("interact")).toHaveAttribute("data-grip", "1");
    await page.evaluate(([cx, cy]) => {
      const arcade = (window as unknown as { __arcade: Probe }).__arcade;
      const layer = document.querySelector<HTMLElement>("[data-testid=interact]")!;
      const hand = document.querySelector<HTMLElement>("[data-testid=crosshair]")!;
      const rock = () => {
        if (layer.dataset.grip !== "1") return;
        const [x, y] = hand.style.translate.split(" ").map(parseFloat);
        const ahead = arcade.oddities().spins.jugs >= 0 ? 70 : -70;
        window.dispatchEvent(new PointerEvent("pointermove", { pointerId: 1, pointerType: "mouse", isPrimary: true, bubbles: true, clientX: cx + x, clientY: cy + y + ahead }));
        requestAnimationFrame(rock);
      };
      requestAnimationFrame(rock);
    }, [c.x, c.y] as const);
    const fallen = async () => (await odd(page)).loose.some((l) => l.item === "arcade-cartridge" && l.y < 1);
    await expect.poll(fallen, { timeout: 60_000 }).toBe(true);
    await page.mouse.up();
  });

  test("the jug row waits, a jug lifts and throws, and the rail keeps you on the disc", async ({ page }) => {
    const row = async () => (await odd(page)).jugs.filter((j) => j.id.startsWith("jug-row")).map((j) => j.at);
    const start = await row();
    await page.waitForTimeout(6000);
    expect((await row()).every((at, k) => Math.hypot(at[0] - start[k][0], at[2] - start[k][2]) < 0.05)).toBe(true);
    await standAt(page, "jugs", 1.3, 1);
    const c = await aimAt(page, "jug-row-2");
    await expect(room(page)).toHaveAttribute("data-hover", "jug-row-2");
    await page.mouse.click(c.x, c.y);
    await expect.poll(async () => (await row())[2][1], { timeout: 10_000 }).toBeGreaterThan(start[2][1] + 0.02);
    await page.evaluate(() => (window as unknown as { __look: { move(x: number, y: number): void } }).__look.move(0, -250));
    await page.waitForTimeout(600);
    const held = (await row())[2];
    await page.mouse.click(c.x, c.y);
    await expect.poll(async () => Math.hypot(...(await row())[2].map((v, k) => v - held[k])), { timeout: 10_000 }).toBeGreaterThan(0.3);
    await page.evaluate(() => (window as unknown as { __arcade: Probe }).__arcade.walk(0, 0));
    await page.evaluate(() => (window as unknown as { __arcade: Probe }).__arcade.press("KeyW", true));
    await page.waitForTimeout(4000);
    await page.evaluate(() => (window as unknown as { __arcade: Probe }).__arcade.press("KeyW", false));
    const feet = await page.evaluate(() => (window as unknown as { __arcade: Probe }).__arcade.feet());
    expect(feet[1]).toBeGreaterThan(-0.1);
    expect(Math.hypot(feet[0], feet[2])).toBeLessThan(6.4);
  });

  test("a bootleg cartridge played at a cabinet runs to a kill screen", async ({ page }) => {
    await pocketCall(page, "give", "arcade-bootleg");
    await standAt(page, "juggle", 1.6);
    const c = await center(page);
    await page.mouse.move(c.x + 2, c.y);
    await page.mouse.move(c.x, c.y);
    await expect(room(page)).toHaveAttribute("data-hover", "juggle");
    await pocketCall(page, "hold", "arcade-bootleg");
    await page.mouse.click(c.x, c.y);
    await expect.poll(async () => (await odd(page)).glitching, { timeout: 20_000 }).toBe(true);
    await expect.poll(() => pocketCall(page, "found", "arcade-kill-screen")).toBe(true);
    expect(await pocketCall(page, "has", "arcade-bootleg")).toBe(true);
  });
});

test.describe("arcade on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("shows the stick and jump, a tap on a cabinet in reach plays, and it survives rotation", async ({ page }) => {
    await page.goto("/arcade");
    await expect(arcade(page)).toHaveAttribute("data-room", "ready");
    await expect(page.getByTestId("touch-jump")).toBeVisible();
    await standAt(page, "juggle", 1.6);
    await twoFrames(page);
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

  test("a game that lays out to any size fills the whole view, phone and ultrawide alike", async ({ page }) => {
    for (const [width, height] of [[390, 844], [2560, 1080], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await page.goto("/arcade?game=tidewarden");
      await expect(arcade(page)).toHaveAttribute("data-mode", "game");
      await expect
        .poll(async () => {
          const b = (await page.getByTestId("arcade-stage").boundingBox())!;
          return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)];
        }, { timeout: 10_000 })
        .toEqual([0, 0, width, height]);
    }
  });

  test("a game never played shows no best until there is one", async ({ page }) => {
    await page.goto("/arcade?game=juggle");
    await expect(juggle(page)).toHaveAttribute("data-state", "ready");
    await expect(page.getByTestId("arcade-exit")).toBeVisible();
    await expect(page.getByTestId("arcade-best")).toHaveCount(0);
  });

  test("a game's header stays clear of the pocket pouch", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("arcade:juggle:best", "3"));
    await page.goto("/arcade?game=juggle");
    await expect(juggle(page)).toBeVisible();
    const pouch = (await page.getByTestId("pocket-pouch").boundingBox())!;
    for (const id of ["arcade-exit", "arcade-best", "arcade-stage"]) {
      const b = (await page.getByTestId(id).boundingBox())!;
      const apart = b.x + b.width <= pouch.x || pouch.x + pouch.width <= b.x || b.y + b.height <= pouch.y || pouch.y + pouch.height <= b.y;
      expect(apart, id).toBe(true);
    }
  });
});
