import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { DEFAULT_NAME, nameEl, openHome, portraits } from "../support/site";

type Switch = { name: string; portrait: RegExp; go: (page: Page) => Promise<unknown> };

const moves = (page: Page, fn: "toggleMoves" | "hideMoves", m: unknown[]) =>
  page.evaluate(async ([fn, m]) => ((await import("/src/secrets/look.ts" as string)) as typeof import("../../src/secrets/look"))[fn as "toggleMoves"](m as never), [fn, m] as const);

const STAND_IN = { name: "Stand In", blurb: "Howdy! Stand in.", portrait: "/images/initialWebsite.png" };

const PERSONAS: Record<string, Switch> = {
  default: { name: DEFAULT_NAME, portrait: /\/images\/profile\.webp$/, go: (page) => page.evaluate(async () => { const L: typeof import("../../src/secrets/look") = await import("/src/secrets/look.ts" as string); L.hideMoves(L.currentLooks().persona.map((e) => ({ channel: "persona" as const, id: e.id, data: {} }))); }) },
  sandwich: { name: "Sandwich", portrait: /\/images\/sandwiches\/(full\/)?\d+\.webp$/, go: (page) => nameEl(page).click() },
  printer: { name: "Printer", portrait: /\/images\/printer\.png$/, go: (page) => page.evaluate(() => dispatchEvent(new Event("beforeprint"))) },
  standin: { name: "Stand In", portrait: /\/images\/initialWebsite\.png$/, go: (page) => moves(page, "toggleMoves", [{ channel: "persona", id: "persona0", data: STAND_IN }]) },
};

async function shows(page: Page, p: Switch) {
  await expect(nameEl(page)).toHaveText(p.name);
  await expect(portraits(page).first()).toHaveAttribute("src", p.portrait, { timeout: 15_000 });
  await expect.poll(() => portraits(page).first().evaluate((img) => getComputedStyle(img).opacity), { timeout: 15_000 }).toBe("1");
}

test.describe("every persona replaces every other on the first try", () => {
  test.slow();
  for (const from of Object.keys(PERSONAS)) {
    test(`from ${from}`, async ({ page }) => {
      await openHome(page);
      await page.evaluate(() => Promise.all(["/src/secrets/look.ts", "/src/utils/handlers.ts"].map((m) => import(m))));
      for (const to of Object.keys(PERSONAS)) {
        if (to === from) continue;
        if (from !== "default") {
          await PERSONAS[from].go(page);
          await shows(page, PERSONAS[from]);
        }
        await PERSONAS[to].go(page);
        await shows(page, PERSONAS[to]);
        await PERSONAS.default.go(page);
        await shows(page, PERSONAS.default);
      }
    });
  }
});

test("a sandwich swaps to its full size image once it has loaded", async ({ page }) => {
  await openHome(page);
  await nameEl(page).click();
  await expect(portraits(page).first()).toHaveAttribute("src", /\/images\/sandwiches\/full\/\d+\.webp$/, { timeout: 15_000 });
  expect(await portraits(page).first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(256);
});

test("the hat keeps to the face through a persona switch and never shows on its own", async ({ page }) => {
  test.slow();
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("looks")) sessionStorage.setItem("looks", JSON.stringify({ v: 1, persona: [], particles: [], backdrop: [], filter: [], name: [], marks: [], props: ["hat"], scene: [] }));
  });
  await openHome(page);
  await expect(page.getByTestId("prop-hat")).toBeVisible();
  await page.evaluate(() => {
    const out: string[] = [];
    (window as unknown as { __hat: string[] }).__hat = out;
    const vis = (el: Element | null) => {
      let o = 1;
      for (let e = el as HTMLElement | null; e && e !== document.body; e = e.parentElement) {
        const c = getComputedStyle(e);
        if (c.display === "none") return 0;
        o *= Number(c.opacity);
      }
      return o;
    };
    const tick = () => {
      const img = document.querySelector("img[data-portrait]:not([data-twin])");
      const hats = document.querySelectorAll("[data-hat-plane] svg");
      const face = vis(img);
      const hat = hats.length ? vis(hats[0]) : 0;
      if (hats.length > 1) out.push("double");
      if (hat > 0.05 && face < 0.02) out.push("hat without face");
      if (hat < 0.02 && face > 0.6) out.push("face without hat");
      if (out.length < 50) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await nameEl(page).click();
  await shows(page, PERSONAS.sandwich);
  await nameEl(page).click();
  await shows(page, PERSONAS.default);
  await PERSONAS.standin.go(page);
  await shows(page, PERSONAS.standin);
  await PERSONAS.default.go(page);
  await shows(page, PERSONAS.default);
  expect(await page.evaluate(() => (window as unknown as { __hat: string[] }).__hat)).toEqual([]);
});
