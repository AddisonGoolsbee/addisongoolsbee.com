import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { DEFAULT_NAME, nameEl, openHome, portraits, typeSecret, waitForEntrance } from "../support/site";

test.use({ access: "none" });
test.describe.configure({ timeout: 90_000 });

const SETTLE = 4000;

async function stored(page: Page) {
  return page.evaluate(async () => {
    const store = (s: Storage) => Object.fromEntries(Object.keys(s).sort().map((k) => [k, s.getItem(k)]));
    return {
      local: store(localStorage),
      session: store(sessionStorage),
      cookie: document.cookie,
      dbs: (await indexedDB.databases()).map((d) => d.name).sort(),
      caches: (await caches.keys()).sort(),
    };
  });
}

const looks = (page: Page) => page.evaluate(() => [document.querySelector("[data-high-five]")?.textContent, document.querySelector("[data-nav]")?.textContent]);

async function fresh(page: Page) {
  await openHome(page);
  await page.waitForTimeout(SETTLE);
  return stored(page);
}

async function seed(page: Page, count = 1700) {
  await page.evaluate(async (count) => {
    localStorage.setItem("high-fives", String(count));
    localStorage.setItem("high-fives-seal", ((count + 1) * 7919).toString(36));
    localStorage.setItem("high-fives-auto", "on");
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: ["auto-clapper"], found: ["high-five-25", "high-five-100", "high-five-400", "high-five-1600", "high-five-6400", "word:tab", "green-thumb"], held: null }));
    localStorage.setItem("jukebox", JSON.stringify({ v: 2, songs: ["sprout", "hothouse", "low-orbit", "night-shift"], fresh: ["sprout"] }));
    localStorage.setItem("keys", JSON.stringify(["moon"]));
    localStorage.setItem("jukebox:muted", "on");
    sessionStorage.setItem("cookie", "seeded");
    document.cookie = "cookie=seeded; path=/; max-age=3600";
    await (await caches.open("cookie jar")).put("/cookie", new Response("seeded"));
    await new Promise<void>((done) => {
      const open = indexedDB.open("cookie jar", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("jar");
      open.onsuccess = () => {
        const tx = open.result.transaction("jar", "readwrite");
        tx.objectStore("jar").put("seeded", "cookie");
        tx.oncomplete = () => (open.result.close(), done());
      };
    });
  }, count);
  await page.reload();
  await expect(nameEl(page)).toHaveText("Speed Clapper");
}

const ask = async (page: Page) => {
  await typeSecret(page, "totalreset");
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await expect(page.getByTestId("total-reset-no")).toBeFocused();
};

test("totalreset then yes leaves the visitor exactly like a first visit", async ({ page }) => {
  const first = await fresh(page);
  const firstLooks = await looks(page);
  await seed(page);
  expect(await stored(page)).not.toEqual(first);
  expect(await looks(page)).not.toEqual(firstLooks);
  await ask(page);
  const loaded = page.waitForEvent("load");
  await page.getByTestId("total-reset-yes").click();
  await loaded;
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
  await page.waitForTimeout(SETTLE);
  expect(await stored(page)).toEqual(first);
  expect(await looks(page)).toEqual(firstLooks);
  expect(await page.evaluate(() => [JSON.parse(localStorage.getItem("jukebox")!).songs.length, localStorage.getItem("pocket")?.includes("green-thumb") ?? false])).toEqual([6, false]);
  await expect(page.getByTestId("auto-clapper")).toHaveCount(0);
});

