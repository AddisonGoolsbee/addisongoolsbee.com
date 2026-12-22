import { test, expect, DEV_COUNTER_PATH, HIGH_FIVES_AFTER, HIGH_FIVES_BEFORE } from "../support/fixtures";
import type { Page } from "@playwright/test";
import { DEFAULT_NAME, changelog, nameEl, navButton, openHome, typeSecret } from "../support/site";

const SETTLE = { timeout: 45_000 };

const corner = (page: Page) => page.getByTestId("backstage-corner");
const rig = (page: Page) => page.getByTestId("backstage");

const portraitsSettled = (page: Page) =>
  page.waitForFunction(() => [...document.querySelectorAll("img.animate-slide-up")].every((img) => img.hasAttribute("data-settled") || img.getAnimations().length === 0));

const cardSettled = async (page: Page) => {
  await page.waitForFunction(() => {
    for (let el = document.querySelector('[data-testid="blurb"]'); el; el = el.parentElement) if (el.getAnimations().some((a) => a.playState === "running")) return false;
    return true;
  });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
};

const signature = async (page: Page) => {
  await portraitsSettled(page);
  await cardSettled(page);
  return page.evaluate(() => {
    const swaying: Record<string, string[]> = { path: ["d"], circle: ["cx", "cy", "opacity"], g: ["transform"], button: ["style"] };
    const live = (el: Element) => (el.closest("[data-collapse=cord]") ? swaying[el.tagName.toLowerCase()] ?? [] : []);
    const walk = (el: Element): string => {
      if (el.classList.contains("bs-own")) return "";
      const skip = live(el);
      const attrs = [...el.attributes]
        .filter((a) => !skip.includes(a.name))
        .map((a) => `${a.name}=${a.value}`)
        .sort()
        .join(" ");
      const kids = [...el.childNodes]
        .map((n) => (n.nodeType === Node.ELEMENT_NODE ? walk(n as Element) : n.nodeType === Node.TEXT_NODE ? JSON.stringify(n.textContent) : ""))
        .join("");
      return `<${el.tagName} ${attrs}>${kids}</${el.tagName}>`;
    };
    return {
      tree: walk(document.querySelector(".sky")!),
      headStyles: document.head.querySelectorAll("style").length,
      bodyChildren: [...document.body.children].filter((el) => !el.classList.contains("bs-own")).length,
    };
  });
};

const leftovers = (page: Page) =>
  page.evaluate(() => ({
    own: [...document.querySelectorAll(".bs-own")].map((el) => el.getAttribute("data-testid")),
    rootClasses: [...document.querySelector(".sky")!.classList].filter((c) => c.startsWith("bs-")),
    rootStyle: document.querySelector(".sky")!.getAttribute("style"),
    wings: document.querySelector(".sky")!.parentElement!.getAttribute("class"),
  }));

async function turnAround(page: Page) {
  await corner(page).focus();
  await page.keyboard.press("Enter");
  await expect(corner(page)).toHaveAttribute("data-state", "back", SETTLE);
  await expect(rig(page)).toHaveAttribute("data-state", "back");
}

async function turnBack(page: Page) {
  await page.keyboard.press("Escape");
  await expect(corner(page)).toHaveAttribute("data-state", "front", SETTLE);
  await expect(rig(page)).toHaveCount(0);
}

async function expectUntouched(page: Page, before: Awaited<ReturnType<typeof signature>>) {
  expect(await signature(page)).toEqual(before);
  expect(await leftovers(page)).toEqual({ own: ["backstage-corner"], rootClasses: [], rootStyle: null, wings: null });
}

test.beforeEach(() => test.slow());

