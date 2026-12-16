import type { Locator, Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { nameEl, navButton, openHome, waitForEntrance } from "../support/site";
import { HOME_HEAD } from "../../src/features/portrait/head";
import { FRAMES, layout, MOON, moonShape, toyCapsules } from "../../src/features/space/layout";

const toys = ["moon", "planet-ring", "planet-berry"];
const wrapperOf = (page: Page, id: string) => page.locator(`div:has(> [data-testid="${id}"])`);

async function center(locator: Locator) {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function ready(page: Page) {
  await openHome(page);
  await waitForEntrance(page);
  for (const id of toys) await expect(page.getByTestId(id)).toHaveAttribute("data-state", "home");
}

async function park(page: Page, id: string, target: Locator) {
  const { x, y } = await center(target);
  const size = (await wrapperOf(page, id).boundingBox())!.width;
  await page.addStyleTag({
    content: `div:has(> [data-testid="${id}"]) { left: ${x - size / 2}px !important; top: ${y - size / 2}px !important; }`,
  });
  await expect.poll(async () => Math.round((await center(page.getByTestId(id))).x)).toBe(Math.round(x));
}

async function steadyHand(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const start = Date.now() / 1000;
  let n = 0;
  return (type: "mousePressed" | "mouseMoved" | "mouseReleased", x: number, y: number) =>
    cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, timestamp: start + n++ * 0.016 });
}

