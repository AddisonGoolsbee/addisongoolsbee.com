import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { DEFAULT_NAME, nameEl } from "../support/site";
import data from "../../src/worlds/projects/data/projects.json";

type Tile = { x: number; y: number; size: number; front: boolean };

declare global {
  interface Window {
    __draws: Map<HTMLCanvasElement, number>;
    __projects?: { flyTo(yaw: number, pitch: number): void; tile(repo: number): Tile; draw(): void };
  }
}

const lastCommit = data.repos.map((r) => r.base + r.dt.reduce((a, b) => a + b, 0));
const newest = lastCommit.indexOf(Math.max(...lastCommit));
const indexOf = (name: string) => data.repos.findIndex((r) => r.name === name);

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    const draws = new Map<HTMLCanvasElement, number>();
    Object.defineProperty(window, "__draws", { value: draws });
    const proto = WebGL2RenderingContext.prototype;
    for (const name of ["drawArrays", "drawElements"] as const) {
      const original = proto[name] as (...args: unknown[]) => void;
      (proto as unknown as Record<string, unknown>)[name] = function (this: WebGL2RenderingContext, ...args: unknown[]) {
        const canvas = this.canvas as HTMLCanvasElement;
        draws.set(canvas, (draws.get(canvas) ?? 0) + 1);
        return original.apply(this, args);
      };
    }
  });
});

const root = (page: Page) => page.getByTestId("projects");
const canvas = (page: Page) => page.getByTestId("projects-canvas");
const card = (page: Page) => page.getByTestId("project-card");

async function open(page: Page, path = "/projects") {
  await page.goto(path);
  await expect(root(page)).toHaveAttribute("data-ready", "true", { timeout: 20_000 });
}

async function settle(page: Page) {
  await expect(canvas(page)).toHaveAttribute("data-still", "true", { timeout: 15_000 });
}

async function pose(page: Page) {
  const [yaw, pitch, fov] = (await canvas(page).getAttribute("data-pose"))!.split(" ").map(Number);
  return { yaw, pitch, fov };
}

const tile = (page: Page, repo: number) => page.evaluate((i) => window.__projects!.tile(i), repo);

const turned = (from: number, to: number) => ((((to - from + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;

async function litPixels(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        requestAnimationFrame(() => {
          const gl = document.querySelector<HTMLCanvasElement>("[data-testid=projects-canvas]")!;
          window.__projects!.draw();
          const probe = document.createElement("canvas");
          probe.width = 160;
          probe.height = 100;
          const ctx = probe.getContext("2d")!;
          ctx.drawImage(gl, 0, 0, probe.width, probe.height);
          const { data } = ctx.getImageData(0, 0, probe.width, probe.height);
          let lit = 0;
          for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] > 150) lit++;
          resolve(lit);
        });
      }),
  );
}

test("opens inside a sphere of project pictures with the newest in front", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await open(page);
  await settle(page);
  await expect(page.getByTestId("projects-totals")).toContainText(`${data.repos.length} projects`);
  await expect.poll(() => litPixels(page)).toBeGreaterThan(1500);
  await expect.poll(async () => Number(await canvas(page).getAttribute("data-loaded"))).toBeGreaterThan(4);
  const front = await tile(page, newest);
  const box = (await canvas(page).boundingBox())!;
  expect(front.front).toBe(true);
  expect(Math.abs(front.x - box.width / 2)).toBeLessThan(box.width * 0.08);
  expect(Math.abs(front.y - box.height / 2)).toBeLessThan(box.height * 0.08);
  await expect(root(page)).not.toContainText(/\b(click|scroll|drag|pinch|tap|wasd|press)\b/i);
  expect(errors).toEqual([]);
});