test("the lifted corner turns the page around to a lit stage set and back", async ({ page }) => {
  await openHome(page);
  await expect(corner(page)).toBeInViewport();
  await expect(corner(page)).toHaveAttribute("data-state", "front");
  await turnAround(page);

  const pinholes = page.getByTestId("backstage-pinholes-left");
  await expect(pinholes).toBeAttached();
  const lit = await pinholes.evaluate((canvas: HTMLCanvasElement) => {
    const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count++;
    return count;
  });
  expect(lit).toBeGreaterThan(100);
  await expect(page.getByTestId("backstage-stage-door")).toBeVisible();
  await expect(page.getByTestId("backstage-tally")).toHaveAttribute("data-value", String(HIGH_FIVES_BEFORE));
  await expect(page.getByText("STARS,", { exact: false }).first()).toBeAttached();

  await turnBack(page);
  await expect(corner(page)).toBeFocused();
});

test("the corner is big enough to spot and lifts with a glint when it appears", async ({ page }) => {
  await page.addInitScript(() => {
    window.addEventListener("DOMContentLoaded", () => {
      const seen = new Set<string>();
      (window as unknown as { __curl: Set<string> }).__curl = seen;
      const tick = () => {
        const curl = document.querySelector<HTMLElement>('[data-testid="backstage-corner"] > span');
        if (curl && curl.getAnimations().length) seen.add("lift");
        if (document.querySelector('[data-testid="backstage-glint"]')?.getAnimations().length) seen.add("glint");
        requestAnimationFrame(tick);
      };
      tick();
    });
  });
  await openHome(page);
  await expect.poll(() => page.evaluate(() => [...(window as unknown as { __curl: Set<string> }).__curl].sort()), { timeout: 8_000 }).toEqual(["glint", "lift"]);
  await expect.poll(async () => (await corner(page).locator("> span").boundingBox())!.width).toBeGreaterThanOrEqual(28);
});

test("the page under the sky is structurally identical after a turn and everything still works", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith(`${DEV_COUNTER_PATH}/`)) calls.push(`${request.method()} ${url.pathname.slice(DEV_COUNTER_PATH.length)}`);
  });
  await openHome(page);
  await expect(page.getByText(`${HIGH_FIVES_BEFORE.toLocaleString("en-US")} global claps`)).toBeVisible();
  const before = await signature(page);

  await turnAround(page);
  await turnBack(page);
  await expectUntouched(page, before);
  expect(calls.filter((c) => c.startsWith("POST"))).toEqual([]);

  await page.getByRole("button", { name: "Clap", exact: true }).click();
  await expect(page.getByText(`${HIGH_FIVES_AFTER.toLocaleString("en-US")} global claps`)).toBeVisible();
  expect(calls.filter((c) => c.startsWith("POST"))).toEqual(["POST /hit/highfive"]);

  await nameEl(page).click();
  await expect(nameEl(page)).toHaveText("Sandwich");
  await nameEl(page).click();
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);

  await typeSecret(page, "hello");
  await expect(page.getByTestId("secret-typing-text")).toHaveText("hello");
  await page.keyboard.press("Escape");

  await navButton(page, "changelog").click();
  await expect(changelog(page)).toBeVisible();
  await changelog(page).getByTestId("changelog-close").click();
  await expect(changelog(page)).toHaveCount(0);
});

