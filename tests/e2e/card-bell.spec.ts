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
  let passes = 0;
  while (passes < 6 && (await bell(page).getAttribute("data-loose")) === null) {
    passes++;
    for (let i = 1; i <= 4; i++) await move("mouseMoved", off.x + ((b.x - off.x) * i) / 4, b.y);
    await page.waitForTimeout(250);
    for (let i = 1; i <= 4; i++) await move("mouseMoved", b.x + ((off.x - b.x) * i) / 4, b.y);
  }
  await move("mouseReleased", off.x, off.y);
  return passes;
}

async function touchKnock(page: Page) {
  const moon = await center(page.getByTestId("moon"));
  const b = await center(bell(page));
  const cdp = await page.context().newCDPSession(page);
  const finger = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ id: 3, x, y }] });
  const off = { x: Math.max(8, b.x - b.w / 2 - moon.w * 0.9), y: b.y };
  await finger("touchStart", moon.x, moon.y);
  for (let i = 1; i <= 8; i++) await finger("touchMove", moon.x + ((off.x - moon.x) * i) / 8, moon.y + ((off.y - moon.y) * i) / 8);
  await page.waitForTimeout(400);
  for (let k = 0; k < 6 && (await bell(page).getAttribute("data-loose")) === null; k++) {
    for (let i = 1; i <= 4; i++) await finger("touchMove", off.x + ((b.x - off.x) * i) / 4, b.y);
    await page.waitForTimeout(250);
    for (let i = 1; i <= 4; i++) await finger("touchMove", b.x + ((off.x - b.x) * i) / 4, b.y);
  }
  await finger("touchEnd", off.x, off.y);
}

async function rests(page: Page) {
  let y = 0;
  await expect
    .poll(
      async () => {
        const a = (await bell(page).boundingBox())!.y;
        await page.waitForTimeout(300);
        y = (await bell(page).boundingBox())!.y;
        return Math.abs(y - a);
      },
      { timeout: 15_000 },
    )
    .toBeLessThan(1);
  return y;
}

const flightEnd = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number | null>((done) => {
        let gap: number | null = null;
        const tick = () => {
          const el = document.querySelector<HTMLElement>('[data-testid="card-bell"]');
          if (!el) return done(gap);
          const pouch = document.querySelector('[data-testid="pocket"]')?.shadowRoot?.querySelector('[data-testid="pocket-pouch"]');
          if (el.hasAttribute("data-flying") && pouch) {
            const r = el.getBoundingClientRect();
            const p = pouch.getBoundingClientRect();
            gap = Math.hypot(r.x + r.width / 2 - (p.x + p.width / 2), r.y + r.height / 2 - (p.y + p.height / 2));
          }
          requestAnimationFrame(tick);
        };
        tick();
      }),
  );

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

  test("the first knock from the moon drops it out from behind the card, ringing, and it waits there, even across a reload, until clicked into the pocket", { tag: "@realtime" }, async ({ page }) => {
    test.setTimeout(90_000);
    await ready(page);
    expect(await knockLoose(page)).toBe(1);
    await expect(bell(page)).toHaveAttribute("data-loose", "");
    await expect(bell(page)).toHaveAttribute("data-model", "3d");
    await expect(bell(page).getByTestId("card-bell-3d")).toHaveCount(1);
    const card = (await page.getByTestId("blurb").boundingBox())!;
    let fell = false;
    let dings = 0;
    await expect
      .poll(
        async () => {
          const seen = await bell(page).evaluate((el) => ({ y: el.getBoundingClientRect().y, dings: Number(el.dataset.dings) }), undefined, { timeout: 500 });
          fell ||= seen.y > card.y + card.height;
          dings = Math.max(dings, seen.dings);
          return fell && dings >= 2;
        },
        { intervals: [50], timeout: 10_000 },
      )
      .toBe(true);
    const rest = await rests(page);
    await page.waitForTimeout(1500);
    await expect(bell(page)).toHaveAttribute("data-loose", "");
    expect(Math.abs((await bell(page).boundingBox())!.y - rest)).toBeLessThan(2);
    expect(await page.evaluate(() => (window as unknown as { __pocket: { found(id: string): boolean } }).__pocket.found("service-bell"))).toBe(false);

    await page.reload();
    await expect(page.getByTestId("blurb")).toBeVisible();
    await waitForEntrance(page);
    await expect(bell(page)).toHaveAttribute("data-loose", "");
    await expect(bell(page)).toHaveAttribute("data-model", "3d");
    await expect(bell(page)).not.toHaveClass(/invisible/);
    expect((await bell(page).boundingBox())!.y).toBeGreaterThan(card.y + card.height);
    await rests(page);

    const gap = flightEnd(page);
    await bell(page).click();
    expect(await gap).toBeLessThan(24);
    await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /service-bell/);
    await expect(bell(page)).toHaveCount(0);
    await page.getByTestId("pocket-pouch").click();
    await expect(page.getByTestId("pocket-item-service-bell")).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("blurb")).toBeVisible();
    await waitForEntrance(page);
    await expect(bell(page)).toHaveCount(0);
  });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, access: "none" });

  test("one touch knock drops it, and it waits where it lands until tapped, then flies onto the pouch as the pouch first turns up", async ({ page }) => {
    test.setTimeout(90_000);
    await ready(page);
    await touchKnock(page);
    await expect(bell(page)).toHaveAttribute("data-loose", "");
    await rests(page);
    await expect(page.getByTestId("pocket")).toHaveCount(0);
    const gap = flightEnd(page);
    await bell(page).tap();
    expect(await gap).toBeLessThan(24);
    await expect(page.getByTestId("pocket")).toHaveAttribute("data-items", /service-bell/);
    await page.getByTestId("pocket-pouch").tap();
    await expect(page.getByTestId("pocket-item-service-bell")).toBeVisible();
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
