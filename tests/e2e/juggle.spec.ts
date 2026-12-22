import type { Page } from "@playwright/test";
import { test, expect, DEV_COUNTER_PATH, HIGH_FIVES_BEFORE } from "../support/fixtures";
import { openHome, waitForEntrance } from "../support/site";

type Ball = { id: number; x: number; y: number; vx: number; vy: number; r: number; loose: boolean; gone: boolean; wall: number };
type State = { phase: string; juggles: number; skin: string; area: { w: number; h: number }; planets: string[]; balls: Ball[] };
type Hook = {
  configure(o: { seed: number; manual: boolean }): void;
  step(ms: number): void;
  state(): State | null;
  mode(): boolean;
  put(id: number, x: number, y: number): void;
};
declare global {
  interface Window {
    __juggle: Hook;
  }
}

test.describe.configure({ timeout: 90_000 });

const button = (page: Page) => page.locator("[data-high-five]");
const state = (page: Page) => page.evaluate(() => window.__juggle.state()!);
const step = (page: Page, ms: number) => page.evaluate((m) => window.__juggle.step(m), ms);
const onScreen = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < innerHeight && getComputedStyle(el.parentElement!).visibility !== "hidden";
  });

async function begin(page: Page, juggles?: { total: number; best: number }) {
  if (juggles) await page.addInitScript((j) => localStorage.setItem("juggles", JSON.stringify({ v: 1, ...j })), juggles);
  await openHome(page);
  await waitForEntrance(page);
  await page.evaluate(() => window.__juggle.configure({ seed: 11, manual: true }));
  await page.keyboard.down("Alt");
  await expect(button(page).getByText("Juggle", { exact: true })).toBeVisible();
  await button(page).click({ modifiers: ["Alt"] });
  await page.keyboard.up("Alt");
  await expect(page.getByTestId("juggle-overlay")).toHaveAttribute("data-phase", "cutscene");
  for (let i = 0; i < 40 && (await state(page)).phase === "cutscene"; i++) await step(page, 100);
  expect((await state(page)).phase).toBe("playing");
}

async function juggleUntil(page: Page, done: (s: State) => boolean) {
  for (let frame = 0; frame < 20_000; frame++) {
    await step(page, 1000 / 60);
    const s = await state(page);
    if (s.phase !== "playing") throw new Error(`dropped at ${s.juggles} juggles`);
    if (done(s)) return s;
    const ready = s.balls.filter((b) => !b.gone && b.vy > -50 && b.y > s.area.h * 0.62).sort((a, b) => b.y - a.y)[0];
    if (ready) await page.mouse.click(ready.x, ready.y);
  }
  throw new Error("bot never got there");
}

const live = (s: State) => s.balls.filter((b) => !b.gone);

test("alt turns High five into Juggle: the planets fly off, a bot juggles two of them, a drop ends it and the planets come back", async ({ page }) => {
  const hits: string[] = [];
  const juggled: number[] = [];
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (!url.pathname.startsWith(DEV_COUNTER_PATH)) return;
    hits.push(`${r.method()} ${url.pathname.slice(DEV_COUNTER_PATH.length)}`);
    if (url.pathname.endsWith("/hit/juggle")) juggled.push(Number(url.searchParams.get("n")));
  });
  let answerJuggles!: () => void;
  const juggleAnswers = new Promise<void>((r) => (answerJuggles = r));
  await page.route(
    (url) => url.pathname === `${DEV_COUNTER_PATH}/hit/juggle`,
    async (route) => {
      await juggleAnswers;
      await route.fallback();
    },
  );
  await begin(page);
  const start = await state(page);
  expect(start.planets.sort()).toEqual(["berry", "moon", "ring"]);
  expect(await onScreen(page, "moon")).toBe(false);
  expect(await onScreen(page, "planet-ring")).toBe(false);
  expect(start.balls).toHaveLength(1);
  await expect(page.getByTestId("global-juggles")).toHaveText(`${HIGH_FIVES_BEFORE.toLocaleString("en-US")} global juggles`);

  const two = await juggleUntil(page, (s) => live(s).length >= 2);
  expect(two.juggles).toBe(3);
  for (const b of two.balls) expect(b.x + b.r).toBeLessThanOrEqual(b.wall + 1);
  await expect(page.getByTestId("my-juggles")).toHaveText("3 yours · best 3 · next at 25");
  expect(juggled).toEqual([1]);
  answerJuggles();
  await expect.poll(() => juggled, { timeout: 5000 }).toEqual([1, 2]);
  expect(hits).not.toContain("POST /hit/highfive");
  const hb = (await button(page).boundingBox())!;
  await page.mouse.click(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.waitForTimeout(200);
  expect(hits).not.toContain("POST /hit/highfive");

  let s = await state(page);
  while (s.phase === "playing") {
    await step(page, 50);
    s = await state(page);
  }
  expect(s.phase).toBe("falling");
  const loose = live(s).filter((b) => b.y > 0 && b.y < s.area.h);
  expect(loose.length).toBeGreaterThan(0);
  for (const b of live(s)) expect(b.loose).toBe(true);
  await page.mouse.click(loose[0].x, loose[0].y);
  expect((await state(page)).juggles).toBe(3);

  for (let i = 0; i < 100 && (await page.evaluate(() => window.__juggle.mode())); i++) await step(page, 100);
  await expect(page.getByTestId("juggle-overlay")).toHaveCount(0);
  await expect(button(page).getByText("Clap", { exact: true })).toBeVisible();
  await expect(button(page).getByText("Juggle", { exact: true })).toBeHidden();
  expect(await onScreen(page, "moon")).toBe(true);
  expect(await onScreen(page, "planet-ring")).toBe(true);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("juggles")!))).toEqual({ v: 1, total: 3, best: 3 });

  const moon = page.getByTestId("moon");
  await expect(moon).toHaveAttribute("data-near", "0");
  const mb = (await moon.boundingBox())!;
  await page.mouse.click(mb.x + mb.width / 2, mb.y + mb.height / 2);
  await expect(moon).toHaveAttribute("data-near", "1");
});

