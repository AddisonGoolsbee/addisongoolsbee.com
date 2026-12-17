import { test, expect } from "../support/fixtures";
import { openHome, secretMessage } from "../support/site";
import type { Page } from "@playwright/test";
import { SEEDS } from "../../src/features/plant/mesh";

const highFive = (page: Page) => page.getByRole("button", { name: "Clap", exact: true });
const plant = (page: Page) => page.getByTestId("plant");
const from = (page: Page, n: number) =>
  page.addInitScript((n) => {
    if (localStorage.getItem("high-fives") !== null) return;
    localStorage.setItem("high-fives", String(n));
    localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
  }, n);
const point = (page: Page, part: string, k?: number) =>
  page.waitForFunction(([part, k]) => (window as any).__plant?.point(part, k ?? undefined), [part, k ?? null] as const).then((h) => h.jsonValue() as Promise<[number, number]>);
const fired = (page: Page) => page.evaluate(() => (window as any).__sfx.fired as string[]);
const claps = (page: Page) => page.evaluate(() => localStorage.getItem("high-fives"));

test("the Clappy Plant shows up at 25 high fives", async ({ page }) => {
  await from(page, 24);
  await openHome(page);
  await expect(plant(page)).toHaveCount(0);
  await highFive(page).click();
  await expect(secretMessage(page).filter({ hasText: "Clappy" })).toHaveText("You got the Clappy Plant");
  await expect(plant(page)).toHaveAttribute("data-leaves", "0");
  await expect(plant(page)).toHaveAttribute("data-height", "67");
});