test("dragging the corner turns the page by hand and a drag from the back corner returns it", async ({ page }) => {
  await openHome(page);
  const before = await signature(page);
  const box = (await corner(page).boundingBox())!;
  const y = box.y + box.height / 2;
  const x0 = box.x + box.width / 2;
  const span = 0.75 * page.viewportSize()!.width;

  await page.mouse.move(x0, y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(x0 - (span * 0.65 * i) / 12, y);
  await expect(corner(page)).toHaveAttribute("data-state", "turning");
  expect(await page.locator(".sky").evaluate((el: HTMLElement) => el.style.transform)).toContain("rotateY(-");
  await page.waitForTimeout(250);
  await page.mouse.move(x0 - span * 0.65 - 1, y);
  await page.mouse.up();
  await expect(corner(page)).toHaveAttribute("data-state", "back", SETTLE);

  const back = (await page.getByTestId("backstage-back-corner").boundingBox())!;
  const bx = back.x + back.width / 2;
  const by = back.y + back.height / 2;
  await page.mouse.move(bx, by);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(bx + (span * 0.65 * i) / 12, by);
  await page.waitForTimeout(250);
  await page.mouse.move(bx + span * 0.65 + 1, by);
  await page.mouse.up();
  await expect(corner(page)).toHaveAttribute("data-state", "front", SETTLE);
  await expectUntouched(page, before);
});

test("a breaker switch changes the front of the page and is restored when it turns back", async ({ page }) => {
  await openHome(page);
  const before = await signature(page);
  const starVisibility = () => page.locator(".sky .star").first().evaluate((el) => getComputedStyle(el).visibility);
  expect(await starVisibility()).toBe("visible");

  await turnAround(page);
  const lamp = page.getByTestId("breaker-stars");
  await expect(lamp).toHaveAttribute("aria-checked", "true");
  await lamp.click();
  await expect(lamp).toHaveAttribute("aria-checked", "false");
  await expect(page.locator(".sky")).toHaveClass(/bs-stars-off/);
  expect(await starVisibility()).toBe("hidden");

  await page.getByTestId("breaker-house").click();
  await expect(page.locator(".sky")).toHaveClass(/bs-house/);

  await turnBack(page);
  expect(await starVisibility()).toBe("visible");
  await expectUntouched(page, before);
});

type Pose = { x: number; y: number; a: number };

const poseOf = (page: Page, id: string) =>
  page.getByTestId(`prop-${id}`).evaluate((el: HTMLElement): Pose | null => {
    const m = /translate\(([-\d.]+)px, ([-\d.]+)px\) rotate\(([-\d.]+)rad\)/.exec(el.style.transform);
    return m ? { x: Number(m[1]), y: Number(m[2]), a: Number(m[3]) } : null;
  });

async function settledPose(page: Page, id: string) {
  await expect(page.getByTestId(`prop-${id}`)).toHaveAttribute("data-resting", "true", SETTLE);
  return (await poseOf(page, id))!;
}

async function lift(page: Page, id: string, dy: number) {
  const box = (await page.getByTestId(`prop-${id}`).boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) await page.mouse.move(x, y - (dy * i) / 6);
  return { x, y: y - dy };
}

test("the props are real bodies: a ball thrown up comes back down and a shoved water jug tips over", async ({ page }) => {
  await openHome(page);
  await turnAround(page);
  await expect(page.getByTestId("prop-jug")).toHaveCSS("cursor", "grab");
  const start = await settledPose(page, "ball-teal");

  await lift(page, "ball-teal", 220);
  await page.mouse.up();
  await expect.poll(async () => (await poseOf(page, "ball-teal"))!.y, { intervals: [20] }).toBeLessThan(start.y - 120);
  const landed = await settledPose(page, "ball-teal");
  expect(landed.y).toBeGreaterThan(start.y - 5);

  const jug = await settledPose(page, "jug");
  expect(Math.abs(jug.a)).toBeLessThan(0.05);
  await page.getByTestId("prop-jug").focus();
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(120);
  }
  await expect.poll(async () => Math.abs((await poseOf(page, "jug"))!.a), { timeout: 10_000 }).toBeGreaterThan(0.9);
  await turnBack(page);
});

test("every breaker changes the set: the lamp dims it, the dust settles and the motors stop the props mid air", async ({ page }) => {
  await openHome(page);
  await turnAround(page);
  const table = page.locator(".bs-table");
  expect(await table.evaluate((el) => getComputedStyle(el).filter)).toBe("none");
  await page.getByTestId("breaker-stars").click();
  await expect.poll(() => table.evaluate((el) => getComputedStyle(el).filter)).toContain("brightness");

  const dust = page.getByTestId("backstage-dust");
  await expect(dust).toHaveCSS("opacity", "1");
  await page.getByTestId("breaker-dust").click();
  await expect(dust).toHaveCSS("opacity", "0");

  const start = await settledPose(page, "ball-red");
  await page.getByTestId("breaker-motion").click();
  await expect.poll(() => page.locator(".bs-orb").first().evaluate((el) => getComputedStyle(el).translate)).not.toBe("none");
  await lift(page, "ball-red", 150);
  await page.mouse.up();
  await page.waitForTimeout(800);
  const hung = (await poseOf(page, "ball-red"))!;
  expect(hung.y).toBeLessThan(start.y - 100);
  await page.waitForTimeout(500);
  expect((await poseOf(page, "ball-red"))!.y).toBeCloseTo(hung.y, 1);

  await page.getByTestId("breaker-motion").click();
  await expect.poll(async () => (await poseOf(page, "ball-red"))!.y).toBeGreaterThan(hung.y + 80);
  await turnBack(page);
});