test("a ball over a menu item takes the click: the logo under it does not go home", async ({ page }) => {
  await begin(page);
  const logo = await page.getByRole("link", { name: "home" }).boundingBox();
  await page.evaluate(([x, y]) => window.__juggle.put(0, x, y), [logo!.x + logo!.width / 2, logo!.y + logo!.height / 2]);
  let navigated = 0;
  page.on("framenavigated", () => navigated++);
  await page.mouse.click(logo!.x + logo!.width / 2, logo!.y + logo!.height / 2);
  await step(page, 100);
  expect((await state(page)).juggles).toBe(1);
  await page.waitForTimeout(300);
  expect(navigated).toBe(0);
});

test("the juggle word starts juggle mode", async ({ page }) => {
  await openHome(page);
  await waitForEntrance(page);
  await page.evaluate(() => window.__juggle.configure({ seed: 3, manual: true }));
  await page.evaluate('import("/src/secrets/words.ts").then((m) => m.WORDS.juggle())');
  await expect(page.getByTestId("juggle-overlay")).toHaveAttribute("data-phase", "cutscene");
  await expect(page.getByTestId("global-juggles")).toBeVisible();
});

for (const { from, to, check } of [
  {
    from: 24,
    to: 25,
    check: async (page: Page) => {
      await expect(page.getByRole("status").filter({ hasText: "You got a juggling song" })).toBeVisible();
      await expect.poll(() => page.evaluate(() => (window as unknown as { __jukebox: { songs(): string[] } }).__jukebox.songs())).toContain("juggle-jig");
      await expect(page.getByTestId("my-juggles")).toContainText("next at 100");
    },
  },
  {
    from: 99,
    to: 100,
    check: async (page: Page) => {
      await expect(page.getByTestId("name")).toHaveText("Ball Handler");
      await expect(page.getByAltText("Addison", { exact: true }).first()).toHaveAttribute("src", /\/images\/ball-handler\.gif$/);
    },
  },
  {
    from: 399,
    to: 400,
    check: async (page: Page) => {
      await expect(page.getByTestId("my-juggles")).toContainText("400 yours · best 50 · last at 1,000");
      const picker = page.getByTestId("juggle-skins");
      await expect(picker.getByRole("radio", { name: "Planets" })).toHaveAttribute("aria-checked", "true");
      const balls = picker.getByRole("radio", { name: "Balls" });
      await expect(async () => {
        await balls.click();
        await expect(balls).toHaveAttribute("aria-checked", "true", { timeout: 250 });
      }).toPass();
      await step(page, 20);
      expect((await state(page)).skin).toBe("balls");
    },
  },
  {
    from: 999,
    to: 1000,
    check: async (page: Page) => {
      await expect.poll(() => page.evaluate(() => (window as unknown as { __trophies: { won(): string[] } }).__trophies.won())).toContain("master-juggler");
      await expect(page.getByTestId("my-juggles")).toHaveText("1,000 yours · best 50");
    },
  },
]) {
  test(`juggle ${to.toLocaleString("en-US")} pays out its reward`, { tag: "@draw" }, async ({ page }) => {
    await begin(page, { total: from, best: 50 });
    const { w, h } = (await state(page)).area;
    await page.evaluate(([x, y]) => window.__juggle.put(0, x, y), [Math.round(w / 3), Math.round(h * 0.7)]);
    await page.mouse.click(Math.round(w / 3), Math.round(h * 0.7));
    expect((await state(page)).juggles).toBe(1);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("juggles")!).total)).toBe(to);
    await check(page);
  });
}
