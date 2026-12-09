import type { Page } from "@playwright/test";
import { test, expect, HIGH_FIVES_BEFORE } from "../support/fixtures";
import { nameEl } from "../support/site";

const vault = (page: Page) => page.getByTestId("vault");

declare global {
  interface Window {
    __vaultGl: WebGL2RenderingContext[];
    __vaultAudio: AudioContext[];
    __counterPosts: number;
  }
}

function watchResources(page: Page) {
  return page.addInitScript(() => {
    window.__vaultGl = [];
    window.__vaultAudio = [];
    window.__counterPosts = 0;
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      const ctx = (getContext as (...a: unknown[]) => RenderingContext | null).call(this, type, ...rest);
      if (type === "webgl2" && this.dataset.testid === "vault-canvas" && ctx) window.__vaultGl.push(ctx as WebGL2RenderingContext);
      return ctx;
    } as typeof getContext;
    const Native = window.AudioContext;
    window.AudioContext = class extends Native {
      constructor(...args: ConstructorParameters<typeof AudioContext>) {
        super(...args);
        window.__vaultAudio.push(this);
      }
    };
    const fetch = window.fetch;
    window.fetch = (input, init) => {
      if (init?.method === "POST") window.__counterPosts++;
      return fetch(input, init);
    };
  });
}

