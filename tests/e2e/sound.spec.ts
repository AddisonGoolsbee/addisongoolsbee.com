import { test, expect } from "../support/fixtures";
import type { Page } from "@playwright/test";
import { changelog, nameEl, navButton, openHome, waitForEntrance } from "../support/site";

declare global {
  interface Window {
    __sfx: { fired: string[]; state: () => AudioContextState | null };
    __contexts: number;
  }
}

const fired = (page: Page) => page.evaluate(() => [...window.__sfx.fired]);
const clear = (page: Page) => page.evaluate(() => void (window.__sfx.fired.length = 0));
const expectFired = (page: Page, id: string) => expect.poll(() => fired(page)).toContain(id);

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    window.__contexts = 0;
    const Native = window.AudioContext;
    window.AudioContext = class extends Native {
      constructor(o?: AudioContextOptions) {
        super(o);
        window.__contexts++;
      }
    };
  });
});

test("nothing makes a sound or opens audio before the first gesture", async ({ page }) => {
  await openHome(page);
  for (const name of ["changelog", "projects"]) {
    const box = (await page.getByText(name, { exact: true }).first().boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  }
  await page.mouse.move(640, 400);
  await page.mouse.wheel(0, 200);
  await page.waitForFunction(() => window.__sfx);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__contexts)).toBe(0);
  expect(await page.evaluate(() => window.__sfx.state())).toBeNull();
  expect(await fired(page)).toEqual([]);
});

test("the first press opens one context and every nav button sounds on hover and press", async ({ page }) => {
  await openHome(page);
  await navButton(page, "changelog").click();
  await expectFired(page, "ui.press");
  await expectFired(page, "panel.open");
  expect(await page.evaluate(() => window.__sfx.state())).toBe("running");
  await expect(changelog(page)).toBeVisible();
  await page.mouse.click(10, 500);
  await expect(changelog(page)).toBeHidden();
  await clear(page);
  await navButton(page, "secrets").hover();
  await expectFired(page, "ui.hover");
  await navButton(page, "secrets").click();
  await expectFired(page, "secrets.open");
  await navButton(page, "secrets").click();
  await expectFired(page, "secrets.close");
  expect(await page.evaluate(() => window.__contexts)).toBe(1);
});

test("the High five claps through the shared layer and the name boops", async ({ page }) => {
  await openHome(page);
  await page.getByRole("button", { name: "Clap", exact: true }).click();
  await expectFired(page, "/sounds/clap.mp3");
  await nameEl(page).click();
  await expectFired(page, "name");
});

test("typing a secret ticks per key and a wrong word sighs", async ({ page }) => {
  await openHome(page);
  await page.mouse.click(10, 500);
  await clear(page);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.type("qqzx", { delay: 80 });
  await expect.poll(async () => (await fired(page)).filter((id) => id === "type.key").length).toBeGreaterThanOrEqual(2);
  await page.keyboard.press("Backspace");
  await expectFired(page, "type.erase");
  await expectFired(page, "type.wrong");
  expect(await fired(page)).not.toContain("type.right");
});

test("one mute silences everything and survives a reload", async ({ page }) => {
  await openHome(page);
  await page.mouse.click(10, 500);
  const toggle = page.getByTestId("sound-toggle");
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await clear(page);
  await navButton(page, "changelog").click();
  await expect(changelog(page)).toBeVisible();
  await page.waitForTimeout(300);
  expect(await fired(page)).toEqual([]);
  await page.reload();
  await openHome(page, "/", null);
  await page.mouse.click(10, 500);
  await expect(page.getByTestId("sound-toggle")).toHaveAttribute("aria-pressed", "true");
  await navButton(page, "changelog").click();
  await page.waitForTimeout(300);
  expect(await fired(page)).toEqual([]);
  await page.mouse.click(10, 500);
  await expect(changelog(page)).toBeHidden();
  await page.getByTestId("sound-toggle").click();
  await expectFired(page, "ui.press");
});

test("grabbing and throwing the moon sounds, and it knocks when it lands", async ({ page }) => {
  await openHome(page);
  await waitForEntrance(page);
  const moon = page.getByTestId("moon");
  await expect(moon).toHaveAttribute("data-state", "home");
  const box = (await moon.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  const cdp = await page.context().newCDPSession(page);
  const start = Date.now() / 1000;
  let n = 0;
  const hand = (type: "mousePressed" | "mouseMoved" | "mouseReleased", px: number, py: number) =>
    cdp.send("Input.dispatchMouseEvent", { type, x: px, y: py, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, timestamp: start + n++ * 0.016 });
  await hand("mousePressed", x, y);
  for (let i = 1; i <= 10; i++) await hand("mouseMoved", x + i * 15, y - i * 2);
  await expect(moon).toHaveAttribute("data-state", "held");
  await expectFired(page, "toy.grab");
  for (let i = 1; i <= 3; i++) await hand("mouseMoved", x + 150 + i * 40, y - 20 - i * 5);
  await hand("mouseReleased", x + 300, y - 40);
  await expectFired(page, "toy.throw");
  await expect.poll(() => fired(page), { timeout: 10_000 }).toContain("toy.bump");
});

test("travelling to the projects sphere swooshes, lands with a chime, and its tiles answer", async ({ page }) => {
  await openHome(page);
  await page.mouse.click(10, 500);
  await page.getByRole("link", { name: "projects", exact: true }).click();
  await expect(page).toHaveURL(/\/projects/);
  await expectFired(page, "route");
  await expect(page.getByTestId("projects")).toHaveAttribute("data-ready", "true");
  await clear(page);
  const canvas = page.getByTestId("projects-canvas");
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -120);
  await expectFired(page, "zoom.detent");
  await page.keyboard.press("r");
  await expectFired(page, "view.reset");
});

