import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { DEFAULT_NAME, nameEl } from "../support/site";
import data from "../../src/worlds/projects/data/projects.json";

const snapshot = `Up to ${new Date(`${data.generated}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}`;
const totalCommits = data.repos.reduce((n, r) => n + r.dt.length, 0).toLocaleString("en-US");

declare global {
  interface Window {
    __draws: Map<HTMLCanvasElement, number>;
    __audio: AudioContext[];
  }
}

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    const draws = new Map<HTMLCanvasElement, number>();
    Object.defineProperty(window, "__draws", { value: draws });
    const audio: AudioContext[] = [];
    Object.defineProperty(window, "__audio", { value: audio });
    const Native = window.AudioContext;
    window.AudioContext = class extends Native {
      constructor(options?: AudioContextOptions) {
        super(options);
        audio.push(this);
      }
    };
    const proto = WebGL2RenderingContext.prototype;
    for (const name of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"] as const) {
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

async function open(page: Page) {
  await page.goto("/projects");
  await expect(root(page)).toHaveAttribute("data-ready", "true", { timeout: 20_000 });
}

async function skipIntro(page: Page) {
  await page.getByTestId("skip-intro").click();
  await expect(root(page)).toHaveAttribute("data-time", "1.0000");
  await expect(root(page)).toHaveAttribute("data-intro", "false");
}

async function litPixels(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        requestAnimationFrame(() => {
          const gl = document.querySelector<HTMLCanvasElement>("[data-testid=projects-canvas]")!;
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

async function pose(page: Page) {
  const [yaw, pitch, dist] = (await canvas(page).getAttribute("data-pose"))!.split(" ").map(Number);
  return { yaw, pitch, dist };
}

async function settle(page: Page) {
  await expect(canvas(page)).toHaveAttribute("data-still", "true", { timeout: 10_000 });
}

test("opens with a replay of the history that ignites commits in order", async ({ page }) => {
  await open(page);
  await expect(root(page)).toHaveAttribute("data-intro", "true");
  const early = Number(await root(page).getAttribute("data-time"));
  await expect.poll(async () => Number(await root(page).getAttribute("data-time")), { timeout: 15_000 }).toBeGreaterThan(early + 0.2);
  await expect(root(page)).toHaveAttribute("data-intro", "false", { timeout: 20_000 });
  await expect(root(page)).toHaveAttribute("data-time", "1.0000");
  await expect(page.getByTestId("scrubber-count")).toHaveText(totalCommits);
});

test("renders a lit sphere, not a blank canvas", async ({ page }) => {
  await open(page);
  await skipIntro(page);
  await expect.poll(() => litPixels(page)).toBeGreaterThan(40);
  await expect(page.locator("[data-testid^=project-label-][data-shown=true]").first()).toBeVisible();
});

test("picks a project from the searchable list and reads its card", async ({ page }) => {
  await open(page);
  await skipIntro(page);
  await page.getByTestId("project-list-toggle").click();
  await page.getByTestId("project-search").fill("packet");
  await expect(page.locator("[data-testid^=project-item-]")).toHaveCount(1);
  await page.getByTestId("project-search").press("Enter");
  await expect(card(page)).toBeVisible();
  await expect(card(page)).toHaveAttribute("data-repo", "wiry");
  await expect(card(page).getByRole("heading", { name: "wiry" })).toBeFocused();
  await expect(card(page)).toContainText("Scapy's API on a Rust engine");
  await expect(page.getByTestId("project-card-commits")).toHaveText("306");
  await expect(card(page)).toContainText("First commit Sep 16, 2026");
  await expect(card(page).getByRole("link", { name: "View on GitHub" })).toHaveAttribute("href", "https://github.com/AddisonGoolsbee/wiry");
  await expect(root(page)).toHaveAttribute("data-selected", "wiry");
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
  await expect(root(page)).toHaveAttribute("data-selected", "");
});

test("flies to a project clicked on the sphere", async ({ page }) => {
  await open(page);
  await skipIntro(page);
  const label = page.locator("[data-testid=project-label-rankyale][data-shown=true]");
  await expect(label).toHaveCount(1);
  await settle(page);
  const x = Number(await label.getAttribute("data-x"));
  const y = Number(await label.getAttribute("data-y"));
  const before = await pose(page);
  await page.mouse.click(x, y);
  await expect(card(page)).toHaveAttribute("data-repo", "rankyale");
  await expect(card(page)).toContainText("Rank the stuff and Yale");
  await expect.poll(async () => (await pose(page)).dist, { timeout: 10_000 }).toBeGreaterThan(before.dist + 0.2);
  await expect(page.locator("[data-testid=project-label-rankyale]")).toHaveAttribute("data-active", "true");
  await page.getByTestId("project-card-close").click();
  await expect(card(page)).toHaveCount(0);
});

test("drags to look around, scrolls to fly in and drifts with keys", async ({ page }) => {
  await open(page);
  await skipIntro(page);
  await settle(page);
  const start = await pose(page);
  await page.mouse.move(720, 400);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(720 - i * 25, 400 + i * 6);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
  await page.waitForTimeout(400);
  const dragged = await pose(page);
  expect(dragged.yaw).toBeGreaterThan(start.yaw + 0.15);
  expect(dragged.pitch).toBeGreaterThan(start.pitch + 0.02);
  await page.mouse.wheel(0, -600);
  await expect.poll(async () => (await pose(page)).dist).toBeGreaterThan(dragged.dist + 0.3);
  const zoomed = await pose(page);
  await page.keyboard.down("KeyD");
  await page.waitForTimeout(600);
  await page.keyboard.up("KeyD");
  await expect.poll(async () => (await pose(page)).yaw).toBeGreaterThan(zoomed.yaw + 0.02);
});

test("replays and scrubs the timeline", async ({ page }) => {
  await open(page);
  await skipIntro(page);
  await page.getByTestId("play").click();
  await expect(root(page)).toHaveAttribute("data-playing", "true");
  await expect.poll(async () => Number(await root(page).getAttribute("data-time"))).toBeGreaterThan(0);
  await expect.poll(async () => Number(await root(page).getAttribute("data-time"))).toBeLessThan(1);
  await page.getByTestId("play").click();
  await expect(root(page)).toHaveAttribute("data-playing", "false");
  const slider = page.getByRole("slider", { name: "History timeline" });
  await slider.focus();
  await page.keyboard.press("Home");
  await expect(page.getByTestId("scrubber-count")).toHaveText("0");
  await page.keyboard.press("End");
  await expect(page.getByTestId("scrubber-date")).toHaveText(snapshot);
  const box = (await slider.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2);
  await expect
    .poll(async () => {
      const mid = Number(await root(page).getAttribute("data-time"));
      return mid > 0.3 && mid < 0.95;
    })
    .toBe(true);
  await expect(page.getByTestId("scrubber-date")).not.toHaveText(snapshot);
});

test("works on a phone with taps", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await open(page);
  await page.getByTestId("skip-intro").tap();
  await page.getByTestId("project-list-toggle").tap();
  await page.getByTestId("project-item-addisongoolsbee.com").tap();
  await expect(page.getByTestId("project-list")).toHaveCount(0);
  await expect(card(page)).toHaveAttribute("data-repo", "addisongoolsbee.com");
  await expect(card(page)).toContainText("You are here");
  const box = (await card(page).boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(844);
  expect(box.width).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(card(page)).toBeVisible();
  await page.getByTestId("project-card-close").tap();
  await expect(card(page)).toHaveCount(0);
  expect(errors).toEqual([]);
  await context.close();
});

test("respects reduced motion by showing the whole history at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await expect(root(page)).toHaveAttribute("data-intro", "false");
  await expect(root(page)).toHaveAttribute("data-time", "1.0000");
  await expect(page.getByTestId("skip-intro")).toHaveCount(0);
});

test("pauses while hidden and leaves nothing running after going home", async ({ page }) => {
  await open(page);
  await skipIntro(page);
  expect(await page.evaluate(() => window.__audio.length)).toBe(0);
  await page.getByTestId("sound").click();
  await expect(page.getByTestId("sound")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("play").click();
  await expect.poll(() => page.evaluate(() => window.__audio.map((a) => a.state).join())).toBe("running");
  const counted = () => page.evaluate(() => window.__draws.get(document.querySelector("[data-testid=projects-canvas]")!) ?? 0);
  await expect.poll(counted).toBeGreaterThan(0);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(100);
  const paused = await counted();
  await page.waitForTimeout(500);
  expect(await counted()).toBe(paused);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(counted).toBeGreaterThan(paused);

  await page.evaluate(() => {
    (window as unknown as { __sphere: HTMLCanvasElement }).__sphere = document.querySelector("[data-testid=projects-canvas]")!;
  });
  await page.getByTestId("projects-home").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
  await expect(root(page)).toHaveCount(0);
  const after = await page.evaluate(() => {
    const sphere = (window as unknown as { __sphere: HTMLCanvasElement }).__sphere;
    return { draws: window.__draws.get(sphere), lost: sphere.getContext("webgl2")!.isContextLost(), attached: sphere.isConnected };
  });
  await page.waitForTimeout(500);
  const later = await page.evaluate(() => window.__draws.get((window as unknown as { __sphere: HTMLCanvasElement }).__sphere));
  expect(after.lost).toBe(true);
  expect(await page.evaluate(() => window.__audio.map((a) => a.state).join())).toBe("closed");
  expect(after.attached).toBe(false);
  expect(later).toBe(after.draws);
});