test("the set carries no instructions", async ({ page }) => {
  await openHome(page);
  await turnAround(page);
  await expect(rig(page).getByText(/turn it back|reset/i)).toHaveCount(0);
  await turnBack(page);
});

for (const [width, height] of [
  [1440, 900],
  [1280, 800],
  [390, 844],
  [320, 568],
]) {
  test.describe(`at ${width}x${height}`, () => {
    test.use({ viewport: { width, height } });

    test("labels and breakers are readable, uncovered and on screen", async ({ page }) => {
      await openHome(page);
      await turnAround(page);
      const report = await page.evaluate(() => {
        const box = (el: Element) => el.getBoundingClientRect();
        const hits = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        const cover = [...document.querySelectorAll(".bs-orb, .bs-motor")].map(box);
        return {
          headers: [...document.querySelectorAll(".bs-header-label")].map((el) => {
            const r = box(el);
            return { left: r.left, right: r.right, covered: cover.some((c) => hits(r, c)) };
          }),
          curtains: [...document.querySelectorAll(".bs-curtain-label")].map((el) => [box(el).left, box(el).right]),
          breakers: [...document.querySelectorAll(".bs-breaker-label")].map((el) => {
            const r = box(el);
            return { size: parseFloat(getComputedStyle(el).fontSize), left: r.left, right: r.right, top: r.top, bottom: r.bottom };
          }),
        };
      });
      for (const h of report.headers) expect(h).toMatchObject({ covered: false });
      for (const h of report.headers) expect(h.left >= 0 && h.right <= width).toBe(true);
      for (const [left, right] of report.curtains) expect(left >= 0 && right <= width).toBe(true);
      expect(report.breakers).toHaveLength(4);
      for (const b of report.breakers) {
        expect(b.size).toBeGreaterThanOrEqual(10);
        expect(b.left >= 0 && b.right <= width && b.top >= 0 && b.bottom <= height).toBe(true);
      }
      await expect(page.getByTestId("backstage-stage-door")).toBeInViewport({ ratio: 0.9 });
      await turnBack(page);
    });
  });
}

const STILL = { offset: [0, 0, 0], yaw: 0, pitch: 0, velocity: [0, 0, 0] };

async function recordPushes(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __pushed: unknown[] };
    w.__pushed = [];
    const push = history.pushState.bind(history);
    history.pushState = (state, unused, url) => {
      w.__pushed.push(structuredClone(state));
      push(state, unused, url);
    };
  });
  return () => page.evaluate(() => (window as unknown as { __pushed: { handoff?: unknown }[] }).__pushed.map((s) => s?.handoff ?? null));
}

