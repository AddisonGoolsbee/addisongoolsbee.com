import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { nameEl, openHome, portraits, waitForEntrance } from "../support/site";
import { RECORD_HOLDER_URL, RECORD_VIDEO_URL } from "../../src/features/speedclap/constants";

const highFive = (page: Page) => page.getByRole("button", { name: "Clap", exact: true });
const clock = (page: Page) => page.getByTestId("clap-clock");
const audience = (page: Page) => page.getByTestId("audience");
const from = (page: Page, n: number, found: string[] = []) =>
  page.addInitScript(
    ([n, found]) => {
      if (localStorage.getItem("high-fives") !== null) return;
      localStorage.setItem("high-fives", String(n));
      localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
      localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found, held: null }));
    },
    [n, found] as const,
  );
const clapper = (page: Page) => from(page, 1600, ["high-five-25", "high-five-100", "high-five-400", "high-five-1600"]);

test("at sixteen hundred the card belongs to the Speed Clapper", async ({ page }) => {
  await clapper(page);
  await openHome(page, "/", "Speed Clapper");
  const story = page.getByTestId("blurb-start");
  await expect(story).toContainText("My record is 1175 claps in one minute, you can see the video here.");
  await expect(story.locator("p")).toHaveCount(3);
  await expect(story.getByRole("link", { name: "here" })).toHaveAttribute("href", RECORD_VIDEO_URL);
  await expect(story.getByRole("link", { name: "Dalton Meyer" })).toHaveAttribute("href", RECORD_HOLDER_URL);
  await expect(story.getByRole("link", { name: "Dalton Meyer" })).toHaveAttribute("target", "_blank");
  await expect(page.getByTestId("speed-clap").getByRole("heading", { name: "How to speed clap" })).toBeVisible();
  await expect(page.getByTestId("quad-clap")).toBeVisible();
  await expect(page.getByText("When I'm not coding")).toHaveCount(0);
  await expect(portraits(page).first()).toHaveAttribute("src", "/images/profile.webp");
  await expect(portraits(page).first()).toHaveAttribute("data-portrait", "plain");
  await expect(clock(page)).toHaveText(/^0\.0 claps\/s · best 0\.0$/);
  await expect(page.getByTestId("speed-clap").locator("strong")).toHaveText("19.5 a second");
});

for (const [width, height] of [
  [1440, 900],
  [1280, 800],
  [390, 844],
]) {
  test(`at ${width}x${height} the Speed Clapper's card shows there is more, and every paragraph can be scrolled into the clear`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await clapper(page);
    await openHome(page, "/", "Speed Clapper");
    await waitForEntrance(page);
    const card = page.locator(".blurb-scroll");
    await expect(card).toHaveAttribute("data-more");
    const words = page.locator("[data-testid=blurb-start] p, [data-testid=speed-clap] p");
    await expect(words).toHaveCount(7);
    for (const p of await words.all()) {
      await p.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await expect
        .poll(() =>
          p.evaluate((el) => {
            const box = document.querySelector(".blurb-scroll")!;
            const fade = box.hasAttribute("data-more") ? 2.5 * parseFloat(getComputedStyle(document.documentElement).fontSize) : 0;
            const [r, b] = [el.getBoundingClientRect(), box.getBoundingClientRect()];
            return r.top >= b.top && r.bottom <= b.bottom - fade;
          }),
        )
        .toBe(true);
    }
  });
}

test("the clap clock counts your presses and keeps your best", { tag: "@realtime" }, async ({ page }) => {
  await clapper(page);
  await openHome(page, "/", "Speed Clapper");
  await waitForEntrance(page);
  await highFive(page).scrollIntoViewIfNeeded();
  const box = (await highFive(page).boundingBox())!;
  for (let i = 0; i < 12; i++) {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(90);
  }
  await expect.poll(async () => Number(await clock(page).getAttribute("data-rate"))).toBeGreaterThan(2);
  await expect.poll(async () => Number(await clock(page).getAttribute("data-best"))).toBeGreaterThan(1);
  await expect.poll(async () => Number(await clock(page).getAttribute("data-rate")), { timeout: 8000 }).toBe(0);
  await page.reload();
  await expect(nameEl(page)).toHaveText("Speed Clapper");
  expect(Number(await clock(page).getAttribute("data-best"))).toBeGreaterThan(1);
});

test("beating 19.5 a second raises a cheering crowd that sinks when you stop", async ({ page }) => {
  await clapper(page);
  await openHome(page, "/", "Speed Clapper");
  await expect(audience(page)).not.toHaveAttribute("data-cheering");
  await page.evaluate(() => window.__speedClap!.fake(17));
  await page.waitForTimeout(3500);
  await expect(audience(page)).not.toHaveAttribute("data-cheering");
  await page.evaluate(() => window.__speedClap!.fake(24));
  await expect(audience(page)).toHaveAttribute("data-cheering", "", { timeout: 6000 });
  expect(await page.evaluate(() => window.__speedClap!.records)).toBeGreaterThan(0);
  await page.evaluate(() => window.__speedClap!.fake(0));
  await expect(audience(page)).not.toHaveAttribute("data-cheering", "", { timeout: 3000 });
});

test("the one press that reaches sixteen hundred hands over the name, and the name still makes a sandwich", async ({ page }) => {
  await from(page, 1599, ["high-five-25", "high-five-100", "high-five-400"]);
  await openHome(page);
  await expect(clock(page)).toHaveCount(0);
  await highFive(page).click();
  await expect(nameEl(page)).toHaveText("Speed Clapper");
  await expect(clock(page)).toBeVisible();
  await nameEl(page).click();
  await expect(nameEl(page)).toHaveText("Sandwich");
  await expect(page.getByTestId("speed-clap")).toHaveCount(0);
  await nameEl(page).click();
  await expect(nameEl(page)).toHaveText("Speed Clapper");
});

test("the auto clapper moves the clap clock, and real presses add on top even with the clapper muted", { tag: "@realtime" }, async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("high-fives") !== null) return;
    localStorage.setItem("high-fives-auto", "on");
    localStorage.setItem("high-fives-mute", "on");
  });
  await from(page, 6400, ["high-five-25", "high-five-100", "high-five-400", "high-five-1600", "high-five-6400"]);
  await page.addInitScript(() => {
    const p = JSON.parse(localStorage.getItem("pocket")!);
    if (!p.items.includes("auto-clapper")) localStorage.setItem("pocket", JSON.stringify({ ...p, items: ["auto-clapper"] }));
  });
  await openHome(page, "/", "Speed Clapper");
  await expect(highFive(page)).toHaveAttribute("data-auto-clapping", "");
  await expect.poll(async () => Number(await clock(page).getAttribute("data-rate"))).toBeGreaterThan(5);
  const top = await page.evaluate(
    () =>
      new Promise<number>((done) => {
        const button = document.querySelector("[data-high-five]")!;
        const shown = document.querySelector('[data-testid="clap-clock"]')!;
        let top = 0;
        let n = 0;
        const t = setInterval(() => {
          button.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
          top = Math.max(top, Number(shown.getAttribute("data-rate")));
          if (++n >= 26) {
            clearInterval(t);
            done(top);
          }
        }, 1000 / 13);
      }),
  );
  expect(top).toBeGreaterThan(12);
});
