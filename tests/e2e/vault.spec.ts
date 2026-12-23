import type { Page } from "@playwright/test";
import { test, expect, HIGH_FIVES_AFTER, HIGH_FIVES_BEFORE } from "../support/fixtures";
import { nameEl, openHome, pageTime, secretMessage } from "../support/site";
import { audioReleased, markWorldBus } from "../support/audio";
import { realm } from "../support/realm";

type Hooks = NonNullable<Window["__vault"]>;

declare global {
  interface Window {
    __vaultGl: WebGL2RenderingContext[];
    __vaultAudio: AudioContext[];
    __counterPosts: number;
  }
}

const vault = (page: Page) => page.getByTestId("vault");
const hooks = <T,>(page: Page, fn: (v: Hooks, arg: never) => T, arg?: unknown) =>
  page.evaluate(([f, a]) => new Function("v", "a", `return (${f})(v, a)`)(window.__vault!, a), [fn.toString(), arg] as const) as Promise<T>;
const state = (page: Page) => hooks(page, (v) => v.state());

function watchResources(page: Page) {
  return page.addInitScript(() => {
    Element.prototype.requestPointerLock = () => Promise.resolve();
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

async function openVault(page: Page) {
  await page.goto("/vault");
  await expect(vault(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
}

type Handed = { edge: string; offset: number[]; yaw: number; pitch: number; velocity: number[]; phase?: string; t?: number };

async function arrive(page: Page, handoff: Handed) {
  await page.goto("/");
  await page.evaluate((h) => {
    history.pushState({ handoff: h }, "", "/vault");
    dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
  }, handoff);
  await expect(vault(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
}

async function onRungs(page: Page, h: Handed) {
  await openVault(page);
  await hooks(page, (v, x: Parameters<Hooks["shaft"]>[0]) => v.shaft(x), h);
}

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

async function landed(page: Page) {
  await expect(vault(page)).toHaveAttribute("data-phase", "walk", { timeout: 20_000 });
}

async function openSolved(page: Page) {
  await page.goto("/vault");
  await page.evaluate(() => sessionStorage.setItem("vault:solved", "1"));
  await openVault(page);
  await landed(page);
}

async function standAndFace(page: Page, at: { x: number; z: number; yaw: number }, id: string) {
  await hooks(page, (v, a: { at: { x: number; z: number; yaw: number }; id: string }) => {
    v.teleport(a.at.x, a.at.z, a.at.yaw);
    v.facePoint(...v.point(a.id));
  }, { at, id });
  const vp = page.viewportSize()!;
  await page.mouse.move(vp.width / 2 + 1, vp.height / 2);
  await page.mouse.move(vp.width / 2, vp.height / 2);
  await hooks(page, (v, id: string) => v.facePoint(...v.point(id)), id);
  await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", id);
}

async function drag(page: Page, dx: number, dy: number, steps = 20) {
  const vp = page.viewportSize()!;
  await page.mouse.down();
  await expect(page.getByTestId("interact")).toHaveAttribute("data-grip", "1");
  for (let i = 1; i <= steps; i++) await page.mouse.move(vp.width / 2 + (dx * i) / steps, vp.height / 2 + (dy * i) / steps);
  await page.mouse.up();
}

const around = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return { x: Math.sin(a) * r, z: -16.6 - Math.cos(a) * r, yaw: -a };
};

async function solve(page: Page) {
  await hooks(page, (v) => {
    const turn = (n: number) => v.grip("dial", (-n * 2 * Math.PI) / 40);
    for (const n of [11, -5, 17]) for (let i = 0; i < Math.abs(n); i++) turn(Math.sign(n));
  });
  await expect(vault(page)).toHaveAttribute("data-entered", "11,6");
  await expect(vault(page)).toHaveAttribute("data-dial", "23");
  await hooks(page, (v) => v.grip("wheel", 1.3));
  await expect(vault(page)).toHaveAttribute("data-lock", "open");
}

test.describe("vault", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await watchResources(page);
  });

  test("a direct visit stands at the shaft foot facing the door, paints the room and explains nothing", { tag: "@draw" }, async ({ page }) => {
    await openVault(page);
    await expect(vault(page)).toHaveAttribute("data-phase", "walk");
    const view = await page.evaluate(() => ({ yaw: window.__look!.yaw, pitch: window.__look!.pitch }));
    expect(Math.abs(view.yaw)).toBeLessThan(0.05);
    expect(Math.abs(view.pitch)).toBeLessThan(0.05);
    const at = await hooks(page, (v) => v.where());
    expect(Math.hypot(at.x, at.z)).toBeLessThan(0.5);
    await expect(vault(page)).toHaveAttribute("data-lock", "locked");
    await expect(vault(page)).toHaveAttribute("data-area", "antechamber");
    expect((await page.getByTestId("vault-canvas").screenshot()).byteLength).toBeGreaterThan(30_000);
    await expect(page.getByTestId("vault-home")).toBeVisible();
    await expect(page.getByTestId("crosshair")).toHaveCount(1);
    await expect(vault(page).getByRole("dialog")).toHaveCount(0);
    expect(await vault(page).locator("p").count()).toBe(0);
  });

  test("the free mouse never turns the view, and the look turns one to one", async ({ page }) => {
    await openVault(page);
    await landed(page);
    await page.mouse.move(640, 400);
    const before = await page.evaluate(() => window.__look!.yaw);
    await page.mouse.move(680, 400);
    await page.mouse.move(700, 380);
    expect(await page.evaluate(() => window.__look!.yaw)).toBe(before);
    await page.evaluate(() => window.__look!.move(40, 0));
    await expect.poll(() => page.evaluate(() => window.__look!.yaw)).toBeCloseTo(before - 40 * 0.0022, 3);
  });

  test("the dial turns with the hand, reversing sets a number and a wrong pull rattles", async ({ page }) => {
    await openVault(page);
    await landed(page);
    await standAndFace(page, { x: 0.2, z: -4.1, yaw: 0 }, "dial");
    await expect(page.getByTestId("interact-label")).toHaveText("Dial");
    const yaw = await page.evaluate(() => window.__look!.yaw);
    await drag(page, 80, 0);
    await expect.poll(async () => Number(await vault(page).getAttribute("data-dial"))).toBeGreaterThan(2);
    expect(await page.evaluate(() => window.__look!.yaw)).toBe(yaw);
    await expect(vault(page)).toHaveAttribute("data-entered", "");
    await standAndFace(page, { x: 0.2, z: -4.1, yaw: 0 }, "dial");
    await drag(page, -60, 0);
    await expect(vault(page)).not.toHaveAttribute("data-entered", "");
    await hooks(page, (v) => {
      for (let i = 0; i < 3; i++) v.grip("dial", (-2 * Math.PI) / 40);
    });
    await expect(vault(page)).toHaveAttribute("data-entered", /^\d+,\d+$/);
    await hooks(page, (v) => v.grip("wheel", 1.3));
    await expect(vault(page)).toHaveAttribute("data-entered", "");
    await expect(vault(page)).toHaveAttribute("data-lock", "locked");
    expect((await state(page)).answer).toBe("wrong");
    await expect(secretMessage(page)).toHaveText("");
    await expect.poll(async () => (await state(page)).answer, { timeout: 5_000 }).toBe("");
  });

  test("the whole dial grabs, and holding it keeps you in place", async ({ page }) => {
    await openVault(page);
    await landed(page);
    await hooks(page, (v) => {
      v.teleport(0.2, -4.1, 0);
      v.facePoint(...v.point("hub"));
    });
    await page.mouse.move(641, 400);
    await page.mouse.move(640, 400);
    await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "dial");
    const at = await hooks(page, (v) => v.where());
    await page.mouse.down();
    await page.keyboard.down("KeyA");
    await page.waitForTimeout(600);
    await page.keyboard.up("KeyA");
    await page.mouse.up();
    const after = await hooks(page, (v) => v.where());
    expect(Math.hypot(after.x - at.x, after.z - at.z)).toBeLessThan(0.05);
  });

  test("clicking from afar does nothing and the hammer is picked up within reach", async ({ page }) => {
    await openSolved(page);
    await hooks(page, (v) => {
      v.teleport(0, -12, 0);
      v.facePoint(...v.point("hammer"));
    });
    await page.mouse.move(641, 400);
    await page.mouse.move(640, 400);
    await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "");
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(300);
    expect((await state(page)).hammer).toBe(true);
    await standAndFace(page, around(-81, 6.0), "hammer");
    await expect(page.getByTestId("interact-label")).toHaveText("Rock hammer");
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /hammer/);
    await expect.poll(async () => (await state(page)).hammer).toBe(false);
  });

  test("a clap ring sits on the TODO sign in the archive, and picking it counts every press ten times", async ({ page }) => {
    await openSolved(page);
    await standAndFace(page, around(27, 6.0), "clap-ring-brass");
    await expect(page.getByTestId("interact-label")).toHaveText("Brass Clap Ring");
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /clap-ring-brass/);
    await openHome(page);
    await page.getByRole("button", { name: "Clap", exact: true }).click();
    await expect(page.getByTestId("my-high-fives")).toHaveText("10 yours ×10 · next at 25");
  });

  test("a jug is carried by hand and thrown, and an open one spills when knocked off the crates", async ({ page }) => {
    test.setTimeout(60_000);
    await openVault(page);
    await landed(page);
    const jug = async (id: string) => (await state(page)).jugs.find((j) => j.id === id)!;
    await standAndFace(page, { x: 1.6, z: 3.6, yaw: -Math.PI / 2 }, "jug-prints");
    await expect(page.getByTestId("interact-label")).toHaveText("Water jug");
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(async () => (await state(page)).held).toBe("jug-prints");
    await hooks(page, (v) => v.facePoint(1.6, 1.4, 0));
    await expect.poll(async () => (await jug("jug-prints")).z, { timeout: 10_000 }).toBeLessThan(3.2);
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(async () => (await state(page)).held).toBe("");
    await page.waitForTimeout(1500);
    const put = await jug("jug-prints");
    expect(Math.hypot(put.x - 2.8, put.z - 3.6)).toBeGreaterThan(1);
    await standAndFace(page, { x: -1.9, z: 0.6, yaw: 1.4 }, "jug-crate");
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(async () => (await state(page)).held).toBe("jug-crate");
    await hooks(page, (v) => v.facePoint(-1.9, 0.2, 4));
    await page.waitForTimeout(400);
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(async () => (await jug("jug-crate")).fill, { timeout: 10_000 }).toBeLessThan(0.75);
  });

  test("the loose crates shove when walked into and can be picked up", async ({ page }) => {
    await openVault(page);
    await landed(page);
    const crate = async (id: string) => (await state(page)).crates.find((c: { id: string }) => c.id === id)!;
    const before = await crate("crate-low");
    await hooks(page, (v) => v.teleport(3.6, 1.2, -Math.PI / 2));
    await page.keyboard.down("KeyW");
    await expect.poll(async () => (await crate("crate-low")).x - before.x, { timeout: 6_000 }).toBeGreaterThan(0.15);
    await page.keyboard.up("KeyW");
    await standAndFace(page, { x: 3.4, z: 2.4, yaw: -1 }, "crate-top");
    await expect(page.getByTestId("interact-label")).toHaveText("Crate");
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(async () => (await state(page)).held).toBe("crate-top");
  });

  test("after the right code the door has to be hauled open by hand", async ({ page }) => {
    test.setTimeout(60_000);
    await openVault(page);
    await landed(page);
    await hooks(page, (v) => v.teleport(0.6, -3.6, 0));
    await solve(page);
    await expect.poll(async () => (await state(page)).free, { timeout: 10_000 }).toBe(true);
    await expect.poll(async () => (await state(page)).door).toBeGreaterThan(0.05);
    expect((await state(page)).door).toBeLessThan(0.1);
    await standAndFace(page, { x: 1.6, z: -3.2, yaw: 0.3 }, "door");
    await drag(page, -250, 0, 30);
    await expect.poll(async () => (await state(page)).door).toBeGreaterThan(0.1);
    await hooks(page, (v) => {
      for (let i = 0; i < 20; i++) v.grip("door", 0.3);
    });
    await expect.poll(async () => (await state(page)).door).toBeGreaterThan(1.7);
    await page.waitForTimeout(500);
    await hooks(page, (v) => v.teleport(0, -4.2, 0));
    await page.keyboard.down("KeyW");
    await expect(vault(page)).toHaveAttribute("data-area", "archive", { timeout: 20_000 });
    await page.keyboard.up("KeyW");
  });

  test("a version door opens only when pushed, and walking through it leaves", async ({ page }) => {
    test.setTimeout(60_000);
    await openSolved(page);
    const spot = await hooks(page, (v) => v.doorSpot("/v1_0"));
    await page.waitForTimeout(600);
    expect((await state(page)).versions[2]).toBe(0);
    await standAndFace(page, spot, "/v1_0");
    await expect(page.getByTestId("interact-label")).toHaveText("v1.0");
    await drag(page, 0, -260, 26);
    await expect.poll(async () => (await state(page)).versions[2]).toBeGreaterThan(0.2);
    await hooks(page, (v) => v.grip("/v1_0", 1));
    await hooks(page, (v, s: { x: number; z: number; yaw: number }) => v.teleport(s.x, s.z, s.yaw), spot);
    await page.keyboard.down("KeyW");
    await expect(page).toHaveURL(/\/v1_0$/, { timeout: 20_000 });
    await page.keyboard.up("KeyW");
    await page.goBack();
    await expect(vault(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(vault(page)).toHaveAttribute("data-area", "archive");
  });

  test("falling in from the moon hatch keeps the handed heading and speed, and lands at the shaft foot", async ({ page }) => {
    await openVault(page);
    const h: Handed = { edge: "shaft", offset: [0.2, -3, -0.1], yaw: 0.4, pitch: -0.3, velocity: [0, -6, 0], phase: "fall" };
    const first = await hooks(
      page,
      async (v, x: Parameters<Hooks["shaft"]>[0]) => {
        v.shaft(x);
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        return { ...v.where(), phase: document.querySelector<HTMLElement>("[data-testid=vault]")?.dataset.phase };
      },
      h,
    );
    expect(first.phase).toBe("fall");
    expect(first.y).toBeGreaterThan(15);
    expect(first.yaw).toBeCloseTo(0.4, 2);
    await expect(vault(page)).toHaveAttribute("data-phase", "walk", { timeout: 20_000 });
    const at = await hooks(page, (v) => v.where());
    expect(Math.hypot(at.x - 0.2, at.z + 0.1)).toBeLessThan(0.5);
    expect(at.y).toBeLessThan(0.1);
  });

  test("climbing down from the moon holds the rungs", async ({ page }) => {
    await onRungs(page, { edge: "shaft", offset: [0.45, -3, 0], yaw: -Math.PI / 2, pitch: 0, velocity: [0, 0, 0], phase: "climb" });
    await page.waitForTimeout(1200);
    expect((await hooks(page, (v) => v.where())).y).toBeGreaterThan(22);
    await page.keyboard.down("KeyS");
    await expect.poll(async () => (await hooks(page, (v) => v.where())).y, { timeout: 8_000 }).toBeLessThan(21);
    await page.keyboard.up("KeyS");
  });

  test("the rungs at the shaft foot climb the one shaft all the way up onto the moon without a cut", { tag: "@realtime" }, async ({ page }) => {
    test.setTimeout(90_000);
    await recordHandoffs(page);
    await openVault(page);
    await page.evaluate(() => ((window as unknown as { __sameDocument: boolean }).__sameDocument = true));
    await hooks(page, (v) => {
      const s = v.shaftSpot();
      v.teleport(s.x, s.z, s.yaw);
    });
    await page.keyboard.down("ShiftLeft");
    await page.keyboard.down("KeyW");
    await expect(page).toHaveURL(/\/moon$/, { timeout: 60_000 });
    await page.keyboard.up("KeyW");
    await page.keyboard.up("ShiftLeft");
    expect(await handed(page)).toEqual([]);
    expect(await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument)).toBe(true);
    expect(await page.evaluate(() => window.__realm!.stats().crossings)).toBe(1);
    const moon = page.getByTestId("moon-world");
    await expect(moon).toHaveAttribute("data-climb", /rungs|mantle/);
    await expect(moon).toHaveAttribute("data-mode", "play");
    await expect(page.getByTestId("moon-canvas")).toBeVisible();
  });

  test("the FREIGHT padlock opens for the Freight Key in hand, then the broken cabinet seats you in a freight capsule that rides up and hands off to the arcade", async ({ page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem("__locksShut")) return;
      sessionStorage.setItem("__locksShut", "1");
      localStorage.setItem("locks", JSON.stringify({ v: 1, open: [] }));
    });
    test.setTimeout(60_000);
    await recordHandoffs(page);
    await openSolved(page);
    const spot = await hooks(page, (v) => v.doorSpot("/arcade"));
    await page.waitForTimeout(600);
    const faceLock = () =>
      page.evaluate(() => {
        const p = window.__lockAt!["vault-freight"]();
        window.__vault!.facePoint(p[0], p[1], p[2]);
      });
    await hooks(page, (v, s: { x: number; z: number; yaw: number }) => v.teleport(s.x, s.z, s.yaw), spot);
    const vp = page.viewportSize()!;
    await page.mouse.move(vp.width / 2 + 1, vp.height / 2);
    await page.mouse.move(vp.width / 2, vp.height / 2);
    await faceLock();
    await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "lock:vault-freight");
    await page.mouse.click(vp.width / 2, vp.height / 2);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => localStorage.getItem("locks") ?? "")).not.toContain("vault-freight");
    await page.evaluate(() => window.__pocket!.hold("key:arcade"));
    await page.mouse.click(vp.width / 2, vp.height / 2);
    await expect.poll(() => page.evaluate(() => localStorage.getItem("locks") ?? ""), { timeout: 5_000 }).toContain("vault-freight");
    await page.waitForTimeout(1500);
    await hooks(page, (v, s: { x: number; z: number; yaw: number }) => v.teleport(s.x, s.z, s.yaw), spot);
    await page.keyboard.down("KeyW");
    await expect(vault(page)).toHaveAttribute("data-phase", "ride", { timeout: 20_000 });
    await page.keyboard.up("KeyW");
    await expect(page).toHaveURL(/\/arcade$/, { timeout: 20_000 });
    const [h] = await handed(page);
    expect(h.edge).toBe("freight");
    expect(h.phase).toBe("ride");
    expect(h.offset[0]).toBeCloseTo(0, 1);
    expect(h.offset[2]).toBeCloseTo(-1.5, 1);
    expect(h.velocity[1]).toBeGreaterThan(5);
  });

  test("arriving by freight rides down into the cabinet and steps out into the archive", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __phases: string[] };
      w.__phases = [];
      new MutationObserver(() => {
        const phase = document.querySelector<HTMLElement>("[data-testid=vault]")?.dataset.phase;
        if (phase && phase !== w.__phases.at(-1)) w.__phases.push(phase);
      }).observe(document, { childList: true, subtree: true, attributeFilter: ["data-phase"] });
    });
    await arrive(page, { edge: "freight", offset: [0, 6, -1.5], yaw: Math.PI, pitch: 0, velocity: [0, -9, 0], phase: "ride" });
    await expect(vault(page)).toHaveAttribute("data-phase", "walk", { timeout: 10_000 });
    expect(await page.evaluate(() => (window as unknown as { __phases: string[] }).__phases.slice(-2))).toEqual(["ride", "walk"]);
    await expect(vault(page)).toHaveAttribute("data-area", "archive");
    await expect(vault(page)).toHaveAttribute("data-lock", "open");
    await expect.poll(async () => (await state(page)).cabinet).toBeGreaterThan(0.6);
    const first = (await realm(page)).frame;
    const inside = async () => {
      const at = await hooks(page, (v) => v.where());
      return Math.hypot(at.x, at.z + 16.6) < 6.5;
    };
    await page.keyboard.down("KeyW");
    while (!(await inside())) {
      expect((await realm(page)).frame - first, "walks into the archive within 240 frames").toBeLessThan(240);
      await page.waitForTimeout(100);
    }
    await page.keyboard.up("KeyW");
  });

  for (const route of ["/v0_1"]) {
    test(`walking into ${route} pushes it open and goes through`, async ({ page }) => {
      test.setTimeout(60_000);
      await openSolved(page);
      const spot = await hooks(page, (v, r: string) => v.doorSpot(r), route);
      await page.waitForTimeout(600);
      await hooks(page, (v, s: { x: number; z: number; yaw: number }) => v.teleport(s.x, s.z, s.yaw), spot);
      await page.keyboard.down("KeyW");
      await expect(page).toHaveURL(new RegExp(`${route}$`), { timeout: 20_000 });
      await page.keyboard.up("KeyW");
    });
  }

  test("the hammer breaks the cracked stone, and the capsule behind it rides the pneumatic post", async ({ page }) => {
    test.setTimeout(60_000);
    await openSolved(page);
    const carry = (id: string) =>
      page.evaluate((item) => {
        const p = window.__pocket!;
        p.give(item);
        p.hold(item);
      }, id);
    await standAndFace(page, around(131, 7.4), "stone");
    await expect(page.getByTestId("interact-label")).toHaveText("Stone");
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(300);
    expect((await state(page)).stone).toBe(false);
    await carry("hammer");
    await standAndFace(page, around(131, 7.4), "stone");
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(async () => (await state(page)).capsule).toBe("loose");
    expect((await state(page)).stone).toBe(true);
    await page.evaluate(() => window.__pocket!.hold(null));
    await hooks(page, (v) => v.putCapsule());
    await expect.poll(async () => (await state(page)).capsule).toBe("loaded");
    await standAndFace(page, around(121, 7.0), "lever");
    await expect(page.getByTestId("interact-label")).toHaveText("Lever");
    await page.mouse.down();
    const vp = page.viewportSize()!;
    for (let i = 1; i <= 30; i++) await page.mouse.move(vp.width / 2 + i * 8, vp.height / 2 + i * 8);
    await page.mouse.up();
    await expect.poll(async () => (await state(page)).tube).toBe(false);
    await expect(secretMessage(page)).toContainText("Upstairs", { timeout: 10_000 });
    await expect.poll(async () => (await state(page)).capsule, { timeout: 10_000 }).toBe("loaded");
    await carry("lint");
    await expect.poll(async () => (await state(page)).tube, { timeout: 10_000 }).toBe(true);
    await hooks(page, (v) => v.grip("lever", 1.2));
    await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /express-capsule/, { timeout: 10_000 });
  });

  test("the switchboard blacks out when thrown out of build order and lowers the lantern in order", async ({ page }) => {
    test.setTimeout(60_000);
    await openSolved(page);
    const throwV = (versions: number[]) =>
      hooks(page, (v, list: number[]) => {
        for (const n of list) v.grip(`switch-${v.state().switches.findIndex((s) => s.v === n)}`, -2.2);
      }, versions);
    await throwV([3]);
    expect((await state(page)).switches.filter((s) => s.on).map((s) => s.v)).toEqual([3]);
    await throwV([1, 0, 2, 4]);
    expect((await state(page)).dark).toBe(true);
    await expect.poll(async () => (await state(page)).switches.some((s) => s.on)).toBe(false);
    await expect(secretMessage(page)).toHaveText("");
    await expect.poll(async () => (await state(page)).dark, { timeout: 6_000 }).toBe(false);
    await throwV([0, 1, 2, 3, 4]);
    await expect.poll(async () => (await state(page)).lantern, { timeout: 8_000 }).toBe(true);
    await standAndFace(page, { x: 0, z: -15.1, yaw: 0 }, "lantern");
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /lamplight/);
    await page.reload();
    await expect(vault(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    const after = await state(page);
    expect(after.switches.every((s) => s.on)).toBe(true);
    expect(after.lantern).toBe(false);
  });

  test("the pedestal reads the global high five count, and the hand takes a high five", async ({ page }) => {
    await openSolved(page);
    await expect(vault(page)).toHaveAttribute("data-highfives", String(HIGH_FIVES_BEFORE));
    expect(await page.evaluate(() => window.__counterPosts)).toBe(0);
    await standAndFace(page, { x: 0, z: -14.6, yaw: 0 }, "hand");
    await expect(page.getByTestId("interact-label")).toHaveText("Hand");
    await page.mouse.down();
    await page.mouse.up();
    await expect(vault(page)).toHaveAttribute("data-highfives", String(HIGH_FIVES_AFTER));
    expect(await page.evaluate(() => window.__counterPosts)).toBe(1);
  });

  test("Back from Home returns to where you stood", async ({ page }) => {
    await openSolved(page);
    await hooks(page, (v) => v.teleport(2, -14, 1));
    await page.waitForTimeout(1500);
    await page.getByTestId("vault-home").click();
    await expect(page).toHaveURL(/\/$/);
    await page.goBack();
    await expect(vault(page)).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(vault(page)).toHaveAttribute("data-phase", "walk");
    await expect(vault(page)).toHaveAttribute("data-area", "archive");
    const at = await hooks(page, (v) => v.where());
    expect(Math.hypot(at.x - 2, at.z + 14)).toBeLessThan(0.3);
  });

  test("home leaves nothing running", async ({ page }) => {
    await openVault(page);
    await landed(page);
    await page.keyboard.press("KeyW");
    await markWorldBus(page, "__vaultAudio");
    await page.getByTestId("vault-home").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(nameEl(page)).toBeVisible();
    await expect(vault(page)).toHaveCount(0);
    const left = await page.evaluate(() => ({
      hook: "__vault" in window,
      gl: window.__vaultGl.map((g) => g.isContextLost()),
      audio: window.__vaultAudio.map((a) => a.state),
    }));
    expect(left.hook).toBe(false);
    expect(left.gl.length).toBeGreaterThan(0);
    expect(left.gl.every(Boolean)).toBe(true);
    expect(left.audio.length).toBeGreaterThan(0);
    await expect.poll(() => audioReleased(page, "__vaultAudio")).toBe(true);
  });
});

