import { test, expect } from "../support/fixtures";
import { DEFAULT_NAME, nameEl } from "../support/site";
import type { Page } from "@playwright/test";

const world = (page: Page) => page.getByTestId("moon-world");
const stat = (page: Page, key: string) => world(page).getAttribute(`data-${key}`);
const num = async (page: Page, key: string) => Number(await stat(page, key));
const position = async (page: Page) => (await stat(page, "pos"))!.split(" ").map(Number);

type Spot = "rock" | "jug" | "pad" | "dust" | "sling" | "landing";

async function openMoon(page: Page, path = "/moon") {
  await page.goto(path);
  await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
}

async function play(page: Page) {
  await openMoon(page);
  await page.keyboard.press("KeyA");
  await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
  await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 20_000 });
}

async function standAt(page: Page, spot: Spot) {
  await page.goto("/");
  await page.evaluate(async (spot) => {
    const [t, v] = await Promise.all(["/src/worlds/moon/terrain.ts", "/src/worlds/moon/vec.ts"].map((path) => import(path)));
    const R = t.RADIUS;
    const face = (from: number[], to: number[], pitch: number) =>
      sessionStorage.setItem("moon:here", JSON.stringify([...v.scale(from, R), ...v.headingTowards(from, to), pitch, 0]));
    if (spot === "rock") {
      const rock = v.surfacePoint(t.SPAWN, v.rotateAround(t.SPAWN_HEADING, t.SPAWN, -0.35), 4 / R);
      face(v.surfacePoint(rock, v.headingTowards(rock, t.SPAWN), 2.4 / R), rock, -0.5);
    } else if (spot === "jug") {
      const up = v.normalize(t.HENGE);
      const jug = v.surfacePoint(t.HENGE, v.anyPerpendicular(up), 4.4 / R);
      face(v.surfacePoint(jug, v.headingTowards(jug, up), -2.2 / R), jug, -0.35);
    } else if (spot === "pad") {
      const pad = v.normalize(t.PAD);
      face(v.surfacePoint(pad, v.headingTowards(pad, t.SPAWN), 0.3 / R), t.SPAWN, 0);
    } else if (spot === "sling") {
      const s = v.normalize(t.SLING);
      face(v.surfacePoint(s, v.headingTowards(s, t.SPAWN), 2.5 / R), s, -0.2);
    } else if (spot === "dust") {
      const dust = v.normalize(t.DUST);
      face(v.surfacePoint(dust, v.headingTowards(dust, t.SPAWN), 1.5 / R), dust, -0.9);
    } else face(t.SPAWN, v.surfacePoint(t.SPAWN, t.SPAWN_HEADING, 0.1), 0);
  }, spot);
  await openMoon(page);
  await expect(world(page)).toHaveAttribute("data-mode", "play");
}

async function flyUp(page: Page) {
  await standAt(page, "sling");
  await page.keyboard.down("KeyW");
  await expect(world(page)).toHaveAttribute("data-mode", "sky", { timeout: 10_000 });
  await page.keyboard.up("KeyW");
  await expect(world(page)).toHaveAttribute("data-sky", "sprig", { timeout: 10_000 });
  await expect(world(page)).toHaveAttribute("data-sky-grounded", "true", { timeout: 10_000 });
}

const sky = (page: Page) => ({
  near: (item: string) => page.evaluate((i) => (window as unknown as { __moonSky: { near(i: string): void } }).__moonSky.near(i), item),
  pad: (id: string) => page.evaluate((i) => (window as unknown as { __moonSky: { pad(i: string): void } }).__moonSky.pad(i), id),
});

async function dragLook(page: Page, dx: number, dy: number) {
  const box = (await page.getByTestId("moon-canvas").boundingBox())!;
  const x = box.width / 2;
  const y = box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(x + 8 + (dx * i) / 12, y + 8 + (dy * i) / 12);
  await page.mouse.up();
}

function distinctColors(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) =>
        requestAnimationFrame(() => {
          const source = document.querySelector<HTMLCanvasElement>("[data-testid=moon-canvas]")!;
          const probe = document.createElement("canvas");
          probe.width = 64;
          probe.height = 40;
          const ctx = probe.getContext("2d")!;
          ctx.drawImage(source, 0, 0, 64, 40);
          const data = ctx.getImageData(0, 0, 64, 40).data;
          const seen = new Set<number>();
          for (let i = 0; i < data.length; i += 4) seen.add(((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4));
          resolve(seen.size);
        }),
      ),
  );
}