test("the stage door's padlock rattles empty handed, opens for the Moon Key taken from the pocket, and the door hands off to the moon, and leaving cleans up everything", async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("__locksShut")) return;
    sessionStorage.setItem("__locksShut", "1");
    localStorage.setItem("locks", JSON.stringify({ v: 1, open: [] }));
  });
  const pushed = await recordPushes(page);
  await openHome(page);
  await turnAround(page);
  const lock = page.getByTestId("lock-stage-door");
  await expect(lock).toHaveAttribute("data-lock", "shut");
  await page.getByTestId("backstage-stage-door").click();
  await expect(page.locator(".bs-doorwall")).toHaveAttribute("data-door", "shut");
  await expect(page.getByTestId("pocket")).toHaveCSS("visibility", "visible");
  await page.getByTestId("pocket-pouch").click();
  await page.getByTestId("pocket-item-key:moon").click();
  await page.getByTestId("backstage-stage-door").hover();
  await expect(lock).toHaveAttribute("data-lock", "awake");
  await page.getByTestId("backstage-stage-door").click();
  await expect(page.locator(".bs-doorwall")).toHaveAttribute("data-door", "open");
  await expect(page.getByTestId("pocket")).toHaveCSS("visibility", "hidden");
  await page.waitForURL("**/moon", SETTLE);
  expect(await pushed()).toContainEqual({ edge: "stage-door", ...STILL });
  expect(await page.evaluate(() => document.querySelectorAll(".bs-own, .bs-rig, .bs-hall").length)).toBe(0);
  expect(await page.evaluate(() => document.querySelector("[class*=bs-turning]"))).toBeNull();

  await page.goBack();
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
  await expect(corner(page)).toHaveAttribute("data-state", "front");
  expect(await leftovers(page)).toEqual({ own: ["backstage-corner"], rootClasses: [], rootStyle: null, wings: null });
});

test("coming back through the stage door lands backstage with the door swinging shut", { tag: "@realtime" }, async ({ page }) => {
  await page.goto("/pocket-test");
  await page.evaluate((still) => {
    const state = { handoff: { edge: "stage-door", ...still } };
    history.pushState(state, "", "/");
    dispatchEvent(new PopStateEvent("popstate", { state }));
  }, STILL);
  await expect(corner(page)).toHaveAttribute("data-state", "back", SETTLE);
  await expect(rig(page)).toHaveAttribute("data-state", "back");
  await expect(page.locator(".bs-doorwall")).toHaveAttribute("data-door", "closing");
  await expect(page.locator(".bs-doorwall")).toHaveAttribute("data-door", "shut", SETTLE);
  expect(await page.evaluate(() => (history.state as { handoff?: unknown } | null)?.handoff ?? null)).toBeNull();
  await turnBack(page);
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
});

test("a stage door swing that gets cancelled, or left mid swing, ends quietly", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __swings: Animation[] };
    w.__swings = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, ...args: Parameters<Element["animate"]>) {
      const a = animate.apply(this, args);
      if (this.matches("[data-testid=backstage-stage-door]")) {
        a.pause();
        w.__swings.push(a);
      }
      return a;
    };
  });
  const swing = (n: number) => page.evaluate((n) => (window as unknown as { __swings: Animation[] }).__swings[n]?.playState, n);
  await page.goto("/pocket-test");
  await page.evaluate((still) => {
    const state = { handoff: { edge: "stage-door", ...still } };
    history.pushState(state, "", "/");
    dispatchEvent(new PopStateEvent("popstate", { state }));
  }, STILL);
  await expect(page.locator(".bs-doorwall")).toHaveAttribute("data-door", "closing", SETTLE);
  await expect(rig(page)).toHaveAttribute("data-state", "back", SETTLE);
  expect(await swing(0)).toBe("paused");
  await page.evaluate(() => (window as unknown as { __swings: Animation[] }).__swings[0].cancel());
  await expect(page.locator(".bs-doorwall")).toHaveAttribute("data-door", "shut");
  await page.getByTestId("backstage-stage-door").click();
  await expect(page.locator(".bs-doorwall")).toHaveAttribute("data-door", "open");
  expect(await swing(1)).toBe("paused");
  const halted = await page.evaluate(() => {
    dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    return [(window as unknown as { __swings: Animation[] }).__swings[1].playState, document.querySelector("[data-testid=backstage]")?.getAttribute("data-state")];
  });
  expect(halted).toEqual(["idle", "turning"]);
  await expect(page.locator(".bs-doorwall")).toHaveAttribute("data-door", "shut");
  await expect(corner(page)).toHaveAttribute("data-state", "front", SETTLE);
  expect(new URL(page.url()).pathname).toBe("/");
  expect(await page.evaluate(() => document.querySelectorAll(".bs-rig, .bs-hall").length)).toBe(0);
});

