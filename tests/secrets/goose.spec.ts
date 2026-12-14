import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Locator, Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { navButton, openHome, portraits, typeSecret, waitForEntrance } from "../support/site";
import { secretsSourcePath } from "../support/secretHashes";

const words: Record<string, string> = existsSync(resolve(__dirname, "../passwords.local.json")) ? JSON.parse(readFileSync(resolve(__dirname, "../passwords.local.json"), "utf8")) : {};
const hashOf = (id: string) => readFileSync(secretsSourcePath, "utf8").match(new RegExp(`hash:\\s*"([0-9a-f]{64})",\\s*id:\\s*"${id}"`))![1];
const word = (id: string) => words[hashOf(id)];

const say = async (page: Page, w: string) => {
  await typeSecret(page, w);
  await expect(page.getByTestId("secret-unlock-pulse")).toBeAttached();
  await expect(page.getByTestId("secret-typing-text")).toHaveCount(0, { timeout: 3_000 });
};

const honks = (page: Page) => page.evaluate(() => (window as unknown as { __sfx: { fired: string[] } }).__sfx.fired.filter((id) => id === "/sounds/kumquat.mp3").length);

async function meetTheGoose(page: Page, record = false) {
  await openHome(page);
  await waitForEntrance(page);
  for (let i = 0; i < 9; i++) await say(page, word("flyer"));
  await page.waitForTimeout(300);
  if (record)
    await page.evaluate(() => {
      const w = window as unknown as { __swap: string[] };
      w.__swap = [];
      const tick = () => {
        const img = document.querySelector<HTMLImageElement>('img[alt="Addison"]');
        if (img) {
          const shown = Number(getComputedStyle(img).opacity) > 0.02 ? 1 : 0;
          const who = img.src.includes("/images/profile") ? "A" : "G";
          const s = `${who}${shown}${img.hasAttribute("data-turned") ? "t" : ""}`;
          if (w.__swap[w.__swap.length - 1] !== s) w.__swap.push(s);
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  await say(page, word("flyer"));
  await expect(portraits(page).first()).toHaveAttribute("data-turned", "", { timeout: 15_000 });
  await expect(portraits(page).first()).toHaveAttribute("data-settled", "", { timeout: 15_000 });
}

test.use({ allowExternalRequests: true });

test("the goose swap is one motion: he goes down once and the goose comes up once, already turned", async ({ page }) => {
  test.setTimeout(120_000);
  await meetTheGoose(page, true);
  const seen = await page.evaluate(() => (window as unknown as { __swap: string[] }).__swap);
  expect(seen).toEqual(["A1", "A0", "G0t", "G1t"]);
});

test("clicking the goose plays his honk, one per click", async ({ page }) => {
  test.setTimeout(120_000);
  await meetTheGoose(page);
  const before = await honks(page);
  const box = (await portraits(page).first().boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.6, { delay: 80 });
  await expect.poll(() => honks(page)).toBe(before + 1);
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.6, { delay: 80 });
  await expect.poll(() => honks(page)).toBe(before + 2);
});

test("after the flyer, the secrets page says to repeat after him", async ({ page }) => {
  await openHome(page);
  await navButton(page, "secrets").click();
  await expect(page.locator('[data-hint="11"]')).toHaveCount(0);
  await navButton(page, "secrets").click();
  await say(page, word("flyer"));
  await navButton(page, "secrets").click();
  await expect(page.locator('[data-hint="11"]')).toHaveText(/\S/);
});

test("what the goose says is a word: a skein flies over, and each one after is bigger", async ({ page }) => {
  test.setTimeout(90_000);
  await openHome(page);
  await waitForEntrance(page);
  await say(page, word("skein"));
  const first = page.locator('[data-testid="skein"][data-flight="1"]');
  await expect(first).toHaveAttribute("data-geese", "5");
  await expect.poll(async () => (await first.getAttribute("data-lead")) ?? "").toMatch(/^-?\d+,\d+$/);
  await expect(page.getByTestId("pocket")).toHaveAttribute("data-count", /[1-9]/);
  await say(page, word("skein"));
  await expect(page.locator('[data-testid="skein"][data-flight="2"]')).toHaveAttribute("data-geese", "9");
  await expect(page.getByTestId("skein")).toHaveCount(0, { timeout: 60_000 });
});

async function center(l: Locator) {
  const b = (await l.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

test("the moon knocks a goose out of the skein, it honks, tumbles, drops down and flies back", async ({ page }) => {
  test.setTimeout(90_000);
  await openHome(page);
  await waitForEntrance(page);
  await say(page, word("skein"));
  const skein = page.getByTestId("skein");
  await expect.poll(async () => (await skein.getAttribute("data-lead")) ?? "").toMatch(/^-?\d+,\d+$/);
  const [lx, ly] = (await skein.getAttribute("data-lead"))!.split(",").map(Number);
  const moon = await center(page.getByTestId("moon"));
  const cdp = await page.context().newCDPSession(page);
  const start = Date.now() / 1000;
  let n = 0;
  const move = (type: "mousePressed" | "mouseMoved" | "mouseReleased", x: number, y: number) =>
    cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, timestamp: start + n++ * 0.016 });
  const at = { x: Math.max(lx + 420, 360), y: ly };
  await move("mousePressed", moon.x, moon.y);
  for (let i = 1; i <= 8; i++) await move("mouseMoved", moon.x + ((at.x - moon.x) * i) / 8, moon.y + ((at.y - moon.y) * i) / 8);
  await expect.poll(async () => Number(await skein.getAttribute("data-struck")), { timeout: 20_000 }).toBeGreaterThan(0);
  await move("mouseReleased", at.x, at.y);
  await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /goose-down/);
  expect(await honks(page)).toBeGreaterThan(1);
});
