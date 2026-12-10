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

async function openSolved(page: Page) {
  await page.goto("/vault");
  await page.evaluate(() => sessionStorage.setItem("vault:solved", "1"));
  await openVault(page);
  await landed(page);
}

async function landed(page: Page) {
  await expect(vault(page)).toHaveAttribute("data-phase", "walk", { timeout: 20_000 });
}

async function press(page: Page, key: string, times: number) {
  for (let i = 0; i < times; i++) await page.keyboard.press(key);
}

async function holdUntil(page: Page, key: string, attr: string, value: string | RegExp) {
  await page.keyboard.down(key);
  await expect(vault(page)).toHaveAttribute(attr, value, { timeout: 40_000 });
  await page.keyboard.up(key);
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

async function aim(page: Page, id: string) {
  const vp = page.viewportSize()!;
  const cursor = { x: vp.width / 2, y: vp.height / 2 };
  await page.mouse.move(cursor.x, cursor.y);
  let homing = false;
  for (let i = 0; i < 80; i++) {
    const p = await page.evaluate((id) => window.__vault!.screenOf(id), id);
    const margin = homing ? 0.13 : 0.3;
    const inside = !p.behind && p.x > vp.width * margin && p.x < vp.width * (1 - margin) && p.y > vp.height * 0.06 && p.y < vp.height * 0.94;
    homing = inside;
    const across = !p.behind && p.x > vp.width * margin && p.x < vp.width * (1 - margin);
    const goal = inside
      ? p
      : across
        ? { x: p.x, y: p.y > vp.height / 2 ? vp.height * 0.97 : vp.height * 0.03 }
        : { x: (p.behind ? p.x < vp.width / 2 : p.x > vp.width / 2) ? vp.width * 0.92 : vp.width * 0.08, y: vp.height / 2 };
    const hop = vp.width * 0.12;
    cursor.x += Math.max(-hop, Math.min(hop, goal.x - cursor.x));
    cursor.y += Math.max(-hop, Math.min(hop, goal.y - cursor.y));
    await page.mouse.move(cursor.x, cursor.y);
    await page.waitForTimeout(inside ? 300 : 200);
    if (!inside || (await vault(page).getAttribute("data-aim")) !== id) continue;
    await page.waitForTimeout(300);
    if ((await vault(page).getAttribute("data-aim")) === id) return;
  }
  throw new Error(`could not point at ${id}`);
}

async function clickThing(page: Page, id: string) {
  await aim(page, id);
  await page.mouse.down();
  await page.mouse.up();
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
      await expect(page.getByTestId("vault-clue")).toBeVisible();
    });
  }

  test("an early pull says so, undo takes a number back and a wrong code rattles", async ({ page }) => {
    await openVault(page);
    await landed(page);
    await page.evaluate(() => window.__vault!.enterDial());
    await press(page, "ArrowRight", 4);
    await press(page, "ArrowLeft", 2);
    await expect(vault(page)).toHaveAttribute("data-entered", "4");
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("vault-notice")).toHaveText("Only 2 of 3 numbers set. Keep going.");
    await expect(vault(page)).toHaveAttribute("data-entered", "4");
    await page.getByTestId("vault-undo").click();
    await expect(vault(page)).toHaveAttribute("data-entered", "");
    await expect(page.getByTestId("vault-notice")).toHaveText("Took back 04.");
    await expect(page.getByTestId("vault-undo")).toHaveCount(0);
    await press(page, "ArrowRight", 2);
    await press(page, "ArrowLeft", 2);
    await press(page, "ArrowRight", 3);
    await expect(vault(page)).toHaveAttribute("data-entered", "4,2");
    await page.keyboard.press("Backspace");
    await expect(vault(page)).toHaveAttribute("data-entered", "4");
    await press(page, "ArrowLeft", 1);
    await press(page, "ArrowRight", 1);
    await expect(vault(page)).toHaveAttribute("data-entered", "4,4");
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("vault-notice")).toHaveText("Wrong combination. The tumblers reset.");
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

  test("walking into the locked door stops where the dial still answers", async ({ page }) => {
    await openVault(page);
    await landed(page);
    await page.evaluate(() => window.__vault!.teleport(0, 0, 0));
    await page.keyboard.down("KeyW");
    await expect.poll(async () => (await page.evaluate(() => window.__vault!.where())).z, { timeout: 20_000 }).toBeLessThan(-3.5);
    await page.waitForTimeout(300);
    await page.keyboard.up("KeyW");
    await expect(vault(page)).toHaveAttribute("data-target", "dial");
    await expect(page.getByTestId("vault-prompt")).toContainText("Turn the dial");
    const { z } = await page.evaluate(() => window.__vault!.where());
    expect(z).toBeGreaterThan(-4);
    await page.keyboard.press("KeyE");
    await expect(vault(page)).toHaveAttribute("data-phase", "dial");
  });

  test("moving the mouse looks without a click and the window edge keeps turning", async ({ page }) => {
    await openVault(page);
    await landed(page);
    await page.waitForTimeout(1500);
    const yaw = async () => (await page.evaluate(() => window.__vault!.where())).yaw;
    await page.mouse.move(720, 450);
    await page.waitForTimeout(300);
    const start = await yaw();
    await page.mouse.move(820, 450, { steps: 5 });
    await page.waitForTimeout(400);
    const moved = await yaw();
    expect(start - moved).toBeGreaterThan(0.02);
    await page.mouse.move(1430, 450);
    await page.waitForTimeout(300);
    const atEdge = await yaw();
    await page.waitForTimeout(1000);
    const later = await yaw();
    expect(atEdge - later).toBeGreaterThan(0.3);
    await page.getByTestId("vault-home").hover();
    const parked = await yaw();
    await page.waitForTimeout(600);
    expect(Math.abs((await yaw()) - parked)).toBeLessThan(0.01);
    await expect(vault(page)).toHaveAttribute("data-phase", "walk");
  });

  test("pointing at the dial shows its prompt and a click on empty floor does nothing", async ({ page }) => {
    await openVault(page);
    await landed(page);
    await page.evaluate(() => window.__vault!.teleport(0, -2.6, 0));
    await aim(page, "dial");
    await expect(vault(page)).toHaveAttribute("data-target", "dial");
    await expect(page.getByTestId("vault-prompt")).toContainText("Turn the dial");
    await page.mouse.move(720, 870);
    await expect(vault(page)).toHaveAttribute("data-aim", "");
    await expect(page.getByTestId("vault-prompt")).toHaveCount(0);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(500);
    await expect(vault(page)).toHaveAttribute("data-phase", "walk");
  });

  test("clicking the dial from where you land walks up to it", async ({ page }) => {
    await openVault(page);
    await landed(page);
    await page.waitForTimeout(1500);
    await clickThing(page, "dial");
    await expect(vault(page)).toHaveAttribute("data-phase", "dial", { timeout: 30_000 });
  });

  test("grabbing the dial from the room starts dialling instead of swinging the camera", async ({ page }) => {
    await openVault(page);
    await landed(page);
    await page.waitForTimeout(1500);
    await aim(page, "dial");
    const c = await page.evaluate(() => window.__vault!.screenOf("dial"));
    await page.mouse.down();
    for (let k = 1; k <= 8; k++) await page.mouse.move(c.x + Math.sin(k / 2) * 90, c.y + k * 30);
    await page.mouse.up();
    await expect(vault(page)).toHaveAttribute("data-phase", "dial", { timeout: 30_000 });
    await expect(vault(page)).toHaveAttribute("data-dial", "0");
  });

  test("arriving says where you are and what to do, then gets out of the way", async ({ page }) => {
    await openVault(page);
    await landed(page);
    await expect(page.getByTestId("vault-welcome")).toContainText("You're in the vault");
    await page.evaluate(() => window.__vault!.enterDial());
    await expect(page.getByTestId("vault-welcome")).toHaveCount(0);
  });

  test("the plaque opens at reading size from the room and from the dial", async ({ page }) => {
    await openVault(page);
    await landed(page);
    const card = page.getByTestId("vault-clue-card");
    await page.getByTestId("vault-clue").click();
    await expect(card).toBeVisible();
    await expect(card.getByRole("img")).toHaveAttribute("alt", /mushroom.*lamp.*eye.*then pull/);
    await expect.poll(() => card.getByRole("img").evaluate((img) => img.getBoundingClientRect().width)).toBeGreaterThan(340);
    await page.keyboard.press("Escape");
    await expect(card).toHaveCount(0);
    await clickThing(page, "plaque");
    await expect(card).toBeVisible();
    await page.keyboard.press("KeyC");
    await expect(card).toHaveCount(0);
    await page.evaluate(() => window.__vault!.enterDial());
    await page.keyboard.press("KeyC");
    await expect(card).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(vault(page)).toHaveAttribute("data-dial", "0");
    await page.keyboard.press("Escape");
    await expect(card).toHaveCount(0);
    await expect(vault(page)).toHaveAttribute("data-phase", "dial");
  });

  test("the controls can be reopened with ? or the button", async ({ page }) => {
    await openVault(page);
    await landed(page);
    const controls = page.getByTestId("vault-controls");
    await page.keyboard.press("Shift+Slash");
    await expect(controls).toBeVisible();
    await expect(controls).toContainText("← → to turn");
    await page.keyboard.press("Escape");
    await expect(controls).toHaveCount(0);
    await page.getByTestId("vault-help").click();
    await expect(controls).toBeVisible();
    await controls.getByRole("button", { name: "Close" }).click();
    await expect(controls).toHaveCount(0);
  });

  test("solve, walk straight in, read the pedestal, enter a version and come back", async ({ page }) => {
    test.setTimeout(180_000);
    await openVault(page);
    await landed(page);
    await solve(page);
    await expect(vault(page)).toHaveAttribute("data-lock", "open");
    await expect(vault(page)).toHaveAttribute("data-phase", "walk", { timeout: 60_000 });
    await expect(page.getByTestId("vault-clue")).toHaveCount(0);
    await page.evaluate(() => window.__vault!.teleport(0, -1.5, 0));
    await holdUntil(page, "KeyW", "data-target", "pedestal");
    await expect(vault(page)).toHaveAttribute("data-area", "archive");
    await expect(page.getByTestId("vault-prompt")).toContainText("Read the high five count");
    await page.keyboard.press("KeyE");
    await expect(vault(page)).toHaveAttribute("data-phase", "inspect", { timeout: 30_000 });
    await page.keyboard.press("Escape");
    await expect(vault(page)).toHaveAttribute("data-phase", "walk");
    await clickThing(page, "/v1_1");
    await expect(page).toHaveURL(/\/v1_1$/, { timeout: 60_000 });
    await page.goBack();
    await expect(vault(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(vault(page)).toHaveAttribute("data-phase", "walk");
    await expect(vault(page)).toHaveAttribute("data-area", "archive");
    const back = await page.evaluate(() => window.__vault!.where());
    const a = (54 * Math.PI) / 180;
    expect(Math.hypot(back.x - Math.sin(a) * 6.2, back.z + 16.6 + Math.cos(a) * 6.2)).toBeLessThan(0.5);
    await page.getByTestId("vault-places").click();
    await page.getByTestId("vault-go-arcade").click();
    await expect(page).toHaveURL(/\/arcade$/);
    await page.goBack();
    await expect(vault(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(vault(page)).toHaveAttribute("data-area", "archive");
    await expect(vault(page)).toHaveAttribute("data-phase", "walk");
    await page.reload();
    await expect(vault(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(vault(page)).toHaveAttribute("data-lock", "open");
    await expect(vault(page)).toHaveAttribute("data-area", "archive");
  });

  test("the list offers every unlocked destination once the vault is open", async ({ page }) => {
    await openSolved(page);
    await page.getByTestId("vault-places").click();
    const list = page.getByTestId("vault-places-list");
    await expect(list.getByRole("link")).toHaveText([/^v0\.1/, /^v0\.2/, /^v1\.0/, /^v1\.1/, /^v1\.2/, /^Arcade/, /^Up the ladder/]);
    await list.getByRole("link", { name: /^v0\.2/ }).click();
    await expect(page).toHaveURL(/\/v0_2$/);
  });

  test("the arcade cabinet labels itself and lets you in", async ({ page }) => {
    test.setTimeout(60_000);
    await openSolved(page);
    await page.evaluate(() => {
      const a = (150 * Math.PI) / 180;
      window.__vault!.teleport(Math.sin(a) * 6.0, -16.6 - Math.cos(a) * 6.0, -a);
    });
    await expect(vault(page)).toHaveAttribute("data-target", "/arcade");
    await expect(page.getByTestId("vault-prompt")).toContainText("Enter the arcade");
    await page.keyboard.press("KeyE");
    await expect(page).toHaveURL(/\/arcade$/, { timeout: 40_000 });
  });

  test("the rock hammer goes into the pocket", async ({ page }) => {
    test.setTimeout(60_000);
    await openSolved(page);
    await page.evaluate(() => {
      const a = (-81 * Math.PI) / 180;
      window.__vault!.teleport(Math.sin(a) * 5.7, -16.6 - Math.cos(a) * 5.7, -a);
    });
    await aim(page, "hammer");
    await expect(page.getByTestId("vault-prompt")).toContainText("Pick up the hammer");
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /hammer/);
    await expect(vault(page)).not.toHaveAttribute("data-aim", "hammer");
  });

  test("clicking the star chart from across the archive walks over and peels it", async ({ page }) => {
    test.setTimeout(60_000);
    await openSolved(page);
    await page.evaluate(() => window.__vault!.teleport(2.5, -10.5, 0.3));
    await clickThing(page, "chart");
    await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /chart-left/, { timeout: 30_000 });
  });

  test("the pneumatic post answers, and sending lint up brings back an express capsule", async ({ page }) => {
    test.setTimeout(60_000);
    await openSolved(page);
    await page.evaluate(() => {
      const a = (121 * Math.PI) / 180;
      window.__vault!.teleport(Math.sin(a) * 6.6, -16.6 - Math.cos(a) * 6.6, -a);
    });
    await aim(page, "tube");
    await expect(page.getByTestId("vault-prompt")).toContainText("Send a capsule upstairs");
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("vault-notice")).toContainText("Upstairs", { timeout: 10_000 });
    await page.evaluate(() => {
      const p = (window as unknown as { __pocket: { give(id: string): boolean; hold(id: string): void } }).__pocket;
      p.give("lint");
      p.hold("lint");
    });
    await page.getByRole("button", { name: "Pocket it" }).click();
    await expect(page.getByTestId("pocket-reveal")).toHaveCount(0);
    await expect(page.getByTestId("vault-prompt")).toContainText("Send the Pocket Lint upstairs", { timeout: 10_000 });
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /express-capsule/, { timeout: 10_000 });
  });

  test("the switchboard trips out of order and lights the lantern in build order", async ({ page }) => {
    test.setTimeout(60_000);
    await openSolved(page);
    await page.evaluate(() => {
      const a = (-126 * Math.PI) / 180;
      window.__vault!.teleport(Math.sin(a) * 6.6, -16.6 - Math.cos(a) * 6.6, -a);
    });
    await aim(page, "switch-v1.1");
    await expect(page.getByTestId("vault-prompt")).toContainText("Switch v1.1 on");
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("vault-prompt")).toContainText("Switch v1.1 off");
    const flip = (ids: string[]) => page.evaluate((ids) => ids.map((id) => window.__vault!.act(id)), ids);
    expect(await flip(["switch-v1.1", "switch-v0.2", "switch-v0.1", "switch-v1.0", "switch-v1.1", "switch-v1.2"])).toEqual(Array(6).fill(true));
    await expect(page.getByTestId("vault-notice")).toContainText("breaker trips");
    await expect.poll(() => flip(["switch-v0.1"]), { timeout: 5_000 }).toEqual([true]);
    expect(await flip(["switch-v0.2", "switch-v1.0", "switch-v1.1", "switch-v1.2"])).toEqual(Array(4).fill(true));
    await expect(page.getByTestId("vault-notice")).toContainText("Every version");
    await page.evaluate(() => window.__vault!.teleport(0, -14.6, 0));
    await aim(page, "lantern");
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /lamplight/);
  });

  test("the pedestal reads the global high five count without adding one", async ({ page }) => {
    await openVault(page);
    await expect(vault(page)).toHaveAttribute("data-highfives", String(HIGH_FIVES_BEFORE));
    expect(await page.evaluate(() => window.__counterPosts)).toBe(0);
  });

  test("the ladder climbs out to the moon", async ({ page }) => {
    test.setTimeout(60_000);
    await openSolved(page);
    await page.evaluate(() => {
      const spot = window.__vault!.ladderSpot();
      window.__vault!.teleport(spot.x, spot.z, spot.yaw);
    });
    await expect(vault(page)).toHaveAttribute("data-target", "ladder");
    await expect(page.getByTestId("vault-prompt")).toContainText("Climb to the moon");
    const seen: string[] = [];
    page.on("framenavigated", (f) => seen.push(f.url()));
    await page.keyboard.press("KeyE");
    await expect(page).toHaveURL(/\/moon/, { timeout: 30_000 });
    expect(seen.some((u) => u.endsWith("/moon?from=vault"))).toBe(true);
  });

  test("Back from Home returns to where you stood", async ({ page }) => {
    await openSolved(page);
    await page.evaluate(() => window.__vault!.teleport(2, -14, 1));
    await page.waitForTimeout(1500);
    await page.getByTestId("vault-home").click();
    await expect(page).toHaveURL(/\/$/);
    await page.goBack();
    await expect(vault(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(vault(page)).toHaveAttribute("data-phase", "walk");
    await expect(vault(page)).toHaveAttribute("data-area", "archive");
    const at = await page.evaluate(() => window.__vault!.where());
    expect(Math.hypot(at.x - 2, at.z + 14)).toBeLessThan(0.3);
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

  async function touch(page: Page) {
    const cdp = await page.context().newCDPSession(page);
    const send = (type: "touchStart" | "touchMove" | "touchEnd", x = 0, y = 0) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    return { send };
  }

  test("the stick, the interact button, the dial and undo all work by touch", async ({ page }) => {
    await openVault(page);
    await landed(page);
    await expect(page.getByTestId("vault-stick")).toBeVisible();
    await page.evaluate(() => window.__vault!.teleport(0, -2.4, 0));
    const use = page.getByTestId("vault-interact");
    await expect(use).toHaveText("Turn the dial");
    await use.tap();
    await expect(vault(page)).toHaveAttribute("data-phase", "dial");
    await expect(use).toHaveText("Pull the wheel");
    await page.waitForTimeout(900);
    const c = await page.evaluate(() => window.__vault!.dialPoint());
    const finger = await touch(page);
    const r = 70;
    const at = (deg: number) => [c.x + Math.cos((deg * Math.PI) / 180) * r, c.y + Math.sin((deg * Math.PI) / 180) * r] as const;
    await finger.send("touchStart", ...at(-90));
    for (let d = -90; d <= -45; d += 5) await finger.send("touchMove", ...at(d));
    for (let d = -45; d >= -70; d -= 5) await finger.send("touchMove", ...at(d));
    await finger.send("touchEnd");
    await expect(vault(page)).not.toHaveAttribute("data-entered", "");
    await expect(async () => {
      if ((await vault(page).getAttribute("data-entered")) !== "") await page.getByTestId("vault-undo").tap();
      await expect(vault(page)).toHaveAttribute("data-entered", "", { timeout: 1_000 });
    }).toPass({ timeout: 8_000 });
    await use.tap();
    await expect(page.getByTestId("vault-notice")).toHaveText("Set all three numbers before pulling.");
    await expect(vault(page)).toHaveAttribute("data-lock", "locked");
    await page.getByTestId("vault-back").tap();
    await expect(vault(page)).toHaveAttribute("data-phase", "walk");
  });

  test("arrow buttons step the dial by touch and show the number under your finger", async ({ page }) => {
    await openVault(page);
    await landed(page);
    await page.evaluate(() => window.__vault!.enterDial());
    await expect(vault(page)).toHaveAttribute("data-phase", "dial");
    await page.waitForTimeout(900);
    const right = page.getByTestId("vault-turn-right");
    for (let i = 0; i < 3; i++) await right.tap();
    await expect(vault(page)).toHaveAttribute("data-dial", "3");
    await page.getByTestId("vault-turn-left").tap();
    await expect(vault(page)).toHaveAttribute("data-entered", "3");
    await expect(page.getByTestId("vault-turn-value")).toHaveText("02");
  });

  test("holding the stick forward walks through the open door to the pedestal", async ({ page }) => {
    test.setTimeout(90_000);
    await openSolved(page);
    await page.evaluate(() => window.__vault!.teleport(0, -1.5, 0));
    const box = (await page.getByTestId("vault-stick").boundingBox())!;
    const finger = await touch(page);
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await finger.send("touchStart", cx, cy);
    await finger.send("touchMove", cx, cy - 30);
    await finger.send("touchMove", cx, cy - 60);
    await expect(vault(page)).toHaveAttribute("data-target", "pedestal", { timeout: 60_000 });
    await finger.send("touchEnd");
    await expect(vault(page)).toHaveAttribute("data-area", "archive");
    const use = page.getByTestId("vault-interact");
    await expect(use).toHaveText("Read the high five count");
    await use.tap();
    await expect(vault(page)).toHaveAttribute("data-phase", "inspect", { timeout: 30_000 });
    await page.getByTestId("vault-back").tap();
    await expect(vault(page)).toHaveAttribute("data-phase", "walk");
  });

  test("tapping the plaque or Clue opens a readable copy", async ({ page }) => {
    await openVault(page);
    await landed(page);
    await page.getByTestId("vault-clue").tap();
    const card = page.getByTestId("vault-clue-card");
    await expect(card).toBeVisible();
    await expect.poll(async () => (await card.getByRole("img").boundingBox())!.width).toBeGreaterThan(300);
    await card.getByRole("button", { name: "Close" }).tap();
    await expect(card).toHaveCount(0);
  });
});