const PLAQUE_SIZES = [[360, 640], [390, 844], [414, 896], [768, 1024], [800, 600], [1024, 768], [1180, 820], [1280, 720], [1280, 800], [1366, 768], [1440, 900], [1536, 864], [1600, 900], [1680, 1050], [1920, 1080], [2560, 1440], [3440, 1440]];

const placed = (page: Page) =>
  page.evaluate(async () => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const symbols = window.__vault!.plaqueSymbols();
    const c = document.querySelector('[data-testid="vault-canvas"]')!.getBoundingClientRect();
    const t = document.querySelector('[data-testid="interact-label"]')!.getBoundingClientRect();
    const boxes = symbols.map(([x0, y0, x1, y1]) => ({ left: c.left + ((x0 + 1) / 2) * c.width, top: c.top + ((1 - y1) / 2) * c.height, right: c.left + ((x1 + 1) / 2) * c.width, bottom: c.top + ((1 - y0) / 2) * c.height }));
    const overlap = Math.max(...boxes.map((b) => Math.max(0, Math.min(b.right, t.right) - Math.max(b.left, t.left)) * Math.max(0, Math.min(b.bottom, t.bottom) - Math.max(b.top, t.top))));
    const low = Math.max(...boxes.map((b) => b.bottom));
    const left = Math.min(...boxes.map((b) => b.left));
    const right = Math.max(...boxes.map((b) => b.right));
    return { overlap, below: Math.round(t.top - low), centre: Math.round(t.left + t.width / 2 - (left + right) / 2), onScreen: t.left >= 0 && t.top >= 0 && t.right <= innerWidth && t.bottom <= innerHeight };
  });