test("the sprout waves its seed leaves once the toast is off it, and a seed leaf tap plays a note", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await from(page, 24);
  await page.addInitScript(() => {
    new MutationObserver(() => {
      const canvas = document.querySelector("[data-testid=plant]");
      if (!canvas?.hasAttribute("data-invited") || "__toastAtInvite" in window) return;
      const toast = document.querySelector<HTMLElement>("[data-testid=message]");
      (window as any).__toastAtInvite = toast?.style.opacity === "1" ? toast.textContent : "";
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-invited"] });
  });
  await openHome(page);
  await highFive(page).click();
  await expect(secretMessage(page).filter({ hasText: "Clappy" })).toHaveText("You got the Clappy Plant");
  await expect(plant(page)).toHaveAttribute("data-leaves", "0");
  await expect(plant(page)).toHaveAttribute("data-invited", "2", { timeout: 12_000 });
  expect(await page.evaluate(() => (window as any).__toastAtInvite)).not.toBe("You got the Clappy Plant");
  await expect(page.getByTestId("plant-note").first()).toBeAttached();
  expect(await fired(page)).not.toContain("plant.leaf");
  await expect(plant(page)).toHaveAttribute("data-acting", "0", { timeout: 8000 });
  const [x, y] = await point(page, "leaf", SEEDS[0]);
  await page.mouse.click(x, y);
  await expect.poll(() => fired(page)).toContain("plant.leaf");
  await expect(page.getByTestId("plant-note")).toHaveCount(1);
  await expect(plant(page)).not.toHaveAttribute("data-acting", "0");
  expect(await page.evaluate(() => (window as any).__jukebox.fresh())).toEqual([]);
  expect(await claps(page)).toBe("25");
});

for (const [name, viewport] of [
  ["laptop", { width: 1280, height: 800 }],
  ["phone", { width: 390, height: 844 }],
] as const) {
  test(`the sprout's first wave comes within half a second of the one reward toast fading on ${name}`, async ({ page }) => {
    test.setTimeout(40_000);
    await page.setViewportSize(viewport);
    await from(page, 24);
    await page.addInitScript(() => {
      const seen = ((window as any).__wave = { cleared: 0, invited: 0, toastUp: false, toasts: [] as string[] });
      let up = false;
      new MutationObserver(() => {
        const dock = document.querySelector<HTMLElement>("[data-testid=message]");
        const now = dock?.style.opacity === "1";
        if (now && dock?.textContent && seen.toasts.at(-1) !== dock.textContent) seen.toasts.push(dock.textContent);
        if (up && !now && !seen.invited) seen.cleared = performance.now();
        up = now;
        if (!seen.invited && document.querySelector("[data-testid=plant]")?.hasAttribute("data-invited")) {
          seen.invited = performance.now();
          seen.toastUp = up;
        }
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ["style", "data-invited"] });
    });
    await openHome(page);
    await highFive(page).click();
    await expect(secretMessage(page).filter({ hasText: "Clappy" })).toHaveText("You got the Clappy Plant");
    await expect(plant(page)).toHaveAttribute("data-invited", "2", { timeout: 15_000 });
    const wave = await page.evaluate(() => (window as any).__wave);
    expect(wave.toastUp).toBe(false);
    expect(wave.cleared).toBeGreaterThan(0);
    expect(wave.toasts).toEqual(["You got the Clappy Plant"]);
    expect(wave.invited - wave.cleared).toBeLessThan(300 + 500);
  });
}

test("a leaf unfurls at its count and is still there after a reload", async ({ page }) => {
  await from(page, 48);
  await openHome(page);
  await expect(plant(page)).toHaveAttribute("data-leaves", "1");
  await highFive(page).click();
  await expect(plant(page)).toHaveAttribute("data-leaves", "2");
  await expect(plant(page)).toHaveAttribute("data-unfurling", "0");
  expect(await page.evaluate(() => (window as any).__sfx.fired)).toContain("plant.bloop");
  await page.reload();
  await expect(plant(page)).toHaveAttribute("data-leaves", "2");
  await expect(plant(page)).toHaveAttribute("data-unfurling", "0");
  await expect(secretMessage(page).filter({ hasText: "Clappy" })).toHaveCount(0);
});

test("scrolling up climbs a plant taller than the screen and scrolling down comes back", async ({ page }) => {
  await from(page, 100_000);
  await openHome(page);
  await expect(plant(page)).toHaveAttribute("data-height", "2445");
  await page.mouse.move(1400, 450);
  await page.mouse.wheel(0, -800);
  await expect(plant(page)).toHaveAttribute("data-climb", "800");
  await expect(page.locator(".sky")).toHaveCSS("top", "800px");
  await page.mouse.wheel(0, -100_000);
  await expect.poll(async () => Number(await plant(page).getAttribute("data-climb"))).toBeGreaterThan(1500);
  await page.mouse.wheel(0, 100_000);
  await expect(plant(page)).toHaveAttribute("data-climb", "0");
  await expect(page.locator(".sky")).toHaveCSS("top", "0px");
});

test("tapping a leaf plays a note, tapping the pot rings it, and neither counts as a high five", async ({ page }) => {
  await from(page, 10_000);
  await openHome(page);
  await expect(plant(page)).toHaveAttribute("data-height", "900");
  await expect(plant(page)).toHaveAttribute("data-invited", "10");
  const [lx, ly] = await point(page, "leaf", 1);
  await page.mouse.click(lx, ly);
  await expect.poll(() => fired(page)).toContain("plant.leaf");
  await expect(plant(page)).not.toHaveAttribute("data-acting", "0");
  const [px, py] = await point(page, "pot");
  await page.mouse.click(px, py);
  await expect.poll(() => fired(page)).toContain("plant.pot");
  const [sx, sy] = await point(page, "stem");
  await page.mouse.click(sx, sy);
  await expect.poll(() => fired(page)).toContain("plant.rustle");
  expect(await claps(page)).toBe("10000");
  await expect(plant(page)).toHaveAttribute("data-acting", "0", { timeout: 8000 });
});

test("the finger cursor shows over the plant, and double clicking a leaf selects no text", async ({ page }) => {
  await from(page, 10_000);
  await openHome(page);
  const cursor = () => page.evaluate(() => document.documentElement.style.cursor);
  const [lx, ly] = await point(page, "leaf", 2);
  await page.mouse.move(lx - 400, ly);
  expect(await cursor()).toBe("");
  await page.mouse.move(lx, ly);
  expect(await cursor()).toBe("pointer");
  await page.mouse.dblclick(lx, ly);
  expect(await page.evaluate(() => String(getSelection()))).toBe("");
  await page.mouse.move(lx - 400, ly);
  expect(await cursor()).toBe("");
  const [px, py] = await point(page, "pot");
  await page.mouse.move(px, py);
  expect(await cursor()).toBe("pointer");
});

test("worn mittens turn to the pointing mitten over a leaf and back off it", async ({ page }) => {
  await from(page, 10_000);
  await page.addInitScript(() => {
    if (localStorage.getItem("pocket") === null) localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["quiet-power-mittens"], found: ["quiet-power-mittens"], held: null }));
  });
  await openHome(page);
  await expect(page.locator("style[data-mitten-cursors]")).toHaveCount(1);
  const [lx, ly] = await point(page, "leaf", 2);
  const mitten = () => page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.getAttribute("data-mitten-cursor"), [lx, ly] as const);
  await page.mouse.move(lx - 400, ly);
  await page.mouse.move(lx, ly);
  await expect.poll(mitten).toBe("pointer");
  await page.mouse.move(lx - 200, ly);
  await expect.poll(() => page.evaluate(() => document.querySelector('[data-mitten-cursor="pointer"]') === null)).toBe(true);
});