test("hover names a picture and a click opens its project, Back returns to the sphere", async ({ page }) => {
  await open(page);
  await settle(page);
  const t = await tile(page, newest);
  await page.mouse.move(t.x, t.y);
  await expect(page.getByTestId("popup-tile")).toContainText(data.repos[newest].name);
  await expect(canvas(page)).toHaveAttribute("data-hovered", data.repos[newest].name);
  await page.mouse.click(t.x, t.y);
  await expect(card(page)).toHaveAttribute("data-repo", data.repos[newest].name);
  await expect(page).toHaveURL(new RegExp(`project=${encodeURIComponent(data.repos[newest].name)}`));
  await expect(card(page).getByRole("link", { name: "View on GitHub" })).toHaveAttribute("href", data.repos[newest].url);
  await expect.poll(async () => (await tile(page, newest)).size).toBeGreaterThan(t.size * 1.3);
  await page.getByTestId("project-card-close").click();
  await expect(card(page)).toHaveCount(0);
  await expect(root(page)).toHaveAttribute("data-selected", "");
  await expect(page).not.toHaveURL(/project=/);
});

test("keeps a free cursor, orbits by drag with a little coast, zooms with the wheel and turns with keys", async ({ page }) => {
  await open(page);
  await settle(page);
  const start = await pose(page);
  for (const [x, y] of [[700, 420], [300, 500], [1200, 450], [720, 6]]) await page.mouse.move(x, y, { steps: 3 });
  expect(turned(start.yaw, (await pose(page)).yaw)).toBeCloseTo(0, 3);
  expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();

  const before = await tile(page, newest);
  await page.mouse.move(640, 400);
  await page.mouse.down();
  await page.mouse.move(540, 400, { steps: 5 });
  await expect.poll(async () => Math.abs((await tile(page, newest)).x - (before.x - 100))).toBeLessThan(14);
  await page.mouse.move(400, 400, { steps: 12 });
  await page.mouse.up();
  const released = await pose(page);
  await expect.poll(async () => Math.abs(turned(released.yaw, (await pose(page)).yaw))).toBeGreaterThan(0.003);
  await settle(page);
  await expect(root(page)).toHaveAttribute("data-selected", "");

  const dragged = await pose(page);
  await page.mouse.wheel(0, -500);
  await expect.poll(async () => (await pose(page)).fov).toBeLessThan(dragged.fov - 5);
  await settle(page);
  const zoomed = await pose(page);
  await page.keyboard.down("KeyD");
  await expect.poll(async () => turned(zoomed.yaw, (await pose(page)).yaw)).toBeGreaterThan(0.02);
  await page.keyboard.up("KeyD");
});

test("picks a project from the searchable list and deep links to it", async ({ page }) => {
  await open(page);
  await page.getByTestId("project-list-toggle").click();
  await page.getByTestId("project-search").fill("packet");
  await expect(page.locator("[data-testid^=project-item-]")).toHaveCount(1);
  await page.getByTestId("project-search").press("Enter");
  await expect(card(page)).toHaveAttribute("data-repo", "wiry");
  await expect(card(page)).toContainText("Scapy's API on a Rust engine");
  await settle(page);
  const t = await tile(page, indexOf("wiry"));
  expect(t.front).toBe(true);
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);

  await open(page, "/projects?project=moonlet");
  await expect(card(page)).toHaveAttribute("data-repo", "moonlet");
});

test("shows every public project including this week's", async ({ page }) => {
  await open(page);
  await settle(page);
  const names = data.repos.map((r) => r.name);
  for (const recent of ["moonlet", "mouthpiece", "nod", "keepalive", "mcp-lazy", "herdr-mods"]) expect(names).toContain(recent);
  for (let i = 0; i < data.repos.length; i++) expect((await tile(page, i)).size).toBeGreaterThan(0);
});

test("loads only the pictures in view and swaps in a sharper one when a picture opens", async ({ page }) => {
  const requested: string[] = [];
  page.on("request", (r) => r.url().includes("/project-media/") && requested.push(new URL(r.url()).pathname));
  await open(page);
  await settle(page);
  await expect.poll(() => requested.length).toBeGreaterThan(3);
  expect(requested.length).toBeLessThan(data.repos.length);
  expect(requested.every((p) => p.endsWith("-t.webp"))).toBe(true);
  const site = data.repos[indexOf("addisongoolsbee.com")].images!.find((p) => !("kind" in p) || p.kind !== "code")!;
  await page.getByTestId("project-list-toggle").click();
  await page.getByTestId("project-item-addisongoolsbee.com").click();
  await expect.poll(() => requested).toContain(`/project-media/${site.file}.webp`);
});