test("with the pointer locked, the plaque names itself under the plaque, clear of its symbols, and the dial under the crosshair, within reach and not from across the antechamber", async ({ page }) => {
  test.slow();
  await openVault(page);
  await landed(page);
  await page.mouse.click(640, 400);
  await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(true);
  const tag = page.getByTestId("interact-label");
  const look = async (x: number, z: number, id: string) => {
    await hooks(page, (v, a: { x: number; z: number; id: string }) => {
      v.teleport(a.x, a.z, 0);
      v.facePoint(...v.point(a.id));
    }, { x, z, id });
  };
  const plaque = await hooks(page, (v) => v.point("plaque"));
  for (const [id, x, z] of [["plaque", plaque[0] - 0.8, plaque[2] + 2], ["dial", 0.2, -4.1]] as const) {
    await look(x, z, id);
    await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", id);
    await expect(tag).toHaveText(id === "dial" ? "Dial" : "Plaque");
    await expect(tag).toHaveCSS("opacity", "1");
  }
  const vp = page.viewportSize()!;
  const dial = (await tag.boundingBox())!;
  expect(Math.max(Math.abs(dial.x + dial.width / 2 - vp.width / 2), Math.abs(dial.y - (vp.height / 2 + 18))), "the dial's name under the crosshair").toBeLessThan(2);
  await look(1.0, -2.0, "plaque");
  await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "");
  await expect(tag).toHaveCSS("opacity", "0");
  for (const [spot, dx, dz] of [["2.2 m", -0.8, 2], ["1 m", 0, 1], ["1.6 m from the side", -1.31, 0.92]] as const)
    for (const [width, height] of PLAQUE_SIZES) {
      await page.setViewportSize({ width, height });
      await look(plaque[0] + dx, plaque[2] + dz, "plaque");
      await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "plaque");
      await expect(tag).toHaveCSS("opacity", "1");
      let last = "";
      await expect.poll(async () => last === (last = JSON.stringify(await placed(page))), { message: `${spot} ${width}x${height} the name and the plaque settle at the new size` }).toBe(true);
      const at: Awaited<ReturnType<typeof placed>> = JSON.parse(last);
      expect(at.below, `${spot} ${width}x${height} under the plaque's symbols`).toBeGreaterThan(0);
      expect(at.overlap, `${spot} ${width}x${height} clear of the symbols`).toBe(0);
      expect(Math.abs(at.centre), `${spot} ${width}x${height} centred under the plaque`).toBeLessThan(width * 0.05);
      expect(at.onScreen, `${spot} ${width}x${height} on screen`).toBe(true);
    }
});

