import { test, expect } from "../support/fixtures";
import { openHome, secretMessage, settled } from "../support/site";
import type { Page } from "@playwright/test";

const highFive = (page: Page) => page.getByRole("button", { name: "Clap", exact: true });
const fired = (page: Page) => page.evaluate(() => (window as any).__sfx.fired as string[]);
const heard = async (page: Page, id: string) => (await fired(page)).filter((s) => s === id).length;
const RUNGS = [25, 100, 400, 1600, 6400, 25_600].map((n) => `high-five-${n}`);
const from = (page: Page, n: number, items: string[] = []) =>
  page.addInitScript(
    ([n, items, rungs]) => {
      if (localStorage.getItem("high-fives") !== null) return;
      localStorage.setItem("high-fives", String(n));
      localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
      if (items.length) localStorage.setItem("pocket", JSON.stringify({ v: 1, items, found: [...items, ...rungs], held: null }));
    },
    [n, items, RUNGS] as const,
  );

test("25,600 puts an arrow beside Clap that steps through fifty skins, and a press uses the one picked", async ({ page }) => {
  await from(page, 25_599);
  await openHome(page);
  const next = page.getByTestId("clap-skin-next");
  await expect(next).toHaveCount(0);
  await highFive(page).click();
  await expect(secretMessage(page).filter({ hasText: "Clap Skins" })).toHaveText("You got Clap Skins");
  await expect(next).toHaveAttribute("data-skin", "confetti");
  await expect(page.getByTestId("clap-skins")).toHaveCount(0);
  await page.getByTestId("auto-clapper").click();

  await next.click();
  await expect(next).toHaveAttribute("data-skin", "sparks");
  await expect(page.getByTestId("clap-skin-name")).toHaveText("Sparks 2/50");
  await expect(page.getByTestId("clap-skin-name")).not.toHaveClass(/opacity-0/);
  await expect.poll(() => heard(page, "clap.sparks")).toBe(1);
  await expect(page.getByTestId("clap-skin-burst")).toHaveAttribute("data-effect", "sparks");
  await expect(page.getByTestId("clap-skin-name")).toHaveClass(/opacity-0/, { timeout: 4000 });

  await next.click();
  await next.click();
  await expect(next).toHaveAttribute("data-skin", "stars");
  await next.press("ArrowLeft");
  await expect(next).toHaveAttribute("data-skin", "petals");
  await expect(next).toHaveAccessibleName("Next clap skin, now Petals, 3 of 50");

  await page.reload();
  await expect(next).toHaveAttribute("data-skin", "petals");
  await page.waitForTimeout(150);
  const before = await heard(page, "clap.petals");
  await highFive(page).click();
  await expect.poll(() => heard(page, "clap.petals")).toBeGreaterThan(before);
  expect(await fired(page)).not.toContain("/sounds/clap.mp3");
  const burst = page.getByTestId("clap-skin-burst");
  await expect(burst).toHaveAttribute("data-effect", "petals");
  await expect.poll(async () => Number(await burst.getAttribute("data-pieces"))).toBeGreaterThan(0);
});

test("owned Quiet Mittens are on without holding them: mitten cursors, a soft clap that counts ten, and a switch to take them off", async ({ page }) => {
  await from(page, 30_000, ["quiet-power-mittens"]);
  await openHome(page, "/", null);
  const mittens = page.getByTestId("mittens-toggle");
  await expect(mittens).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("style[data-mitten-cursors]")).toHaveCount(1);
  await highFive(page).hover();
  const dressed = page.locator('[data-high-five][data-mitten-cursor="pointer"], [data-high-five] [data-mitten-cursor="pointer"]');
  await expect(dressed).toHaveCount(1);
  expect(await dressed.evaluate((el) => getComputedStyle(el).cursor)).toMatch(/^url\("data:image\/svg\+xml,.*"\) 17 3, pointer$/);
  await page.getByText(/global claps$/).hover();
  await expect(page.getByText(/global claps$/)).toHaveAttribute("data-mitten-cursor", "default");

  await highFive(page).click();
  await expect(page.getByTestId("my-high-fives")).toContainText("30,010 yours ×10");
  await expect.poll(() => heard(page, "clap.confetti.soft")).toBe(1);
  expect(await heard(page, "/sounds/clap.mp3")).toBe(0);

  await mittens.click();
  await expect(mittens).toHaveAttribute("aria-checked", "false");
  await expect(page.locator("style[data-mitten-cursors]")).toHaveCount(0);
  await expect(page.locator("[data-mitten-cursor]")).toHaveCount(0);
  await highFive(page).click();
  await expect(page.getByTestId("my-high-fives")).toContainText("30,011 yours");
  await expect.poll(() => heard(page, "/sounds/clap.mp3")).toBeGreaterThan(0);

  await page.reload();
  await expect(mittens).toHaveAttribute("aria-checked", "false");
  await mittens.click();
  await expect(mittens).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("style[data-mitten-cursors]")).toHaveCount(1);
});