async function openVault(page: Page, path = "/vault") {
  await page.goto(path);
  await expect(vault(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
}

async function landed(page: Page) {
  await expect(vault(page)).toHaveAttribute("data-phase", "walk", { timeout: 20_000 });
}

async function press(page: Page, key: string, times: number) {
  for (let i = 0; i < times; i++) await page.keyboard.press(key);
}

async function expectPainted(page: Page) {
  const shot = await page.getByTestId("vault-canvas").screenshot();
  expect(shot.byteLength).toBeGreaterThan(40_000);
}

async function solve(page: Page) {
  await page.evaluate(() => window.__vault!.enterDial());
  await expect(vault(page)).toHaveAttribute("data-phase", "dial");
  await press(page, "ArrowRight", 11);
  await press(page, "ArrowLeft", 5);
  await expect(vault(page)).toHaveAttribute("data-entered", "11");
  await press(page, "ArrowRight", 17);
  await expect(vault(page)).toHaveAttribute("data-entered", "11,6");
  await expect(vault(page)).toHaveAttribute("data-dial", "23");
  await page.keyboard.press("KeyE");
}

test.describe("vault", () => {
  test.beforeEach(async ({ page }) => {
    await watchResources(page);
  });

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    test(`falls into the antechamber and paints the room at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openVault(page);
      await expect(vault(page)).toHaveAttribute("data-phase", "fall");
      await landed(page);
      await expect(vault(page)).toHaveAttribute("data-lock", "locked");
      await expect(vault(page)).toHaveAttribute("data-area", "antechamber");
      await expectPainted(page);
      await expect(page.getByTestId("vault-home")).toBeVisible();
    });
  }

  test("a wrong combination rattles and clears the tumblers", async ({ page }) => {
    await openVault(page);
    await landed(page);
    await page.evaluate(() => window.__vault!.enterDial());
    await press(page, "ArrowRight", 4);
    await press(page, "ArrowLeft", 2);
    await press(page, "ArrowRight", 3);
    await expect(vault(page)).toHaveAttribute("data-entered", "4,2");
    await page.keyboard.press("KeyE");
    await expect(vault(page)).toHaveAttribute("data-entered", "");
    await expect(vault(page)).toHaveAttribute("data-lock", "locked");
    await page.keyboard.press("Escape");
    await expect(vault(page)).toHaveAttribute("data-phase", "walk");
  });

  test("dragging around the dial turns it detent by detent", async ({ page }) => {
    await openVault(page);
    await landed(page);
    await page.evaluate(() => window.__vault!.enterDial());
    await page.waitForTimeout(200);
    const c = await page.evaluate(() => window.__vault!.dialPoint());
    const r = 60;
    await page.mouse.move(c.x, c.y - r);
    await page.mouse.down();
    for (let k = 1; k <= 24; k++) {
      const a = -Math.PI / 2 + (k / 24) * ((95 * Math.PI) / 180);
      await page.mouse.move(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r);
    }
    await page.mouse.up();
    await expect(vault(page)).toHaveAttribute("data-dial", "10");
  });

  test("the combination from the room opens the door and the session remembers it", async ({ page }) => {
    test.setTimeout(90_000);
    await openVault(page);
    await landed(page);
    await solve(page);
    await expect(vault(page)).toHaveAttribute("data-lock", "open");
    await expect(vault(page)).toHaveAttribute("data-phase", "cutscene");
    await expect(vault(page)).toHaveAttribute("data-phase", "walk", { timeout: 60_000 });
    await page.reload();
    await expect(vault(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(vault(page)).toHaveAttribute("data-lock", "open");
  });

  test("walking through a version door opens that version and coming back lands in the archive", async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto("/vault");
    await page.evaluate(() => sessionStorage.setItem("vault:solved", "1"));
    await openVault(page);
    await landed(page);
    await page.evaluate(() => {
      const spot = window.__vault!.doorSpot("/v1_0");
      window.__vault!.teleport(spot.x, spot.z, spot.yaw);
    });
    await expect(vault(page)).toHaveAttribute("data-area", "archive");
    await page.keyboard.down("KeyW");
    await expect(page).toHaveURL(/\/v1_0$/, { timeout: 30_000 });
    await page.keyboard.up("KeyW");
    await page.goBack();
    await expect(vault(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(vault(page)).toHaveAttribute("data-area", "archive");
    await expect(vault(page)).toHaveAttribute("data-phase", "walk");
  });

  test("the pedestal reads the global high five count without adding one", async ({ page }) => {
    await openVault(page);
    await expect(vault(page)).toHaveAttribute("data-highfives", String(HIGH_FIVES_BEFORE));
    expect(await page.evaluate(() => window.__counterPosts)).toBe(0);
  });

  test("the ladder climbs out to the moon", async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto("/vault");
    await page.evaluate(() => sessionStorage.setItem("vault:solved", "1"));
    await openVault(page);
    await landed(page);
    await page.evaluate(() => {
      const spot = window.__vault!.ladderSpot();
      window.__vault!.teleport(spot.x, spot.z, spot.yaw);
    });
    await expect(vault(page)).toHaveAttribute("data-target", "ladder");
    await page.keyboard.press("KeyE");
    await expect(page).toHaveURL(/\/moon\?from=vault$/, { timeout: 30_000 });
  });

  test("home leaves nothing running", async ({ page }) => {
    await openVault(page);
    await landed(page);
    await page.keyboard.press("KeyW");
    await page.getByTestId("vault-home").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(nameEl(page)).toBeVisible();
    await expect(vault(page)).toHaveCount(0);
    const state = await page.evaluate(() => ({
      hook: "__vault" in window,
      gl: window.__vaultGl.map((g) => g.isContextLost()),
      audio: window.__vaultAudio.map((a) => a.state),
    }));
    expect(state.hook).toBe(false);
    expect(state.gl.length).toBeGreaterThan(0);
    expect(state.gl.every(Boolean)).toBe(true);
    expect(state.audio.length).toBeGreaterThan(0);
    expect(state.audio.every((s) => s === "closed")).toBe(true);
  });
});

test.describe("vault on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the stick, the interact button and the dial all work by touch", async ({ page }) => {
    await openVault(page);
    await landed(page);
    await expect(page.getByTestId("vault-stick")).toBeVisible();
    await page.evaluate(() => window.__vault!.teleport(0, -3.2, 0));
    const use = page.getByTestId("vault-interact");
    await expect(use).toHaveText("Turn the dial");
    await use.tap();
    await expect(vault(page)).toHaveAttribute("data-phase", "dial");
    await expect(use).toHaveText("Pull the wheel");
    await use.tap();
    await expect(vault(page)).toHaveAttribute("data-lock", "locked");
    await page.getByTestId("vault-back").tap();
    await expect(vault(page)).toHaveAttribute("data-phase", "walk");
  });
});