test("a clap in worn mittens bounces the plant and counts ten like any clap, and only its sound goes soft", async ({ page }) => {
  await from(page, 30);
  await page.addInitScript(() => {
    if (localStorage.getItem("pocket") === null) localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["quiet-power-mittens"], found: ["quiet-power-mittens", "high-five-25"], held: null }));
  });
  await openHome(page);
  await point(page, "pot");
  const bounces = () => page.evaluate(() => (window as any).__plant.bounces() as number);
  const before = await bounces();
  await highFive(page).click();
  await expect.poll(bounces).toBe(before + 1);
  expect(await claps(page)).toBe("40");
  await expect.poll(() => fired(page).then((f) => f.filter((id) => id.startsWith("clap.")))).toEqual(["clap.confetti.soft"]);
});

test("the dew leaf drops a splash, and the paper leaf folds into a plane and flies off", async ({ page }) => {
  await from(page, 10_000);
  await openHome(page);
  await page.getByTestId("blurb").evaluate((el) => (el.style.visibility = "hidden"));
  const [dx, dy] = await point(page, "leaf", 13);
  await page.mouse.click(dx, dy);
  await expect(page.getByTestId("plant-drop")).toHaveCount(1);
  await expect.poll(() => fired(page)).toContain("plant.plip");
  const [fx, fy] = await point(page, "leaf", 38);
  await page.mouse.click(fx, fy);
  await expect(page.getByTestId("paper-plane")).toHaveCount(1);
  await expect.poll(() => fired(page)).toContain("plant.fold");
  expect(await claps(page)).toBe("10000");
});

test("the plant never takes a click meant for the card in front of it, and its waving leaves stay silent", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await from(page, 100_000);
  await openHome(page);
  await expect(plant(page)).toHaveAttribute("data-height", "2445");
  await expect(plant(page)).toHaveAttribute("data-invited", /^[1-9]/);
  await expect(page.getByTestId("plant-note").first()).toBeAttached();
  // This click unlocks the Auto Clapper, which then claps on its own, so read the count the click itself left.
  await page.evaluate(() => window.addEventListener("pointerdown", () => ((window as any).__clicked = localStorage.getItem("high-fives")), { once: true }));
  await highFive(page).click();
  await expect.poll(() => page.evaluate(() => (window as any).__clicked)).toBe("100001");
  await expect(page.getByTestId("plant-note")).toHaveCount(0);
  expect(await fired(page)).not.toContain("plant.leaf");
});