const touchStick = (page: Page, type: "pointerdown" | "pointermove" | "pointerup", x: number, y: number) =>
  page.evaluate(
    ([type, x, y]) => {
      const event = new PointerEvent(type as string, { pointerId: 7, pointerType: "touch", clientX: x as number, clientY: y as number, bubbles: true });
      (type === "pointerdown" ? document.querySelector("[data-testid=moon-world]")! : window).dispatchEvent(event);
    },
    [type, x, y],
  );

test.describe("the moon", () => {
  test.slow();

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    test(`loads and draws the moon at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openMoon(page);
      await expect(page.getByTestId("moon-home")).toBeVisible();
      await expect.poll(() => distinctColors(page), { timeout: 15_000 }).toBeGreaterThan(12);
      await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
      await expect.poll(() => distinctColors(page)).toBeGreaterThan(12);
      await expect(page).toHaveTitle(/moon/i);
    });
  }

  test("walking moves you across the surface and leaves footprints", async ({ page }) => {
    await play(page);
    await page.keyboard.down("KeyW");
    await expect.poll(() => num(page, "walked"), { timeout: 15_000 }).toBeGreaterThan(2);
    await page.keyboard.up("KeyW");
    expect(await num(page, "prints")).toBeGreaterThan(0);
    await expect(world(page)).toHaveAttribute("data-grounded", "true");
  });

  test("space jumps in low gravity and lands again", async ({ page }) => {
    await play(page);
    await page.keyboard.down("Space");
    await expect(world(page)).toHaveAttribute("data-grounded", "false");
    expect(await num(page, "jumps")).toBe(1);
    await page.keyboard.up("Space");
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 15_000 });
  });

  test("moving the mouse looks with no click, and clicking empty sky does nothing", async ({ page }) => {
    await play(page);
    await page.mouse.move(720, 420);
    const before = await stat(page, "look");
    await page.mouse.move(840, 400, { steps: 8 });
    await expect.poll(() => stat(page, "look")).not.toBe(before);
    await expect(world(page)).toHaveAttribute("data-aim", "cursor");
    await page.waitForTimeout(500);
    const settled = await stat(page, "look");
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(600);
    expect(await stat(page, "look")).toBe(settled);
    await expect(world(page)).toHaveAttribute("data-flag", "held");
    expect(await num(page, "kicks")).toBe(0);
  });

  test("the cursor near the edge keeps turning, and leaving the window stops it", async ({ page }) => {
    await play(page);
    await page.mouse.move(720, 450);
    await page.mouse.move(1420, 450, { steps: 10 });
    const a = await stat(page, "look");
    await page.waitForTimeout(500);
    const b = await stat(page, "look");
    expect(b).not.toBe(a);
    await page.evaluate(() => document.dispatchEvent(new MouseEvent("mouseout", { relatedTarget: null, bubbles: true })));
    await expect(world(page)).toHaveAttribute("data-aim", "center");
    await page.waitForTimeout(500);
    const c = await stat(page, "look");
    await page.waitForTimeout(500);
    expect(await stat(page, "look")).toBe(c);
  });

  test("after clicking Sound, Space still jumps and M toggles the sound", async ({ page }) => {
    await play(page);
    const mute = page.getByTestId("moon-mute");
    await mute.click();
    await expect(mute).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Space");
    await expect.poll(() => num(page, "jumps")).toBe(1);
    await expect(mute).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("KeyM");
    await expect(mute).toHaveAttribute("aria-pressed", "false");
  });

  test("E does nothing at the horizon, plants the flag where you look, and the log fills in", async ({ page }) => {
    await play(page);
    await expect(page.getByTestId("moon-goal")).toHaveCount(6);
    await expect(page.locator("[data-testid=moon-goal][data-done='1']")).toHaveCount(0);
    await expect(page.locator("[data-testid=moon-mark][data-id=hatch]")).toBeVisible();
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(400);
    await expect(world(page)).toHaveAttribute("data-flag", "held");
    await dragLook(page, 0, 130);
    await expect(world(page)).toHaveAttribute("data-target", "plant:0");
    await expect(page.getByTestId("moon-prompt")).toHaveText(/Plant the flag here/);
    await page.keyboard.press("KeyE");
    await expect(world(page)).toHaveAttribute("data-flag", "planted");
    await expect(page.locator("[data-testid=moon-goal][data-done='1']")).toHaveCount(1);
    await expect(page.locator("[data-testid=moon-mark][data-id=flag]")).toBeVisible();
    await page.reload();
    await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(world(page)).toHaveAttribute("data-flag", "planted");
    await expect(world(page)).toHaveAttribute("data-found", "flag");
  });

  test("the prompt names the rock under the dot, and E kicks that rock", async ({ page }) => {
    await standAt(page, "rock");
    await expect(world(page)).toHaveAttribute("data-target", "rock:0");
    await expect(page.getByTestId("moon-prompt")).toHaveText(/Kick the rock/);
    await page.keyboard.press("KeyE");
    await expect(world(page)).toHaveAttribute("data-kicks", "1");
    await expect(world(page)).toHaveAttribute("data-last-kick", "0");
    await expect(world(page)).toHaveAttribute("data-found", "kick");
  });

  test("the far side dust mound goes into the pocket, not the moon log", async ({ page }) => {
    await standAt(page, "dust");
    await expect(world(page)).toHaveAttribute("data-target", "dust:0");
    await expect(page.getByTestId("moon-prompt")).toHaveText(/Scoop some dust/);
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /moon-dust/);
    await expect(world(page)).toHaveAttribute("data-found", "");
    await page.keyboard.press("KeyE");
    await expect(page.getByText("Your pocket already has some.")).toBeVisible();
  });

  test.describe("the planets", () => {
    test("the gold ring flings you to the first planet, and its home pad brings you back to the moon", async ({ page }) => {
      await flyUp(page);
      await expect(world(page)).toHaveAttribute("data-sky-flights", "1");
      await expect(page.getByTestId("moon-compass")).toHaveCount(0);
      await sky(page).pad("sprig-home");
      await expect(world(page)).toHaveAttribute("data-sky-flying", "sprig-home", { timeout: 5_000 });
      await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 15_000 });
      await expect(world(page)).toHaveAttribute("data-sky", "");
      await expect(page.getByTestId("moon-compass")).toHaveCount(1);
      const [x, y, z] = await position(page);
      const sling: number[] = await page.evaluate(async (path) => (await import(path)).SLING, "/src/worlds/moon/terrain.ts");
      const up = Math.hypot(x, y, z);
      expect(Math.acos((x * sling[0] + y * sling[1] + z * sling[2]) / up) * 36).toBeLessThan(4);
    });

    test("a find inside the hollow planet goes into the pocket when you aim at it and press E", async ({ page }) => {
      await flyUp(page);
      await sky(page).near("sky-echo");
      await expect(world(page)).toHaveAttribute("data-sky", "locket");
      await page.keyboard.press("KeyE");
      await expect(world(page)).toHaveAttribute("data-sky-hover", "sky-echo");
      await page.keyboard.press("KeyE");
      await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /sky-echo/);
      await expect(world(page)).toHaveAttribute("data-found", "");
    });

    test("under reduced motion the ring fades you across, and a sapling held on the tiny planet grows a second tree", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await standAt(page, "sling");
      await page.evaluate(() => {
        const p = (window as unknown as { __pocket: { give(i: string): boolean; combine(a: string, b: string): unknown; hold(i: string): void } }).__pocket;
        p.give("sky-pear");
        p.give("sky-root");
        p.combine("sky-pear", "sky-root");
        p.hold("sky-sapling");
      });
      await expect(page.getByTestId("pocket")).toHaveAttribute("data-held", "sky-sapling");
      await page.keyboard.down("KeyW");
      await expect(world(page)).toHaveAttribute("data-mode", "sky", { timeout: 10_000 });
      await page.keyboard.up("KeyW");
      await expect(world(page)).toHaveAttribute("data-sky", "sprig", { timeout: 1_500 });
      await expect(world(page)).toHaveAttribute("data-sky-grove", "true", { timeout: 6_000 });
      await expect(page.getByTestId("pocket")).not.toHaveAttribute("data-items", /sky-sapling/);
    });
  });

  test("jugs answer only when you face them, and stay lit", async ({ page }) => {
    await standAt(page, "jug");
    await expect(world(page)).toHaveAttribute("data-target", "tower:0");
    await page.keyboard.press("KeyE");
    await expect(page.locator("[data-testid=moon-goal]", { hasText: "1 of 7" })).toBeVisible();
    await page.keyboard.down("ArrowRight");
    await page.waitForTimeout(1300);
    await page.keyboard.up("ArrowRight");
    await expect(world(page)).not.toHaveAttribute("data-target", /^tower:/);
    await expect(page.getByTestId("moon-prompt").filter({ hasText: /Tap the jug/ })).toHaveCount(0);
  });

  test("the launch pad needs E, counts down, and can be called off", async ({ page }) => {
    await standAt(page, "pad");
    await expect(page.getByTestId("moon-prompt")).toHaveText(/Leave the moon/);
    await page.keyboard.press("Space");
    await expect.poll(() => num(page, "jumps")).toBe(1);
    await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 15_000 });
    await expect(page).toHaveURL(/\/moon$/);
    await page.keyboard.press("KeyE");
    await expect(world(page)).toHaveAttribute("data-armed", /[123]/);
    await expect(page.getByTestId("moon-prompt")).toHaveText(/Stay on the moon/);
    await page.keyboard.press("KeyE");
    await expect(world(page)).toHaveAttribute("data-armed", "");
    await page.waitForTimeout(3500);
    await expect(page).toHaveURL(/\/moon$/);
    await page.keyboard.press("KeyE");
    await expect(page).toHaveURL(/\/$/, { timeout: 20_000 });
  });

  test("? opens the controls and Escape closes them", async ({ page }) => {
    await play(page);
    await page.keyboard.press("Shift+Slash");
    await expect(page.getByTestId("moon-help")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("moon-help")).toHaveCount(0);
    await page.getByTestId("moon-help-toggle").click();
    await expect(page.getByTestId("moon-help")).toContainText("Space");
    await page.getByTestId("moon-help-close").click();
    await expect(page.getByTestId("moon-help")).toHaveCount(0);
  });

  test("Back returns you where you were, without the arrival", async ({ page }) => {
    await play(page);
    await page.keyboard.down("KeyW");
    await expect.poll(() => num(page, "walked"), { timeout: 15_000 }).toBeGreaterThan(4);
    await page.keyboard.up("KeyW");
    await page.waitForTimeout(800);
    const before = await position(page);
    await page.getByTestId("moon-home").click();
    await expect(page).toHaveURL(/\/$/);
    await page.goBack();
    await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(world(page)).toHaveAttribute("data-mode", "play");
    const after = await position(page);
    expect(Math.hypot(...after.map((n, i) => n - before[i]))).toBeLessThan(1.5);
  });

  test("climbing in reaches the vault, Back returns to the open hatch, and the ladder brings you up beside it", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => sessionStorage.setItem("vault:solved", "1"));
    await openMoon(page, "/moon?from=vault");
    await expect(page).toHaveURL(/\/moon$/);
    await expect(world(page)).toHaveAttribute("data-place", "hatch");
    await expect(world(page)).toHaveAttribute("data-hatch", "closed", { timeout: 20_000 });
    await expect(page.getByTestId("moon-prompt")).toHaveText(/Turn the wheel/);
    await page.keyboard.press("KeyE");
    await expect(world(page)).toHaveAttribute("data-hatch", "spinning");
    await expect(world(page)).toHaveAttribute("data-hatch", "open", { timeout: 20_000 });
    await expect(page.getByTestId("moon-prompt")).toHaveText(/Climb in/);
    await page.keyboard.press("KeyE");
    await page.keyboard.down("KeyW");
    await expect(page).toHaveURL(/\/vault$/, { timeout: 20_000 });
    await page.keyboard.up("KeyW");
    const vault = page.getByTestId("vault");
    await expect(vault).toBeVisible();
    await page.goBack();
    await expect(world(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(world(page)).toHaveAttribute("data-mode", "play");
    await expect(world(page)).toHaveAttribute("data-place", "hatch");
    await expect(world(page)).toHaveAttribute("data-hatch", "open");
    await page.goForward();
    await expect(vault).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => page.evaluate(() => !!window.__vault), { timeout: 20_000 }).toBe(true);
    await expect(vault).toHaveAttribute("data-phase", "walk", { timeout: 30_000 });
    await page.evaluate(() => {
      const spot = window.__vault!.ladderSpot();
      window.__vault!.teleport(spot.x, spot.z, spot.yaw);
    });
    await expect(vault).toHaveAttribute("data-target", "ladder");
    await page.keyboard.press("KeyE");
    await expect(page).toHaveURL(/\/moon$/, { timeout: 30_000 });
    await expect(world(page)).toHaveAttribute("data-place", "hatch", { timeout: 20_000 });
    await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 20_000 });
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test("the thumb stick walks, the jump button jumps, and the stick shows at rest", async ({ page }) => {
      await openMoon(page);
      await expect(world(page)).toHaveAttribute("data-mode", "play", { timeout: 30_000 });
      await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 20_000 });
      await expect(page.getByTestId("moon-stick-idle")).toBeVisible();
      const compass = (await page.getByTestId("moon-compass").boundingBox())!;
      const pouch = (await page.getByTestId("pocket-pouch").boundingBox())!;
      expect(compass.x + compass.width + 14).toBeLessThan(pouch.x);
      await page.getByTestId("moon-jump").tap();
      await expect.poll(() => num(page, "jumps")).toBe(1);
      await expect(world(page)).toHaveAttribute("data-grounded", "true", { timeout: 15_000 });
      await touchStick(page, "pointerdown", 80, 700);
      await touchStick(page, "pointermove", 80, 620);
      await expect.poll(() => num(page, "walked"), { timeout: 15_000 }).toBeGreaterThan(1);
      await expect(page.getByTestId("moon-act")).toBeVisible();
      await touchStick(page, "pointerup", 80, 620);
    });

    test("the action button keeps its target while a thumb is down", async ({ page }) => {
      await standAt(page, "rock");
      await expect(page.getByTestId("moon-act")).toHaveText(/Kick the rock/);
      await touchStick(page, "pointerdown", 80, 700);
      await page.waitForTimeout(500);
      await expect(page.getByTestId("moon-act")).toHaveText(/Kick the rock/);
      await page.getByTestId("moon-act").tap();
      await expect(world(page)).toHaveAttribute("data-kicks", "1");
      await touchStick(page, "pointerup", 80, 700);
    });

    test("the gold button on the launch pad flies home", async ({ page }) => {
      await standAt(page, "pad");
      await expect(page.getByTestId("moon-act")).toHaveText(/Leave the moon/);
      await page.getByTestId("moon-act").tap();
      await expect(page.getByTestId("moon-act")).toHaveText(/Stay on the moon/);
      await expect(page).toHaveURL(/\/$/, { timeout: 20_000 });
    });
  });

  test("reduced motion skips the descent and starts on the ground", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openMoon(page);
    await expect(world(page)).toHaveAttribute("data-mode", "play");
    await expect(world(page)).toHaveAttribute("data-grounded", "true");
  });

  test("pauses while the tab is hidden", async ({ page }) => {
    await play(page);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const before = await stat(page, "frame");
    await page.waitForTimeout(600);
    expect(await stat(page, "frame")).toBe(before);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect.poll(() => stat(page, "frame")).not.toBe(before);
  });

  test("Home returns to the site and leaves nothing running", async ({ page }) => {
    await play(page);
    const root = await world(page).elementHandle();
    await page.getByTestId("moon-home").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
    await expect(world(page)).toHaveCount(0);
    const frame = await root!.evaluate((el: HTMLElement) => el.dataset.frame);
    await page.waitForTimeout(600);
    expect(await root!.evaluate((el: HTMLElement) => el.dataset.frame)).toBe(frame);
    expect(await root!.evaluate((el: HTMLElement) => el.querySelector("canvas")!.getContext("webgl2")!.isContextLost())).toBe(true);
  });
});