test("the plaque's name holds steady while the crosshair stays on the plaque within reach, walking up to it head on or from the side", async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 1280, height: 800 });
  await openVault(page);
  await landed(page);
  await page.mouse.click(640, 400);
  await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(true);
  const plaque = await hooks(page, (v) => v.point("plaque"));
  for (const [way, dx, dz, u, w] of [["head on", 0, 1, 0, 0], ["from the side, at the top right corner", -0.7, 0.7, 0.22, 0.3], ["steeply from the side", -0.9, 0.42, 0, -0.2]] as const) {
    const aim = [plaque[0] + u, plaque[1] + w, plaque[2]];
    await hooks(page, (v, a: { x: number; z: number; p: number[] }) => {
      v.teleport(a.x, a.z, 0);
      v.facePoint(a.p[0], a.p[1], a.p[2]);
    }, { x: plaque[0] + dx * 3.2, z: plaque[2] + dz * 3.2, p: aim });
    await expect(page.getByTestId("interact")).toHaveAttribute("data-hover", "");
    await page.evaluate((p) => {
      const w = window as unknown as { __steady: { hover: string; over: number; onScreen: boolean }[]; __steer: boolean };
      w.__steady = [];
      w.__steer = true;
      const loop = () => {
        if (!w.__steer) return;
        window.__vault!.facePoint(p[0], p[1], p[2]);
        const hover = document.querySelector<HTMLElement>('[data-testid="interact"]')!.dataset.hover ?? "";
        const c = document.querySelector('[data-testid="vault-canvas"]')!.getBoundingClientRect();
        const t = document.querySelector('[data-testid="interact-label"]')!.getBoundingClientRect();
        const over = Math.max(
          ...window.__vault!.plaqueSymbols().map(([x0, y0, x1, y1]) => {
            const across = Math.min(c.left + ((x1 + 1) / 2) * c.width, t.right) - Math.max(c.left + ((x0 + 1) / 2) * c.width, t.left);
            const down = Math.min(c.top + ((1 - y0) / 2) * c.height, t.bottom) - Math.max(c.top + ((1 - y1) / 2) * c.height, t.top);
            return Math.max(0, across) * Math.max(0, down);
          }),
        );
        const onScreen = t.top >= 0 && t.bottom <= innerHeight && t.left >= 0 && t.right <= innerWidth;
        w.__steady.push({ hover, over, onScreen });
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }, aim);
    for (let step = 0; step < 14; step++) {
      await page.keyboard.down("KeyW");
      await pageTime(page, 140);
      await page.keyboard.up("KeyW");
      await pageTime(page, 140);
    }
    const seen = await page.evaluate(() => {
      const w = window as unknown as { __steady: { hover: string; over: number; onScreen: boolean }[]; __steer: boolean };
      w.__steer = false;
      return w.__steady;
    });
    const first = seen.findIndex((s) => s.hover === "plaque");
    expect(first, `${way}: the name shows once in reach`).toBeGreaterThan(0);
    const after = seen.slice(first + 2);
    expect(after.filter((s) => s.hover !== "plaque").length, `${way}: frames the name dropped with the crosshair on the plaque`).toBe(0);
    expect(after.filter((s) => s.over > 0).length, `${way}: frames the name sat over the symbols`).toBe(0);
    expect(after.filter((s) => !s.onScreen).length, `${way}: frames the name left the screen`).toBe(0);
  }
});

test.describe("vault on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  async function finger(page: Page) {
    const cdp = await page.context().newCDPSession(page);
    return (type: "touchStart" | "touchMove" | "touchEnd", x = 0, y = 0) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  }

  test("the left thumb walks and a finger turns the dial", async ({ page }) => {
    await openVault(page);
    await landed(page);
    await expect(page.getByTestId("touch-jump")).toBeVisible();
    await hooks(page, (v) => v.teleport(0, -1, 0));
    const send = await finger(page);
    await send("touchStart", 90, 700);
    await send("touchMove", 90, 660);
    await send("touchMove", 90, 630);
    await expect.poll(async () => (await hooks(page, (v) => v.where())).z, { timeout: 10_000 }).toBeLessThan(-2.5);
    await send("touchEnd");
    await hooks(page, (v) => {
      v.teleport(0.2, -4.1, 0);
      v.facePoint(...v.point("dial"));
    });
    await page.waitForTimeout(300);
    const [x, y] = [195, 422];
    await send("touchStart", x, y);
    for (let i = 1; i <= 12; i++) await send("touchMove", x + i * 8, y);
    await send("touchEnd");
    await expect.poll(async () => Number(await vault(page).getAttribute("data-dial"))).toBeGreaterThan(0);
  });
});