test.describe("a fresh visitor", () => {
  test.use({ access: "none" });

  test("the one speaker is a bare white glyph in the pocket corner in every place, and the way home never moves", async ({ page }) => {
    const speaker = page.getByTestId("sound-toggle");
    const box = async (id: string) => (await page.getByTestId(id).boundingBox())!;
    await openHome(page);
    await page.mouse.click(10, 500);
    const settled = (id: string) => page.getByTestId(id).evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    await settled("sound-toggle");
    const alone = await box("sound-toggle");
    expect(alone.x).toBeLessThan(30);
    expect(alone.y + alone.height).toBeGreaterThan(page.viewportSize()!.height - 40);
    await expect(speaker).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(speaker).toHaveCSS("border-top-width", "0px");
    await expect(speaker).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(speaker).toHaveCSS("filter", /drop-shadow/);
    await expect(page.getByTestId("pocket")).toHaveCount(0);
    await expect(page.getByTestId("jukebox")).toHaveCount(0);
    await page.evaluate(() => localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["lint"], found: ["lint"], held: null })));
    const spots: number[][] = [];
    for (const [path, home] of [
      ["/", null],
      ["/projects", "projects-home"],
    ] as const) {
      await page.goto(path);
      await page.keyboard.press("Shift");
      await expect(speaker).toBeVisible();
      await settled("sound-toggle");
      await settled("pocket-pouch");
      const s = await box("sound-toggle");
      const p = await box("pocket-pouch");
      expect(s.x).toBeGreaterThan(p.x + p.width - 2);
      expect(Math.abs(s.y + s.height / 2 - (p.y + p.height / 2))).toBeLessThan(4);
      spots.push([Math.round(p.x), Math.round(p.y), Math.round(s.x), Math.round(s.y)]);
      if (home) {
        const h = await box(home);
        spots.push([Math.round(h.x), Math.round(h.y)]);
      }
    }
    expect(spots[1]).toEqual(spots[0]);
    expect(spots[2]).toEqual([20, 20]);
  });
});

const autoplayRule = () => {
  let at = -Infinity;
  const grant = (e: Event) => {
    if (!e.isTrusted) return;
    if (e.type === "keydown" && (e as KeyboardEvent).key === "Escape") return;
    if (e.type === "pointerdown" && (e as PointerEvent).pointerType !== "mouse") return;
    if (e.type === "pointerup" && (e as PointerEvent).pointerType === "mouse") return;
    at = performance.now();
  };
  for (const t of ["keydown", "mousedown", "pointerdown", "pointerup", "touchend"]) window.addEventListener(t, grant, { capture: true });
  const active = () => performance.now() - at < 5000;
  Object.defineProperty(navigator, "userActivation", { value: { get isActive() { return active(); }, get hasBeenActive() { return at > -Infinity; } } });
  const Native = window.AudioContext;
  const resume = Native.prototype.resume;
  Native.prototype.resume = function (this: AudioContext) {
    return active() ? resume.call(this) : new Promise<void>(() => {});
  };
  window.AudioContext = class extends Native {
    constructor(o?: AudioContextOptions) {
      super(o);
      if (!active()) void this.suspend();
    }
  };
};

const highFive = (page: Page) => page.getByRole("button", { name: "Clap", exact: true });

for (const [device, use] of [
  ["a desktop", {}],
  ["a phone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
] as const) {
  test.describe(`under the browser's autoplay rule on ${device}`, () => {
    test.use(use);
    test.beforeEach(async ({ context }) => context.addInitScript(autoplayRule));
    const press = (page: Page) => (device === "a phone" ? highFive(page).tap() : highFive(page).click());

    test("sound is on for a fresh visitor and the first press is heard", async ({ page }) => {
      await openHome(page);
      expect(await page.evaluate(() => localStorage.getItem("sound:muted"))).toBeNull();
      expect(await page.evaluate(() => window.__sfx.state())).toBeNull();
      await press(page);
      await expect.poll(() => page.evaluate(() => window.__sfx.state())).toBe("running");
      await expectFired(page, "/sounds/clap.mp3");
      await expect(page.getByTestId("sound-toggle")).toHaveAttribute("aria-pressed", "false");
    });

    test("the visitor's choice comes back after a reload and in another place", async ({ page }) => {
      const toggle = page.getByTestId("sound-toggle");
      await openHome(page);
      await press(page);
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-pressed", "true");
      await page.reload();
      await openHome(page, "/", null);
      await clear(page);
      await press(page);
      await expect(toggle).toHaveAttribute("aria-pressed", "true");
      await page.waitForTimeout(300);
      expect(await fired(page)).toEqual([]);
      await page.goto("/projects");
      await page.keyboard.press("Shift");
      await expect(toggle).toHaveAttribute("aria-pressed", "true");
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-pressed", "false");
      await page.goto("/");
      await openHome(page, "/", null);
      await clear(page);
      await press(page);
      await expect.poll(() => page.evaluate(() => window.__sfx.state())).toBe("running");
      await expectFired(page, "/sounds/clap.mp3");
      await expect(toggle).toHaveAttribute("aria-pressed", "false");
    });
  });
}
