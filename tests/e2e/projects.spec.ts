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

const turned = (from: number, to: number) => ((((to - from + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;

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
  await expect(root(page)).not.toContainText(/\b(click|scroll|drag|pinch|tap|wasd|press)\b/i);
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

async function labelX(page: Page, name: string) {
  return Number(await page.locator(`[data-testid=project-label-${name}][data-shown=true]`).getAttribute("data-x"));
}

test("keeps a free cursor, orbits by drag with a little coast, zooms with the wheel and turns with keys", async ({ page }) => {
  await open(page);
  await skipIntro(page);
  await settle(page);
  const start = await pose(page);
  for (const [x, y] of [[700, 420], [300, 500], [1430, 450], [720, 6]]) await page.mouse.move(x, y, { steps: 3 });
  await page.waitForTimeout(400);
  expect(turned(start.yaw, (await pose(page)).yaw)).toBeCloseTo(0, 3);
  expect((await pose(page)).pitch).toBeCloseTo(start.pitch, 3);

  const before = await labelX(page, "rankyale");
  const hooked = await pose(page);
  await page.evaluate(() => window.__look!.move(-120, 0));
  await expect.poll(async () => turned(hooked.yaw, (await pose(page)).yaw)).toBeGreaterThan(0.05);
  await settle(page);
  expect(Math.abs(before - 120 - (await labelX(page, "rankyale")))).toBeLessThan(12);

  await page.mouse.move(720, 470);
  await page.mouse.down();
  await page.mouse.move(520, 470, { steps: 4 });
  await page.mouse.up();
  const released = await pose(page);
  await expect.poll(async () => Math.abs(turned(released.yaw, (await pose(page)).yaw))).toBeGreaterThan(0.005);
  await settle(page);
  const dragged = await pose(page);
  expect(turned(start.yaw, dragged.yaw)).toBeGreaterThan(0.05);
  await expect(root(page)).toHaveAttribute("data-selected", "");

  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, -600);
  await expect.poll(async () => (await pose(page)).dist).toBeGreaterThan(dragged.dist + 0.3);
  await settle(page);
  const zoomed = await pose(page);
  await page.keyboard.down("KeyD");
  await page.waitForTimeout(600);
  await page.keyboard.up("KeyD");
  await expect.poll(async () => turned(zoomed.yaw, (await pose(page)).yaw)).toBeGreaterThan(0.02);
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
  await expect(root(page)).toHaveAttribute("data-intro", "false");
  await expect(page.getByTestId("handoff-overlay")).toHaveCount(0);
  await settle(page);
  const { yaw, dist } = await pose(page);
  expect(dist).toBeCloseTo(-0.41, 1);
  expect(turned(3.74 - 0.3, yaw)).toBeCloseTo(0, 1);
  expect(await page.evaluate(() => (history.state as { handoff?: unknown }).handoff)).toBeUndefined();
  await page.reload();
  await expect(root(page)).toHaveAttribute("data-ready", "true", { timeout: 20_000 });
  await expect(root(page)).toHaveAttribute("data-arrived", "");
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

async function labelCenter(page: Page, name: string) {
  const label = page.locator(`[data-testid="project-label-${name}"][data-shown=true]`);
  await expect(label).toHaveCount(1);
  const box = (await label.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test("a project name always opens its own project and says what it is on hover", async ({ page }) => {
  await open(page);
  await skipIntro(page);
  await settle(page);
  const { x, y } = await labelCenter(page, "rankyale");
  await page.mouse.move(x, y);
  const popup = page.getByTestId("popup-region");
  await expect(popup).toHaveText("rankyale");
  const tip = (await page.getByTestId("popup").boundingBox())!;
  expect(tip.y + tip.height <= y - 8 || tip.y >= y + 8).toBe(true);
  expect(tip.x).toBeGreaterThanOrEqual(0);
  expect(tip.x + tip.width).toBeLessThanOrEqual(1440);
  await page.mouse.click(x, y);
  await expect(card(page)).toHaveAttribute("data-repo", "rankyale");
  await expect(page).toHaveURL(/\?project=rankyale$/);
});

test("controls name themselves on hover", async ({ page }) => {
  await open(page);
  await skipIntro(page);
  await page.getByTestId("play").hover();
  await expect(page.getByTestId("popup-control")).toHaveText("Replay every commit since 2019");
  await page.getByTestId("project-list-toggle").hover();
  await expect(page.getByTestId("popup-control")).toContainText("Search and browse every project");
  const slider = page.getByRole("slider", { name: "History timeline" });
  const box = (await slider.boundingBox())!;
  await page.mouse.move(box.x + 4, box.y + box.height / 2);
  await expect(page.getByTestId("scrubber-peek")).toContainText("2019");
});

test("a star says which commit it is before you open it", async ({ page }) => {
  await page.goto("/projects?project=wiry");
  await expect(card(page)).toHaveAttribute("data-repo", "wiry");
  await settle(page);
  await page.getByTestId("project-card-close").click();
  await settle(page);
  const label = page.locator("[data-testid=project-label-wiry][data-shown=true]");
  const x = Number(await label.getAttribute("data-x"));
  const y = Number(await label.getAttribute("data-y"));
  let found = false;
  for (let r = 0; r < 90 && !found; r += 7) {
    for (let a = 0; a < 12 && !found; a++) {
      await page.mouse.move(x + r * Math.cos((a * Math.PI) / 6), y + r * Math.sin((a * Math.PI) / 6));
      found = (await page.getByTestId("popup-star").count()) > 0;
    }
  }
  expect(found).toBe(true);
  expect(data.repos.find((r) => r.name === "wiry")!.subjects).toContain(await page.getByTestId("popup-star").textContent());
});

test("keeps the selected project and commit in the address", async ({ page }) => {
  const hash = data.repos.find((r) => r.name === "wiry")!.hashes[0];
  await page.goto(`/projects?project=wiry&commit=${hash}`);
  await expect(root(page)).toHaveAttribute("data-ready", "true", { timeout: 20_000 });
  await expect(root(page)).toHaveAttribute("data-intro", "false");
  await expect(card(page)).toHaveAttribute("data-repo", "wiry");
  await expect(page.getByTestId("project-card-star")).toContainText(hash);
  await page.reload();
  await expect(card(page)).toHaveAttribute("data-repo", "wiry");
  await page.getByTestId("projects-home").click();
  await expect(page).toHaveURL(/\/$/);
  await page.goBack();
  await expect(card(page)).toHaveAttribute("data-repo", "wiry");
  await expect(root(page)).toHaveAttribute("data-intro", "false");
  await page.getByTestId("project-card-close").click();
  await expect(page).toHaveURL(/\/projects$/);
});

test("shows a project's pictures in a gallery and a lightbox", async ({ page }) => {
  await page.goto("/projects?project=blindfold-art");
  await expect(card(page)).toHaveAttribute("data-repo", "blindfold-art");
  await expect(page.getByTestId("project-gallery-thumb")).toHaveCount(7);
  await page.getByTestId("project-gallery-thumb").nth(2).click();
  await expect(page.getByTestId("project-gallery-lead").locator("img")).toHaveAttribute("src", /blindfold-art-3-t\.webp$/);
  await page.getByTestId("project-gallery-lead").click();
  const image = page.getByTestId("lightbox-image");
  await expect(image).toHaveAttribute("src", /blindfold-art-3\.webp$/);
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1600);
  await page.keyboard.press("ArrowRight");
  await expect(image).toHaveAttribute("src", /blindfold-art-4\.webp$/);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("lightbox")).toHaveCount(0);
  await expect(card(page)).toHaveAttribute("data-repo", "blindfold-art");
});

test("loads no pictures until something needs them", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (r) => r.url().includes("/project-media/") && asked.push(r.url()));
  await open(page);
  await skipIntro(page);
  await settle(page);
  expect(asked).toEqual([]);
  await page.getByTestId("project-list-toggle").click();
  await expect.poll(() => asked.length).toBeGreaterThan(0);
  expect(asked.every((u) => u.endsWith("-t.webp"))).toBe(true);
});

test("keeps the date and the camera in agreement", async ({ page }) => {
  await open(page);
  await skipIntro(page);
  await settle(page);
  const before = await pose(page);
  const slider = page.getByRole("slider", { name: "History timeline" });
  const box = (await slider.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.15, box.y + box.height / 2);
  await expect.poll(async () => Math.abs((await pose(page)).yaw - before.yaw), { timeout: 10_000 }).toBeGreaterThan(0.5);
  await page.keyboard.press("Home");
  await expect(page.getByTestId("scrubber-count")).toHaveText("0");
  await page.getByTestId("project-list-toggle").click();
  await page.getByTestId("project-item-wiry").click();
  await expect.poll(async () => Number(await root(page).getAttribute("data-time"))).toBeGreaterThan(0.95);
  await expect(page.locator("[data-testid=project-label-wiry]")).toHaveAttribute("data-shown", "true");
});

test("steps through the search results and draws honest bars", async ({ page }) => {
  await open(page);
  await skipIntro(page);
  await page.getByTestId("project-list-toggle").click();
  await page.getByTestId("project-search").fill("three.js");
  const items = page.locator("[data-testid^=project-item-]");
  const names = (await items.evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")!.slice("project-item-".length))));
  expect(names.length).toBeGreaterThan(2);
  await page.getByTestId("project-search").press("Enter");
  await expect(card(page)).toHaveAttribute("data-repo", names[0]);
  await page.getByRole("button", { name: "Next project" }).click();
  await expect(card(page)).toHaveAttribute("data-repo", names[1]);
  await page.getByRole("button", { name: "Previous project" }).click();
  await page.getByRole("button", { name: "Previous project" }).click();
  await expect(card(page)).toHaveAttribute("data-repo", names[names.length - 1]);
  await page.getByTestId("project-search").fill("");
  const widths = await page.locator("[data-testid^=project-item-]").evaluateAll((els) =>
    els.map((e) => {
      const bar = e.querySelector<HTMLElement>("[data-testid=commit-bar]")!;
      return { n: parseInt(bar.parentElement!.nextElementSibling!.textContent!, 10), w: bar.getBoundingClientRect().width };
    }),
  );
  const most = widths.reduce((a, b) => (b.n > a.n ? b : a));
  for (const { n, w } of widths) if (n / most.n > 0.05) expect(w / most.w).toBeCloseTo(n / most.n, 1);
});

test("keeps the key closed until asked, then keeps it open", async ({ page }) => {
  await open(page);
  await skipIntro(page);
  await expect(page.getByTestId("legend")).toHaveCount(0);
  await page.getByTestId("legend-toggle").click();
  await expect(page.getByTestId("legend")).toBeVisible();
  await expect(page.getByTestId("legend")).toContainText("A star is one commit");
  await page.mouse.move(720, 450);
  await page.waitForTimeout(1500);
  await expect(page.getByTestId("legend")).toBeVisible();
  await page.getByTestId("legend-toggle").click();
  await expect(page.getByTestId("legend")).toHaveCount(0);
});

test("on a phone a tap previews and a second tap opens, and the covered controls step aside", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto("/projects?project=addisongoolsbee.com");
  await expect(card(page)).toHaveAttribute("data-repo", "addisongoolsbee.com");
  const close = (await page.getByTestId("project-card-close").boundingBox())!;
  expect(close.x + close.width).toBeLessThanOrEqual(320);
  await expect(page.getByTestId("project-card-site")).toBeInViewport();
  await expect(page.getByTestId("scrubber").locator("xpath=..")).toHaveAttribute("inert");
  await expect(page.getByTestId("project-list-toggle")).toContainText("List");
  await page.getByTestId("project-card-close").tap();
  await expect(card(page)).toHaveCount(0);
  await settle(page);
  const label = page.locator("[data-testid^=project-label-][data-shown=true]").first();
  const name = (await label.getAttribute("data-testid"))!.slice("project-label-".length);
  const box = (await label.boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByTestId("popup-region")).toHaveText(name);
  await expect(card(page)).toHaveCount(0);
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect(card(page)).toHaveAttribute("data-repo", name);
  await context.close();
});

test("never leaves a hidden filter or a lost camera behind", async ({ page }) => {
  await open(page);
  await skipIntro(page);
  await settle(page);
  const home = await pose(page);
  await page.getByTestId("project-list-toggle").click();
  await page.getByTestId("project-search").fill("poke");
  await page.getByRole("button", { name: "Close project list" }).click();
  await expect(page.getByTestId("filter-chip")).toContainText("Showing 1 match for “poke”");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("filter-chip")).toHaveCount(0);
  await page.mouse.move(720, 450);
  for (let i = 0; i < 20; i++) await page.mouse.wheel(0, -400);
  await settle(page);
  expect((await pose(page)).dist).toBeLessThanOrEqual(0.67);
  await page.getByTestId("reset-view").click();
  await expect.poll(async () => Math.abs((await pose(page)).dist - home.dist)).toBeLessThan(0.05);
});

test("arrow keys step projects and Back closes the card it opened", async ({ page }) => {
  await open(page);
  await skipIntro(page);
  await page.getByTestId("project-list-toggle").click();
  await page.getByTestId("project-item-wiry").click();
  await expect(page).toHaveURL(/\?project=wiry$/);
  await expect(card(page).getByRole("heading", { name: "wiry" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(card(page)).not.toHaveAttribute("data-repo", "wiry");
  await page.keyboard.press("ArrowLeft");
  await expect(card(page)).toHaveAttribute("data-repo", "wiry");
  await page.goBack();
  await expect(card(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/projects$/);
});

test("tells a project's story without git noise and labels pictures drawn from code", async ({ page }) => {
  await page.goto("/projects?project=wiry");
  await expect(card(page)).toHaveAttribute("data-repo", "wiry");
  const story = page.getByTestId("project-card-story");
  await expect(story.locator("li")).toHaveCount(4);
  await expect(story).not.toContainText(/\b(merge|wip)\b/i);
  await expect(page.getByTestId("project-gallery-lead")).toContainText("From the code");
  await page.goto("/projects?project=computer-from-scratch");
  await expect(card(page)).toHaveAttribute("data-repo", "computer-from-scratch");
  await expect(page.getByTestId("project-card-story")).toHaveCount(0);
});

test("the card holds the view still and a click on empty sky does nothing", async ({ page }) => {
  await page.goto("/projects?project=wiry");
  await expect(card(page)).toHaveAttribute("data-repo", "wiry");
  await settle(page);
  await page.waitForTimeout(1000);
  await settle(page);
  await card(page).hover();
  const over = await pose(page);
  await page.waitForTimeout(600);
  expect((await pose(page)).yaw).toBeCloseTo(over.yaw, 3);
  let empty: [number, number] | null = null;
  for (const [x, y] of [[300, 200], [300, 650], [700, 160], [180, 400], [800, 700], [500, 450]]) {
    await page.mouse.move(x, y);
    await expect(canvas(page)).toHaveAttribute("data-aim", `${x} ${y}`);
    await settle(page);
    if ((await canvas(page).getAttribute("data-under")) === "") {
      empty = [x, y];
      break;
    }
  }
  expect(empty).not.toBeNull();
  const before = await pose(page);
  await page.mouse.click(empty![0], empty![1]);
  await page.waitForTimeout(500);
  await expect(card(page)).toHaveAttribute("data-repo", "wiry");
  await expect(root(page)).toHaveAttribute("data-selected", "wiry");
  expect((await pose(page)).yaw).toBeCloseTo(before.yaw, 2);
});

test("clicking with Folded Spacetime in hand at the missing star opens the pocket universe", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["spacetime", "chart"], found: ["spacetime", "chart"], held: "spacetime" })),
  );
  await open(page);
  await skipIntro(page);
  await expect(page.getByTestId("pocket-universe")).toHaveCount(0);
  await page.evaluate(() => (window as unknown as { __projects: { flyTo(y: number, p: number, d: number): void } }).__projects.flyTo(0.35, 0.85, 0.2));
  await page.waitForTimeout(1_500);
  await expect(page.getByTestId("pocket-universe")).toHaveCount(0);
  const box = (await canvas(page).boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.7);
  await expect(page.getByTestId("pocket-universe")).toBeVisible({ timeout: 10_000 });
});