const SIZES: [number, number][] = [
  [360, 800],
  [375, 667],
  [390, 844],
  [414, 896],
  [430, 932],
  [480, 854],
  [600, 960],
  [768, 1024],
  [820, 1180],
  [1024, 768],
  [1024, 1366],
  [1280, 720],
  [1280, 800],
  [1440, 900],
  [1680, 1050],
  [1920, 1080],
  [2560, 1440],
];
const SHOTS = process.env.SKINS_SHOTS;

test("at every screen size the mitten switch, the skin arrow and its name sit beside Clap, inside the card, clear of every line of text", { tag: "@realtime" }, async ({ page }) => {
  test.setTimeout(90_000);
  await from(page, 30_000, ["quiet-power-mittens"]);
  await openHome(page, "/", null);
  const next = page.getByTestId("clap-skin-next");
  const rows: string[] = [];
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await settled(page, "[data-testid=blurb]");
    await highFive(page).evaluate((el) => el.scrollIntoView({ block: "center" }));
    await settled(page, "[data-high-five]");
    const was = await next.getAttribute("data-skin");
    const away = (await page.getByText(/global claps$/).boundingBox())!;
    await next.click({ force: true });
    await page.mouse.move(away.x + 4, away.y + away.height / 2);
    await expect(next, `${width}x${height}`).not.toHaveAttribute("data-skin", was!);
    await settled(page, "[data-testid=clap-skin-name]");
    const m = await page.evaluate(() => {
      const box = (el: Element) => {
        const r = el.getBoundingClientRect();
        return { l: r.left, t: r.top, r: r.right, b: r.bottom };
      };
      const clap = document.querySelector("[data-high-five]")!;
      const mine = [document.querySelector('[data-testid="mittens-toggle"]')!, document.querySelector('[data-testid="clap-skin-next"]')!, document.querySelector('[data-testid="clap-skin-name"]')!];
      const card = document.querySelector('[data-testid="blurb"]')!;
      const texts = [...card.querySelectorAll("*")]
        .filter((el) => !mine.some((m) => m.contains(el)) && !clap.contains(el) && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()))
        .map((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return [...range.getClientRects()].map((r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom, what: el.textContent!.trim().slice(0, 30) }));
        })
        .flat()
        .filter((r) => r.r > r.l && r.b > r.t);
      const shown = mine.map(box);
      const sunk = mine[2].classList.contains("translate-y-1") ? 4 : 0;
      shown[2] = { ...shown[2], t: shown[2].t - sunk, b: shown[2].b - sunk };
      return { clap: box(clap), mine: shown, card: box(card), texts, vw: innerWidth };
    });
    const [toggle, arrow, label] = m.mine;
    const cy = (b: { t: number; b: number }) => (b.t + b.b) / 2;
    const gap = (a: { l: number; t: number; r: number; b: number }, b: { l: number; t: number; r: number; b: number }) => Math.max(b.l - a.r, a.l - b.r, b.t - a.b, a.t - b.b);
    const nearest = Math.min(...m.mine.flatMap((b) => m.texts.map((t) => gap(b, t))));
    rows.push(`${width}x${height}: toggle gap ${(m.clap.l - toggle.r).toFixed(0)}px, arrow gap ${(arrow.l - m.clap.r).toFixed(0)}px, label to edge ${Math.min(label.l - m.card.l, m.card.r - label.r).toFixed(0)}px, nearest text ${nearest.toFixed(0)}px`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/sweep-${width}x${height}.png`, clip: { x: Math.max(0, (m.clap.l + m.clap.r) / 2 - 180), y: Math.max(0, m.clap.t - 90), width: Math.min(360, width), height: 200 } });
    const at = `${width}x${height}`;
    expect(m.clap.l - toggle.r, at).toBeGreaterThanOrEqual(4);
    expect(arrow.l - m.clap.r, at).toBeGreaterThanOrEqual(4);
    expect(Math.abs(cy(toggle) - cy(m.clap)), at).toBeLessThanOrEqual(2);
    expect(Math.abs(cy(arrow) - cy(m.clap)), at).toBeLessThanOrEqual(2);
    for (const b of m.mine) {
      expect(b.l, at).toBeGreaterThanOrEqual(m.card.l + 4);
      expect(b.r, at).toBeLessThanOrEqual(m.card.r - 4);
      expect(b.t, at).toBeGreaterThanOrEqual(m.card.t + 4);
      expect(b.r, at).toBeLessThanOrEqual(m.vw - 4);
    }
    const hit = m.texts.filter((t) => m.mine.some((b) => gap(b, t) < 2)).map((t) => t.what);
    expect(hit, at).toEqual([]);
  }
  console.log(rows.join("\n"));
});