test("the pocket's reset button asks the same question, and yes leaves the visitor like a first visit", async ({ page }) => {
  const first = await fresh(page);
  await seed(page);
  const resetButton = async () => {
    await page.getByTestId("pocket-pouch").click();
    await page.getByTestId("pocket-panel").getByRole("button", { name: "Reset entire website" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("Are you sure? This wipes everything the site remembers about you.");
    await expect(page.getByTestId("total-reset-no")).toBeFocused();
    await expect(page.getByTestId("pocket-panel")).toHaveCount(0);
  };
  await resetButton();
  await page.getByTestId("total-reset-no").click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  expect(await page.evaluate(() => [localStorage.getItem("pocket")?.includes("green-thumb"), localStorage.getItem("jukebox:muted")])).toEqual([true, "on"]);
  await resetButton();
  const loaded = page.waitForEvent("load");
  await page.getByTestId("total-reset-yes").click();
  await loaded;
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
  await page.waitForTimeout(SETTLE);
  expect(await stored(page)).toEqual(first);
});

for (const [how, cancel] of [
  ["No", (page: Page) => page.getByTestId("total-reset-no").click()],
  ["Escape", (page: Page) => page.keyboard.press("Escape")],
  ["a click away", (page: Page) => page.mouse.click(5, 5)],
] as const) {
  test(`totalreset then ${how} changes nothing`, async ({ page }) => {
    await openHome(page);
    await seed(page, 1700);
    await page.evaluate(() => localStorage.removeItem("high-fives-auto"));
    await page.reload();
    await page.waitForTimeout(SETTLE);
    const before = await stored(page);
    await ask(page);
    await cancel(page);
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await page.waitForTimeout(1000);
    expect(await stored(page)).toEqual(before);
    await expect(nameEl(page)).toHaveText("Speed Clapper");
  });
}

test("the prompt keeps the keyboard to itself: Tab moves between the two answers and letters type nothing", async ({ page }) => {
  await openHome(page);
  await ask(page);
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("total-reset-yes")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("total-reset-no")).toBeFocused();
  await page.keyboard.type("mirror");
  await expect(page.getByTestId("secret-typing-text")).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});

test("a total reset in one tab resets the other open tab too, even one still clapping on its own", async ({ page, context }) => {
  const first = await fresh(page);
  await seed(page, 7000);
  const other = await context.newPage();
  await openHome(other, "/", "Speed Clapper");
  await expect.poll(() => other.evaluate(() => Number(localStorage.getItem("high-fives")))).toBeGreaterThan(7000);
  await page.bringToFront();
  await ask(page);
  const loaded = [page.waitForEvent("load"), other.waitForEvent("load")];
  await page.getByTestId("total-reset-yes").click();
  await Promise.all(loaded);
  await expect(nameEl(other)).toHaveText(DEFAULT_NAME);
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
  await page.waitForTimeout(SETTLE);
  expect(await stored(page)).toEqual(first);
  expect(await stored(other)).toEqual(first);
  await other.reload();
  await expect(nameEl(other)).toHaveText(DEFAULT_NAME);
  expect(await stored(other)).toEqual(first);
});

test("tidy still keeps every find while totalreset is around", async ({ page }) => {
  await openHome(page);
  await seed(page);
  const found = await page.evaluate(() => JSON.parse(localStorage.getItem("pocket")!).found);
  await typeSecret(page, "tidy");
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("pocket")!).found)).toEqual(expect.arrayContaining(found));
  expect(await page.evaluate(() => localStorage.getItem("high-fives"))).not.toBeNull();
});

test("a bell knocked loose but never collected goes back to hiding after a total reset", async ({ page }) => {
  const first = await fresh(page);
  await page.evaluate(() => localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: [], held: null, dropped: ["service-bell"] })));
  await page.reload();
  const loose = page.locator('[data-testid="card-bell"][data-loose]');
  await expect(loose).toHaveCount(1);
  await ask(page);
  const loaded = page.waitForEvent("load");
  await page.getByTestId("total-reset-yes").click();
  await loaded;
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
  await page.waitForTimeout(SETTLE);
  expect(await stored(page)).toEqual(first);
  await expect(loose).toHaveCount(0);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("the portrait box takes totalreset, and yes starts the visitor over", async ({ page }) => {
    const first = await fresh(page);
    await seed(page);
    await waitForEntrance(page);
    const box = (await portraits(page).first().boundingBox())!;
    const y = (Math.max(box.y, 0) + Math.min(box.y + box.height, 844)) / 2;
    for (let i = 0; i < 3; i++) await page.touchscreen.tap(box.x + box.width / 2, y);
    const field = page.getByPlaceholder("Type secret here...");
    await expect(field).toBeFocused();
    await field.pressSequentially("totalreset", { delay: 40 });
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await expect(page.getByTestId("total-reset-no")).toBeFocused();
    const loaded = page.waitForEvent("load");
    await page.getByTestId("total-reset-yes").tap();
    await loaded;
    await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
    await page.waitForTimeout(SETTLE);
    expect(await stored(page)).toEqual(first);
  });
});
