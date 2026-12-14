import { expect, type Locator, type Page } from "@playwright/test";
import { blurb, navButton, openHome, typeSecret } from "./site";

export const WIDER = "The page just got wider. Scroll it sideways.";
export const SHRANK = "The page shrank back. Something useless turned up halfway back up.";

const scroller = (page: Page) => page.locator(".blurb-scroll");

const inView = (el: Locator, clip: boolean) =>
  el.evaluate((node, clip) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const r = clip ? node.getBoundingClientRect() : range.getBoundingClientRect();
    const c = clip ? document.querySelector(".blurb-scroll")!.getBoundingClientRect() : { top: 0, bottom: innerHeight, left: 0, right: innerWidth };
    return r.width > 0 && r.top >= Math.max(0, c.top) && r.bottom <= Math.min(innerHeight, c.bottom) && r.left >= Math.max(0, c.left) && r.right <= Math.min(innerWidth, c.right);
  }, clip);

async function swipe(page: Page, x0: number, y0: number, x1: number, y1: number) {
  const s = await page.context().newCDPSession(page);
  await s.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y: y0 }] });
  for (let i = 1; i <= 8; i++) await s.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 + ((x1 - x0) * i) / 8, y: y0 + ((y1 - y0) * i) / 8 }] });
  await s.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(60);
}

async function settle(page: Page) {
  let at = -1;
  for (let i = 0; i < 20; i++) {
    const now = await scroller(page).evaluate((n) => n.scrollTop + n.scrollLeft * 1e6);
    if (now === at) return;
    at = now;
    await page.waitForTimeout(150);
  }
}

export async function scrollTo(page: Page, done: () => Promise<boolean>, touch: boolean, dx: number, dy: number, reach = 0.6) {
  const b = (await scroller(page).boundingBox())!;
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  if (!touch) await page.mouse.move(cx, cy);
  for (let i = 0; i < 120 && !(await done()); i++) {
    if (touch) await swipe(page, cx + (dx * b.width * reach) / 2, cy + (dy * b.height * reach) / 2, cx - (dx * b.width * reach) / 2, cy - (dy * b.height * reach) / 2);
    else await page.mouse.wheel(dx * b.width * reach, dy * b.height * reach);
    if (reach < 0.5) await settle(page);
  }
  await settle(page);
  expect(await done()).toBe(true);
}

export async function openSecrets(page: Page, touch: boolean) {
  await (touch ? navButton(page, "secrets").tap() : navButton(page, "secrets").click());
  await expect(blurb(page).getByText("Nice job finding this!")).toBeVisible();
}

export const toMachine = (page: Page, touch: boolean) => scrollTo(page, () => inView(page.getByTestId("machine-switch"), true), touch, 0, 1, 0.3);

export async function unlockMachine(page: Page, touch: boolean) {
  await openHome(page);
  await openSecrets(page, touch);
  const bottom = page.getByTestId("page-bottom");
  await expect(bottom).not.toBeEmpty();
  await scrollTo(page, () => inView(bottom, false), touch, 0, 1);
  await typeSecret(page, (await bottom.textContent())!);
  await expect(page.locator('div[role="status"]')).toHaveText(WIDER);
  const wide = page.getByTestId("page-wide");
  await scrollTo(page, () => inView(wide, false), touch, 1, 0);
  await typeSecret(page, (await wide.textContent())!);
  await expect(page.locator('div[role="status"]')).toHaveText(SHRANK);
}

export async function backToMachine(page: Page, touch: boolean) {
  await scrollTo(page, () => scroller(page).evaluate((n) => n.scrollLeft === 0), touch, -1, 0);
  await scrollTo(page, () => inView(page.getByTestId("machine-switch"), true), touch, 0, -1, 0.3);
}

export async function tapSwitch(page: Page, touch: boolean) {
  const r = (await page.getByTestId("machine-switch").boundingBox())!;
  if (touch) await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
  else await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
}