for (const [name, viewport] of [
  ["desktop", { width: 1440, height: 900 }],
  ["phone", { width: 390, height: 844 }],
] as const) {
  test(`every home planet draws above the portrait and below the card, and the moon starts at the top right of his head on ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await ready(page);
    const layers = await page.evaluate((ids) => {
      const z = (el: Element | null) => Number(getComputedStyle(el!).zIndex);
      return {
        planets: ids.map((id) => z(document.querySelector(`[data-testid="${id}"]`)!.parentElement)),
        portrait: Math.max(z(document.querySelector("[data-party-plane]")), z(document.querySelector("[data-hat-plane]"))),
        card: z(document.querySelector("[data-testid=blurb]")),
      };
    }, toys);
    expect(new Set(layers.planets).size).toBe(1);
    expect(layers.planets[0]).toBeGreaterThan(layers.portrait);
    expect(layers.planets[0]).toBeLessThan(layers.card);
    const moon = await center(page.getByTestId("moon"));
    const face = await page.locator("img[data-portrait]").evaluate((img: HTMLImageElement) => {
      const r = img.getBoundingClientRect();
      const k = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight);
      const w = img.naturalWidth * k;
      const h = img.naturalHeight * k;
      return { left: r.left + (r.width - w) / 2, top: r.top + (r.height - h) / 2, w, h };
    });
    expect(moon.x).toBeGreaterThan(face.left + face.w * HOME_HEAD.cx);
    expect(moon.y).toBeLessThan(face.top + face.h / 4);
  });
}

const SWEEP = [
  [1280, 800], [1366, 768], [1440, 900], [1512, 982], [1536, 864], [1680, 1050], [1728, 1117], [1920, 1080], [2560, 1440],
  [1024, 768], [1180, 820], [820, 1180], [768, 1024], [430, 932], [390, 844], [375, 667], [360, 800],
] as const;

test("the resting moon and its moonlet's whole orbit never touch his head or hair at any common screen size", async ({ page }) => {
  test.setTimeout(120_000);
  await ready(page);
  for (const [width, height] of SWEEP) {
    await page.setViewportSize({ width, height });
    await expect(page.getByTestId("moon")).toHaveAttribute("data-state", "home", { timeout: 15_000 });
    const rest = async () => {
      const wrap = await wrapperOf(page, "moon").evaluate((el: HTMLElement) => ({ size: parseFloat(el.style.width), left: parseFloat(el.style.left), top: parseFloat(el.style.top) }));
      return moonShape({ x: wrap.left + wrap.size / 2, y: wrap.top + wrap.size / 2, r: wrap.size / MOON.frame });
    };
    const home = layout(width, height, false).moon;
    await expect.poll(async () => { const s = await rest(); return Math.hypot(s.x - home.x, s.y - home.y); }, { message: `${width}x${height}` }).toBeLessThan(1);
    const shape = await rest();
    const touching = await page.locator("img[data-portrait]").evaluate((img: HTMLImageElement, s) => {
      const r = img.getBoundingClientRect();
      const k = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight);
      const [w, h] = [img.naturalWidth * k, img.naturalHeight * k];
      const g = new OffscreenCanvas(innerWidth, innerHeight).getContext("2d")!;
      g.drawImage(img, r.left + (r.width - w) / 2, r.top + (r.height - h) / 2, w, h);
      const reach = Math.hypot(s.orbit[2] - s.x, s.orbit[3] - s.y) + s.moonlet;
      const x0 = Math.max(0, Math.floor(s.x - reach));
      const y0 = Math.max(0, Math.floor(s.y - reach));
      const box = g.getImageData(x0, y0, Math.ceil(reach * 2), Math.ceil(reach * 2));
      const [ax, ay, bx, by] = s.orbit;
      const toOrbit = (x: number, y: number) => {
        const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
        return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
      };
      let hits = 0;
      for (let j = 0; j < box.height; j++)
        for (let i = 0; i < box.width; i++) {
          if (box.data[(j * box.width + i) * 4 + 3] < 128) continue;
          const [x, y] = [x0 + i + 0.5, y0 + j + 0.5];
          if (Math.hypot(x - s.x, y - s.y) < s.body || toOrbit(x, y) < s.moonlet) hits++;
        }
      return hits;
    }, shape);
    expect(touching, `${width}x${height}`).toBe(0);
  }
});

for (const claps of [25, 1000])
  test(`the moon, ring and berry rest clear of a ${claps} clap Clappy Plant at every common screen size`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.addInitScript((n) => {
      localStorage.setItem("high-fives", String(n));
      localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
    }, claps);
    await ready(page);
    for (const [width, height] of SWEEP) {
      await page.setViewportSize({ width, height });
      await expect(page.getByTestId("plant")).toHaveAttribute("data-entering", "0", { timeout: 20_000 });
      const touching = async () => {
        for (const id of toys) if ((await page.getByTestId(id).getAttribute("data-state")) !== "home") return "moving";
        const shapes = [];
        for (const [id, key] of [["moon", "moon"], ["planet-ring", "ring"], ["planet-berry", "berry"]] as const) {
          const wrap = await wrapperOf(page, id).evaluate((el: HTMLElement) => ({ size: parseFloat(el.style.width), left: parseFloat(el.style.left), top: parseFloat(el.style.top) }));
          shapes.push(...toyCapsules(key, { x: wrap.left + wrap.size / 2, y: wrap.top + wrap.size / 2, r: wrap.size / FRAMES[key] }));
        }
        return page.evaluate((shapes) => {
          const canvas = document.querySelector<HTMLCanvasElement>("[data-testid=plant]")!;
          const box = canvas.getBoundingClientRect();
          const copy = Object.assign(document.createElement("canvas"), { width: canvas.width, height: canvas.height });
          const g = copy.getContext("2d")!;
          g.drawImage(canvas, 0, 0);
          const d = g.getImageData(0, 0, canvas.width, canvas.height).data;
          const sx = box.width / canvas.width;
          const sy = box.height / canvas.height;
          const near = ([ax, ay, bx, by, r]: number[], x: number, y: number) => {
            const vx = bx - ax;
            const vy = by - ay;
            const t = vx || vy ? Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy))) : 0;
            return Math.hypot(x - ax - t * vx, y - ay - t * vy) < r;
          };
          let hits = 0;
          for (let j = 0; j < canvas.height; j++)
            for (let i = 0; i < canvas.width; i++) {
              if (d[(j * canvas.width + i) * 4 + 3] <= 8) continue;
              const [x, y] = [box.left + (i + 0.5) * sx, box.top + (j + 0.5) * sy];
              if (shapes.some((s) => near(s, x, y))) hits++;
            }
          return hits;
        }, shapes);
      };
      await expect.poll(touching, { message: `${width}x${height} at ${claps} claps`, timeout: 15_000 }).toBe(0);
    }
  });

test.describe("desktop", () => {
  for (const id of toys) {
    test(`${id} draws something`, { tag: "@draw" }, async ({ page }) => {
      await ready(page);
      const wrapper = wrapperOf(page, id);
      await page.mouse.move(0, 0);
      const drawn = await wrapper.screenshot({ animations: "disabled" });
      await page.getByTestId(id).evaluate((el) => (el.style.visibility = "hidden"));
      const empty = await wrapper.screenshot({ animations: "disabled" });
      expect(drawn.equals(empty)).toBe(false);
    });
  }

  for (const id of ["planet-ring", "planet-berry", "moon"]) {
    test(`dragging ${id} throws it, and it rests where it stops`, async ({ page }) => {
      await ready(page);
      const toy = page.getByTestId(id);
      const home = await center(toy);
      const [sx, sy] = id === "moon" ? [1, -0.15] : [-1, 0.53];
      await page.mouse.move(home.x, home.y);
      const hand = await steadyHand(page);
      await hand("mousePressed", home.x, home.y);
      for (let i = 1; i <= 10; i++) await hand("mouseMoved", home.x + sx * i * 15, home.y + sy * i * 15);
      await expect(toy).toHaveAttribute("data-state", "held");
      await expect.poll(async () => Math.abs((await center(toy)).x - home.x)).toBeGreaterThan(100);
      for (let i = 1; i <= 3; i++) await hand("mouseMoved", home.x + sx * (150 + i * 30), home.y + sy * (150 + i * 30));
      await hand("mouseReleased", home.x + sx * 240, home.y + sy * 240);
      await expect(toy).toHaveAttribute("data-state", "flying");
      await page.mouse.move(5, 5);
      await expect(toy).toHaveAttribute("data-state", "rest", { timeout: 15_000 });
      const at = await center(toy);
      expect(Math.hypot(at.x - home.x, at.y - home.y)).toBeGreaterThan(150);
      const { width, height } = page.viewportSize()!;
      expect(at.x).toBeGreaterThan(0);
      expect(at.x).toBeLessThan(width);
      expect(at.y).toBeGreaterThan(0);
      expect(at.y).toBeLessThan(height);
      await page.waitForTimeout(1_000);
      const still = await center(toy);
      expect(Math.hypot(still.x - at.x, still.y - at.y)).toBeLessThan(1);
    });
  }

  test("a thrown moon still goes home to the top right of his head after the window changes size", async ({ page }) => {
    await ready(page);
    const moon = page.getByTestId("moon");
    const home = await center(moon);
    await page.mouse.move(home.x, home.y);
    const hand = await steadyHand(page);
    await hand("mousePressed", home.x, home.y);
    for (let i = 1; i <= 12; i++) await hand("mouseMoved", home.x + i * 20, home.y + i * 25);
    await hand("mouseReleased", home.x + 260, home.y + 320);
    await page.mouse.move(5, 5);
    await expect(moon).toHaveAttribute("data-state", "rest", { timeout: 15_000 });
    const resting = await center(moon);
    await page.setViewportSize({ width: 1920, height: 1200 });
    await page.waitForTimeout(500);
    const after = await center(moon);
    expect(Math.hypot(after.x - resting.x, after.y - resting.y)).toBeLessThan(2);
    await page.evaluate(() => dispatchEvent(new Event("site:reset")));
    await expect(moon).toHaveAttribute("data-state", "home", { timeout: 15_000 });
    const moonAt = await center(moon);
    const { moon: spot } = layout(1920, 1200, false);
    expect(Math.hypot(moonAt.x - spot.x, moonAt.y - spot.y)).toBeLessThan(2);
  });

  test("a planet let go behind the card comes out beside it, owns the pointer there, and still flies into its world", async ({ page }) => {
    await ready(page);
    const toy = page.getByTestId("planet-ring");
    const home = await center(toy);
    const name = await center(nameEl(page));
    const to = { x: name.x, y: name.y + 120 };
    await page.mouse.move(home.x, home.y);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(home.x + ((to.x - home.x) * i) / 12, home.y + ((to.y - home.y) * i) / 12);
    await expect.poll(async () => Math.hypot((await center(toy)).x - to.x, (await center(toy)).y - to.y)).toBeLessThan(20);
    const over = () => page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('[data-testid="blurb"]'), to);
    expect(await over()).toBe(true);
    await page.waitForTimeout(300);
    await page.mouse.up();
    await expect(toy).toHaveAttribute("data-state", "rest", { timeout: 15_000 });
    const at = await center(toy);
    expect(await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('[data-testid="blurb"]'), at)).toBe(false);
    await page.mouse.move(at.x, at.y);
    await expect.poll(() => page.evaluate(() => document.documentElement.style.cursor)).toBe("grab");
    await page.mouse.click(at.x, at.y);
    await expect(page).toHaveURL("/projects", { timeout: 15_000 });
  });

  test("clicking a planet makes it bounce on its way into its world", async ({ page }) => {
    await ready(page);
    const toy = page.getByTestId("planet-berry");
    const { x, y } = await center(toy);
    await page.mouse.click(x, y);
    await expect(toy).toHaveAttribute("data-state", "bouncing");
    await expect(page).toHaveURL("/arcade", { timeout: 15_000 });
  });

  test("hovering a planet shows a grab cursor and grows it", async ({ page }) => {
    await ready(page);
    const toy = page.getByTestId("planet-ring");
    const before = (await toy.boundingBox())!.width;
    const { x, y } = await center(toy);
    await page.mouse.move(x, y);
    await expect.poll(() => page.evaluate(() => document.documentElement.style.cursor)).toBe("grab");
    await expect.poll(async () => (await toy.boundingBox())!.width).toBeGreaterThan(before * 1.05);
    await page.mouse.move(5, 5);
    await expect.poll(() => page.evaluate(() => document.documentElement.style.cursor)).toBe("");
  });

  test("the card and nav keep their clicks when a planet is right behind them", async ({ page }) => {
    await ready(page);
    await park(page, "planet-ring", nameEl(page));
    await park(page, "planet-berry", navButton(page, "changelog"));
    const ring = page.getByTestId("planet-ring");
    const berry = page.getByTestId("planet-berry");

    const name = await center(nameEl(page));
    await page.mouse.move(name.x, name.y);
    expect(await page.evaluate(() => document.documentElement.style.cursor)).toBe("");
    await page.mouse.click(name.x, name.y);
    await expect(nameEl(page)).toHaveText("Sandwich");

    await navButton(page, "changelog").click();
    await expect(page.getByTestId("changelog")).toBeVisible();
    await page.waitForTimeout(300);
    await expect(ring).toHaveAttribute("data-state", "home");
    await expect(berry).toHaveAttribute("data-state", "home");
  });

  test("dragging across the card does not select its text", async ({ page }) => {
    await ready(page);
    const ring = await center(page.getByTestId("planet-ring"));
    const name = await center(nameEl(page));
    await page.mouse.move(ring.x, ring.y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(ring.x + ((name.x - ring.x) * i) / 10, ring.y + ((name.y - ring.y) * i) / 10);
    await page.mouse.up();
    expect(await page.evaluate(() => String(window.getSelection()))).toBe("");
  });

  test("planets glide to new spots in party mode and back", async ({ page }) => {
    await ready(page);
    const ring = page.getByTestId("planet-ring");
    const home = await center(ring);
    await ring.evaluate((el) => {
      const seen: string[] = ((window as unknown as { __ringStates: string[] }).__ringStates = []);
      new MutationObserver(() => seen.push(el.getAttribute("data-state") ?? "")).observe(el, { attributes: true, attributeFilter: ["data-state"] });
    });
    await navButton(page, "party").click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __ringStates: string[] }).__ringStates)).toContain("gliding");
    await expect(ring).toHaveAttribute("data-state", "home", { timeout: 15_000 });
    expect((await center(ring)).x).toBeLessThan(home.x - 300);
    await navButton(page, "party").click();
    await expect(ring).toHaveAttribute("data-state", "home", { timeout: 15_000 });
    expect(Math.abs((await center(ring)).x - home.x)).toBeLessThan(1);
  });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("a touch drag throws a planet and it stays where it lands", async ({ page }) => {
    await ready(page);
    const toy = page.getByTestId("planet-ring");
    const home = await center(toy);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    await touch("touchStart", home.x, home.y);
    for (let i = 1; i <= 8; i++) await touch("touchMove", home.x - i * 5, home.y - i * 25);
    await expect(toy).toHaveAttribute("data-state", "held");
    await expect.poll(async () => (await center(toy)).y).toBeLessThan(home.y - 100);
    await touch("touchEnd", 0, 0);
    await expect(toy).toHaveAttribute("data-state", "flying");
    await expect(toy).toHaveAttribute("data-state", "rest", { timeout: 15_000 });
    const at = await center(toy);
    expect(at.y).toBeLessThan(home.y - 100);
    expect(at.x).toBeGreaterThan(0);
    expect(at.y).toBeGreaterThan(0);
  });

  test("triple tapping the moon bounces it and leaves the secret field shut; triple tapping the portrait opens it", async ({ page }) => {
    await ready(page);
    const moon = page.getByTestId("moon");
    const { x, y } = await center(moon);
    for (let i = 0; i < 3; i++) await page.touchscreen.tap(x, y);
    await expect(moon).toHaveAttribute("data-state", "bouncing");
    const field = page.getByPlaceholder("Type secret here...");
    await expect(field).toBeHidden();
    const face = (await page.getByAltText("Addison", { exact: true }).first().boundingBox())!;
    for (let i = 0; i < 3; i++) await page.touchscreen.tap(face.x + face.width / 2, face.y + face.height * 0.75);
    await expect(field).toBeVisible();
    await expect(field).toBeFocused();
  });

});