test("the stage door round trip: through to the moon's catwalk and back through the same door", async ({ page }) => {
  test.slow();
  const pushed = await recordPushes(page);
  await openHome(page);
  await turnAround(page);
  await page.evaluate(() => (window as unknown as { __pocket: { hold(id: string): void } }).__pocket.hold("key:moon"));
  await page.getByTestId("backstage-stage-door").click();
  await page.waitForURL("**/moon", SETTLE);
  const moon = page.getByTestId("moon-world");
  await expect(moon).toHaveAttribute("data-place", "loft", SETTLE);
  await expect(moon).toHaveAttribute("data-grounded", "true", SETTLE);
  await page.keyboard.down("KeyS");
  await page.waitForURL((url) => url.pathname === "/", SETTLE);
  await page.keyboard.up("KeyS");
  expect((await pushed()).filter((h) => (h as { edge?: string } | null)?.edge === "stage-door")).toHaveLength(2);
  await expect(corner(page)).toHaveAttribute("data-state", "back", SETTLE);
  await expect(rig(page)).toHaveAttribute("data-state", "back");
  await expect(page.locator(".bs-doorwall")).toHaveAttribute("data-door", "shut", SETTLE);
  await turnBack(page);
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
});

test("stops polling the tally once the page faces front again", async ({ page }) => {
  const reads: number[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === `${DEV_COUNTER_PATH}/get/highfive`) reads.push(Date.now());
  });
  await openHome(page);
  await turnAround(page);
  await expect.poll(() => reads.length).toBeGreaterThanOrEqual(2);
  await turnBack(page);
  const settled = reads.length;
  await page.waitForTimeout(11_000);
  expect(reads.length).toBe(settled);
});

test("the swing pauses while the tab is hidden and finishes when it returns", { tag: "@realtime" }, async ({ page }) => {
  await openHome(page);
  const setHidden = (hidden: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, "hidden", { value: hidden, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  const transform = () => page.locator(".sky").evaluate((el: HTMLElement) => el.style.transform);
  await corner(page).focus();
  await page.keyboard.press("Enter");
  const angle = async () => -Number(/rotateY\(([^)]*)rad\)/.exec(await transform())?.[1]);
  await expect.poll(async () => (await angle()) > 0.05 && (await angle()) < 2.8, { intervals: [10] }).toBe(true);
  await setHidden(true);
  const paused = await transform();
  await page.waitForTimeout(600);
  expect(await transform()).toBe(paused);
  await setHidden(false);
  await expect(corner(page)).toHaveAttribute("data-state", "back", SETTLE);
  await turnBack(page);
});

test("an open changelog makes the corner politely unavailable", async ({ page }) => {
  await openHome(page);
  await navButton(page, "changelog").click();
  await expect(changelog(page)).toBeVisible();
  await expect(corner(page)).toHaveAttribute("aria-hidden", "true");
  expect(await corner(page).evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
  await changelog(page).getByTestId("changelog-close").click();
  await expect(corner(page)).toHaveAttribute("aria-hidden", "false");
  await turnAround(page);
  await turnBack(page);
});

test("party mode turns around with the party still going", async ({ page }) => {
  await openHome(page);
  await navButton(page, "party").click();
  await expect(page.getByTestId("party-container")).toBeAttached();
  await turnAround(page);
  await turnBack(page);
  await expect(page.getByTestId("party-container")).toBeAttached();
  await navButton(page, "party").click();
  await expect(page.getByTestId("party-container")).toHaveCount(0);
});

test("the cord and the planets stand aside while the page is turned around", async ({ page }) => {
  const cord = page.locator('[data-collapse="cord"]');
  await openHome(page);
  await expect(cord).toHaveAttribute("data-available", "true");
  await turnAround(page);
  await expect(cord).toHaveAttribute("data-available", "false");
  await page.getByTestId("collapse-cord").evaluate((el: HTMLElement) => el.click());
  await page.waitForTimeout(600);
  await expect(cord).toHaveAttribute("data-state", "idle");
  await expect(page.locator('[data-collapse="scene"]')).toHaveCount(0);
  const moon = (await page.getByTestId("moon").boundingBox())!;
  await page.mouse.move(moon.x + moon.width / 2, moon.y + moon.height / 2);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => document.documentElement.style.cursor)).toBe("");
  await expect(page.getByTestId("destination-moon")).toHaveAttribute("tabindex", "-1");
  await expect(page.getByTestId("pocket")).toHaveCSS("visibility", "hidden");
  await page.getByTestId("destination-moon").evaluate((el: HTMLElement) => el.click());
  await page.waitForTimeout(900);
  await expect(page).toHaveURL("/");
  await turnBack(page);
  await expect(cord).toHaveAttribute("data-available", "true");
  await expect(page.getByTestId("pocket")).toHaveCSS("visibility", "visible");
});