test("works on a phone with taps", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);
  await settle(page);
  const t = await tile(page, newest);
  await page.touchscreen.tap(t.x, t.y);
  await expect(card(page)).toHaveAttribute("data-repo", data.repos[newest].name);
  const box = (await card(page).boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(844);
  expect(box.width).toBeLessThanOrEqual(390);
  await page.getByTestId("project-card-close").tap();
  await expect(card(page)).toHaveCount(0);
  expect(errors).toEqual([]);
  await context.close();
});

test("flies in through the ring planet's surface from the galaxy, then lets the frozen frame go", async ({ page }) => {
  await page.goto("/");
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
  await page.evaluate(async () => {
    const { leave } = await import("/src/engine/handoff.ts" as string);
    const shot = document.body.appendChild(document.createElement("canvas"));
    const go = (route: string, o: { state: object }) => {
      const state = { ...o.state, _depth: ((history.state as { _depth?: number } | null)?._depth ?? 0) + 1 };
      history.pushState(state, "", route);
      dispatchEvent(new PopStateEvent("popstate", { state }));
    };
    leave(go, "/projects", { edge: "ring", offset: [0, 0, 0.5], yaw: 0.3, pitch: 0.1, velocity: [0, 0, -6] }, shot);
    shot.remove();
  });
  await expect(root(page)).toHaveAttribute("data-arrived", "ring");
  await expect(page.getByTestId("handoff-overlay")).toHaveCount(0);
  await settle(page);
  const { yaw, pitch } = await pose(page);
  expect(turned(Math.PI - 0.3, yaw)).toBeCloseTo(0, 1);
  expect(pitch).toBeCloseTo(0, 1);
  expect(await page.evaluate(() => (history.state as { handoff?: unknown }).handoff)).toBeUndefined();
  await page.reload();
  await expect(root(page)).toHaveAttribute("data-ready", "true", { timeout: 20_000 });
  await expect(root(page)).toHaveAttribute("data-arrived", "");
});

test("respects reduced motion by showing every picture at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await settle(page);
  expect((await tile(page, newest)).size).toBeGreaterThan(20);
});

test("draws nothing while still or hidden and leaves nothing running after going home", async ({ page }) => {
  await open(page);
  await settle(page);
  const counted = () => page.evaluate(() => window.__draws.get(document.querySelector("[data-testid=projects-canvas]")!) ?? 0);
  await expect.poll(counted).toBeGreaterThan(0);
  const idle = await counted();
  await page.waitForTimeout(400);
  expect(await counted()).toBe(idle);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.keyboard.down("KeyD");
  await page.waitForTimeout(300);
  await page.keyboard.up("KeyD");
  expect(await counted()).toBe(idle);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
    document.dispatchEvent(new Event("visibilitychange"));
  });

  await page.evaluate(() => {
    (window as unknown as { __sphere: HTMLCanvasElement }).__sphere = document.querySelector("[data-testid=projects-canvas]")!;
  });
  await page.getByTestId("projects-home").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
  await expect(root(page)).toHaveCount(0);
  const after = await page.evaluate(() => {
    const sphere = (window as unknown as { __sphere: HTMLCanvasElement }).__sphere;
    return { draws: window.__draws.get(sphere), attached: sphere.isConnected };
  });
  expect(after.attached).toBe(false);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __sphere: HTMLCanvasElement }).__sphere.getContext("webgl2")!.isContextLost()), { timeout: 5_000 })
    .toBe(true);
  expect(await page.evaluate(() => window.__draws.get((window as unknown as { __sphere: HTMLCanvasElement }).__sphere))).toBe(after.draws);
});

test("clicking with Folded Spacetime in hand at the missing star opens the pocket universe", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["spacetime", "chart"], found: ["spacetime", "chart"], held: "spacetime" })),
  );
  await open(page);
  await settle(page);
  await expect(page.getByTestId("pocket-universe")).toHaveCount(0);
  await page.evaluate(() => window.__projects!.flyTo(0.35, 0.85));
  await settle(page);
  await expect(page.getByTestId("pocket-universe")).toHaveCount(0);
  const box = (await canvas(page).boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await expect(page.getByTestId("pocket-universe")).toBeVisible({ timeout: 10_000 });
});
