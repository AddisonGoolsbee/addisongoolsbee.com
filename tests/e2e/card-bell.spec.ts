import type { Locator, Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { openHome, waitForEntrance } from "../support/site";

const bell = (page: Page) => page.getByTestId("card-bell");

async function center(locator: Locator) {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, w: box.width };
}

async function hand(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const start = Date.now() / 1000;
  let n = 0;
  return (type: "mousePressed" | "mouseMoved" | "mouseReleased", x: number, y: number) =>
    cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, timestamp: start + n++ * 0.016 });
}

async function ready(page: Page) {
  await openHome(page);
  await waitForEntrance(page);
  await expect(page.getByTestId("moon")).toHaveAttribute("data-state", "home");
}

async function knockLoose(page: Page) {
  const moon = await center(page.getByTestId("moon"));
  const b = await center(bell(page));
  const move = await hand(page);
  const off = { x: b.x - b.w / 2 - moon.w * 0.9, y: b.y };
  await move("mousePressed", moon.x, moon.y);
  for (let i = 1; i <= 8; i++) await move("mouseMoved", moon.x + ((off.x - moon.x) * i) / 8, moon.y + ((off.y - moon.y) * i) / 8);
  await page.waitForTimeout(400);
  const rings: number[] = [];
  for (let k = 0; k < 8 && (await bell(page).getAttribute("data-loose")) === null; k++) {
    for (let i = 1; i <= 4; i++) await move("mouseMoved", off.x + ((b.x - off.x) * i) / 4, b.y);
    await page.waitForTimeout(400);
    rings.push(Number(await bell(page).getAttribute("data-hits")));
    for (let i = 1; i <= 4; i++) await move("mouseMoved", b.x + ((off.x - b.x) * i) / 4, b.y);
    await page.waitForTimeout(350);
  }
  await move("mouseReleased", off.x, off.y);
  return rings;
}

test.describe("desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("something hides behind the card where nobody can see it", async ({ page }) => {
    await ready(page);
    const b = (await bell(page).boundingBox())!;
    const card = (await page.getByTestId("blurb").boundingBox())!;
    expect(b.x).toBeGreaterThan(card.x);
    expect(b.y).toBeGreaterThan(card.y);
    expect(b.x + b.width).toBeLessThan(card.x + card.width);
    expect(b.y + b.height).toBeLessThan(card.y + card.height);
    const top = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest("[data-testid]")?.getAttribute("data-testid"), { x: b.x + b.width / 2, y: b.y + b.height / 2 });
    expect(top).not.toBe("card-bell");
  });

  test("the moon rings it, knocks it loose after three hits, and it drops out into the pocket", async ({ page }) => {
    test.setTimeout(90_000);
    await ready(page);
    const rings = await knockLoose(page);
    expect(rings[0]).toBeGreaterThan(0);
    expect(rings[0]).toBeLessThan(3);
    await expect(bell(page)).toHaveAttribute("data-loose", "");
    await expect(bell(page)).toHaveAttribute("data-hits", "3");
    const card = (await page.getByTestId("blurb").boundingBox())!;
    await expect.poll(async () => (await bell(page).boundingBox())!.y, { timeout: 10_000 }).toBeGreaterThan(card.y + card.height);
    await expect.poll(async () => {
      const a = (await bell(page).boundingBox())!.y;
      await page.waitForTimeout(300);
      return Math.abs((await bell(page).boundingBox())!.y - a);
    }).toBeLessThan(1);
    await bell(page).click();
    await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /service-bell/);
    await expect(bell(page)).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId("blurb")).toBeVisible();
    await expect(bell(page)).toHaveCount(0);
  });
});

test.describe("with nothing found", () => {
  test.use({ access: "none" });

  test("the pouch stays away while you poke around, and turns up with the first find", async ({ page }) => {
    await ready(page);
    await page.mouse.move(300, 300);
    await page.mouse.wheel(0, 400);
    await page.getByRole("button", { name: "Clap", exact: true }).first().click();
    await page.waitForTimeout(1500);
    await expect(page.getByTestId("pocket")).toHaveCount(0);
    await page.getByTestId("easter-eggs").click({ clickCount: 3 });
    await expect(page.getByTestId("pocket")).toHaveCount(1);
  });
});