test("resizing while the page is turned keeps the set in order and the page comes back untouched", async ({ page }) => {
  await openHome(page);
  const before = await signature(page);
  await turnAround(page);
  const planetStates = () =>
    page.evaluate(() => ["moon", "planet-ring", "planet-berry"].map((id) => document.querySelector(`[data-testid=${id}]`)!.getAttribute("data-state")));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  expect(await planetStates()).toEqual(["home", "home", "home"]);
  await page.waitForTimeout(1200);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(300);
  expect(await planetStates()).toEqual(["home", "home", "home"]);
  await expect(page.getByText("CARD, MOONLIT")).toBeAttached({ timeout: 10_000 });
  await turnBack(page);
  await expectUntouched(page, before);
});

test("a recursive page turns around and comes back untouched", async ({ page }) => {
  await openHome(page, "/?recursion=2");
  const before = await signature(page);
  await turnAround(page);
  await turnBack(page);
  await expectUntouched(page, before);
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("cuts to the back through a blackout instead of swinging", async ({ page }) => {
    await openHome(page);
    const before = await signature(page);
    await page.evaluate(() => {
      const angles = new Set<string>();
      Object.assign(window, { __bsAngles: angles });
      const sky = document.querySelector<HTMLElement>(".sky")!;
      new MutationObserver(() => angles.add(/rotateY\(([^)]*)\)/.exec(sky.style.transform)?.[1] ?? "none")).observe(sky, { attributeFilter: ["style"] });
    });
    await corner(page).click();
    await expect(corner(page)).toHaveAttribute("data-state", "back", { timeout: 10_000 });
    expect(await page.locator(".sky").evaluate((el: HTMLElement) => el.style.transform)).toContain("rotateY(-3.14159rad)");
    expect(await page.evaluate(() => [...(window as unknown as { __bsAngles: Set<string> }).__bsAngles].sort())).toEqual(["-3.14159rad", "0rad"]);
    await page.keyboard.press("Escape");
    await expect(corner(page)).toHaveAttribute("data-state", "front", { timeout: 10_000 });
    await expectUntouched(page, before);
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("tapping the corner turns the page around and tapping the back corner returns it", async ({ page }) => {
    await openHome(page);
    const before = await signature(page);
    await expect(corner(page)).toBeInViewport();
    await corner(page).tap();
    await expect(corner(page)).toHaveAttribute("data-state", "back", SETTLE);
    await expect(page.getByTestId("backstage-stage-door")).toBeInViewport();
    await expect(page.getByTestId("breaker-stars")).toBeInViewport();
    await page.getByTestId("backstage-back-corner").tap();
    await expect(corner(page)).toHaveAttribute("data-state", "front", SETTLE);
    await expectUntouched(page, before);
    await page.getByRole("button", { name: "Clap", exact: true }).tap();
    await expect(page.getByText(`${HIGH_FIVES_AFTER.toLocaleString("en-US")} global claps`)).toBeVisible();
  });
});