for (const [name, viewport] of [
  ["desktop", { width: 1440, height: 900 }],
  ["phone", { width: 390, height: 844 }],
] as const) {
  test(`a grown plant rises straight up behind the card on ${name}, never over it`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await from(page, 3_000);
    await openHome(page);
    await expect(plant(page)).toHaveAttribute("data-entering", "0");
    const behind = () =>
      page.evaluate(() => {
        const canvas = document.querySelector<HTMLCanvasElement>("[data-testid=plant]")!;
        const box = canvas.getBoundingClientRect();
        const card = document.querySelector("[data-testid=blurb]")!;
        const r = card.getBoundingClientRect();
        const copy = Object.assign(document.createElement("canvas"), { width: canvas.width, height: canvas.height });
        const g = copy.getContext("2d")!;
        g.drawImage(canvas, 0, 0);
        const d = g.getImageData(0, 0, canvas.width, canvas.height).data;
        const s = canvas.width / box.width;
        const hits: [number, number][] = [];
        for (let i = 3; i < d.length && hits.length < 40; i += 4 * 7) {
          if (d[i] <= 8) continue;
          const x = box.left + (((i - 3) / 4) % canvas.width) / s;
          const y = box.top + Math.floor((i - 3) / 4 / canvas.width) / s;
          if (x > r.left + 20 && x < r.right - 20 && y > r.top + 20 && y < r.bottom - 20) hits.push([x, y]);
        }
        const layer = canvas.parentElement!;
        layer.style.pointerEvents = canvas.style.pointerEvents = "auto";
        const over = hits.filter(([x, y]) => {
          const stack = document.elementsFromPoint(x, y);
          return stack.indexOf(canvas) < stack.findIndex((el) => card.contains(el));
        }).length;
        layer.style.pointerEvents = canvas.style.pointerEvents = "";
        return { under: hits.length > 0, over };
      });
    await expect.poll(behind).toEqual({ under: true, over: 0 });
  });
}

for (const [name, viewport] of [
  ["laptop", { width: 1280, height: 800 }],
  ["phone", { width: 390, height: 844 }],
] as const) {
  test(`a young plant sits whole in the corner, waves its leaves at you, and shows a note for each tap on ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await from(page, 100);
    await openHome(page);
    await expect(plant(page)).toHaveAttribute("data-leaves", "4");
    await expect(plant(page)).not.toHaveAttribute("data-invited", "0");
    await expect(page.getByTestId("plant-note").first()).toBeAttached();
    await expect(plant(page)).toHaveAttribute("data-acting", "0", { timeout: 8000 });
    const ink = await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>("[data-testid=plant]")!;
      const box = canvas.getBoundingClientRect();
      const copy = Object.assign(document.createElement("canvas"), { width: canvas.width, height: canvas.height });
      const g = copy.getContext("2d")!;
      g.drawImage(canvas, 0, 0);
      const d = g.getImageData(0, 0, canvas.width, canvas.height).data;
      let lo = Infinity;
      let hi = -1;
      for (let i = 3; i < d.length; i += 4)
        if (d[i] > 8) {
          const x = ((i - 3) / 4) % canvas.width;
          lo = Math.min(lo, x);
          hi = Math.max(hi, x);
        }
      const s = canvas.width / box.width;
      return { left: box.left + lo / s, right: box.left + (hi + 1) / s };
    });
    expect(ink.left).toBeGreaterThan(2);
    expect(ink.right).toBeLessThan(viewport.width - 2);
    await expect(page.getByTestId("plant-note")).toHaveCount(0);
    const [lx, ly] = await point(page, "leaf", 2);
    await page.mouse.click(lx, ly);
    await expect(page.getByTestId("plant-note")).toHaveCount(1);
    await expect.poll(() => fired(page)).toContain("plant.leaf");
  });
}
