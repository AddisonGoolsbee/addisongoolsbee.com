import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";
import { test, expect } from "../support/fixtures";
import { expectPortrait, SANDWICH_PORTRAIT, nameEl, navButton, openHome, portraits } from "../support/site";
import type { Page } from "@playwright/test";

const canvas = (page: Page) => page.getByTestId("particle-portrait");
const frontOpacity = (page: Page) => portraits(page).first().evaluate((img) => getComputedStyle(img).opacity);
const highFive = (page: Page) => page.getByRole("button", { name: "High five" });
const swapPortrait = (page: Page, src: string) =>
  page.evaluate(`import("/src/utils/handlers.ts").then((m) => { m.setProfileImage(${JSON.stringify(src)}); })`);

async function highFives(page: Page, count: number) {
  for (let i = 0; i < count; i++) await highFive(page).click();
}

async function expectAssembled(page: Page) {
  await expect(canvas(page)).toHaveAttribute("data-portrait", "particles");
  await expect(canvas(page)).toHaveAttribute("data-motion", "still", { timeout: 40_000 });
}

async function expectPlain(page: Page) {
  await expect(canvas(page)).toHaveAttribute("data-portrait", "plain");
  await expect(portraits(page).first()).toHaveAttribute("data-portrait", "plain");
  await expect.poll(() => frontOpacity(page)).toBe("1");
}

async function unlockParticles(page: Page) {
  await highFives(page, 10);
  await expectAssembled(page);
  await expect.poll(() => frontOpacity(page)).toBe("0");
}

function countPortraitContexts(page: Page) {
  return page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    (window as any).__portraitContexts = 0;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (this.dataset.testid === "particle-portrait") (window as any).__portraitContexts++;
      return (getContext as any).call(this, type, ...rest);
    } as typeof getContext;
  });
}

const portraitContexts = (page: Page) => page.evaluate(() => (window as any).__portraitContexts as number);

test.describe("particle portrait", () => {
  test.slow();

  test("the page loads with the plain photo and no particle work", async ({ page }) => {
    await countPortraitContexts(page);
    await openHome(page);
    await page.waitForTimeout(1000);
    await expectPlain(page);
    await expect(canvas(page)).toHaveAttribute("data-pieces", "0");
    expect(await portraitContexts(page)).toBe(0);
  });

  test("nine high fives keep the photo plain, and the tenth turns it into facets in place", async ({ page }) => {
    await countPortraitContexts(page);
    await openHome(page);
    await highFives(page, 9);
    await page.waitForTimeout(500);
    await expectPlain(page);
    expect(await portraitContexts(page)).toBe(1);

    await highFive(page).click();
    await expect(canvas(page)).toHaveAttribute("data-portrait", "particles");
    await expect(portraits(page).first()).toHaveAttribute("data-portrait", "particles");
    await expectAssembled(page);
    expect(Number(await canvas(page).getAttribute("data-pieces"))).toBeGreaterThan(1000);
    expect(await frontOpacity(page)).toBe("0");
    await expect(portraits(page).first()).toHaveAttribute("src", "/images/profile.webp");
  });

  test("ten high fives in one burst still turn the photo into facets", async ({ page }) => {
    await openHome(page);
    await highFive(page).evaluate((button) => {
      for (let i = 0; i < 10; i++) button.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    });
    await expectAssembled(page);
    await expect.poll(() => frontOpacity(page)).toBe("0");
  });

  test("a reload starts with the plain photo again", async ({ page }) => {
    await openHome(page);
    await unlockParticles(page);
    await page.reload();
    await openHome(page);
    await expectPlain(page);
    await expect(canvas(page)).toHaveAttribute("data-pieces", "0");
  });

  test("mashing High five after the tenth builds the face into a full explosion, and it reforms whole when the presses stop", async ({ page }) => {
    await openHome(page);
    await unlockParticles(page);
    const pieces = await page.evaluate(() => window.__portrait!.count());
    const spread = () => page.evaluate(() => window.__portrait!.spread());
    const levels = await page.evaluate(async () => {
      const button = document.querySelector("[data-high-five]")!;
      const seen: number[] = [];
      for (let k = 0; k < 12; k++) {
        button.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "mouse" }));
        await new Promise((r) => setTimeout(r, 100));
        seen.push(window.__portrait!.spread());
      }
      return seen;
    });
    expect(levels[0]).toBeGreaterThan(0);
    expect(levels[0]).toBeLessThan(levels[11] * 0.5);
    expect(levels[11]).toBeGreaterThan(0.2);
    expect(Number(await page.getByTestId("high-five-confetti").getAttribute("data-pieces"))).toBeGreaterThan(0);
    await expect(canvas(page)).toHaveAttribute("data-motion", "moving");
    await expect(canvas(page)).toHaveAttribute("data-motion", "still", { timeout: 15_000 });
    expect(await spread()).toBeLessThan(1e-4);
    expect((await page.evaluate(() => window.__portrait!.modes()))[1]).toBe(pieces);
  });

  test("swinging the cursor through the face knocks pieces loose and they fly back into place", async ({ page }) => {
    await openHome(page);
    await unlockParticles(page);
    const pieces = await page.evaluate(() => window.__portrait!.count());
    const b = (await portraits(page).first().boundingBox())!;
    const y = b.y + b.height * 0.4;
    await page.mouse.move(b.x + b.width * 0.1, y);
    await page.mouse.move(b.x + b.width * 0.9, y, { steps: 8 });
    await expect.poll(() => page.evaluate(() => window.__portrait!.modes()[1])).toBeLessThan(pieces);
    await expect(canvas(page)).toHaveAttribute("data-motion", "still", { timeout: 15_000 });
    expect((await page.evaluate(() => window.__portrait!.modes()))[1]).toBe(pieces);
  });

  test("the face comes back whole after a trip into party mode and out", async ({ page }) => {
    await openHome(page);
    await unlockParticles(page);
    const pieces = await page.evaluate(() => window.__portrait!.count());
    await navButton(page, "party").click();
    await expect(page.getByTestId("party-container")).toBeAttached();
    await page.waitForTimeout(1500);
    await navButton(page, "party").click();
    await expect(page.getByTestId("party-container")).toHaveCount(0, { timeout: 10_000 });
    await page.waitForTimeout(6000);
    await expectAssembled(page);
    expect(await page.evaluate(() => window.__portrait!.count())).toBe(pieces);
    expect((await page.evaluate(() => window.__portrait!.modes()))[1]).toBe(pieces);
  });

  test("a picture swap before the tenth high five stays a plain swap", async ({ page }) => {
    await openHome(page);
    await swapPortrait(page, "/images/printer.png");
    await expectPortrait(page, "/images/printer.png");
    await expectPlain(page);
    await highFives(page, 5);
    await swapPortrait(page, "/images/profile.webp");
    await expectPortrait(page, "/images/profile.webp");
    await expectPlain(page);
    await expect(canvas(page)).toHaveAttribute("data-pieces", "0");

    await highFives(page, 5);
    await expectAssembled(page);
    await expect.poll(() => frontOpacity(page)).toBe("0");
  });

  test("an animated picture at the tenth high five stays plain until the photo comes back", async ({ page }) => {
    await openHome(page);
    await nameEl(page).click();
    await expectPortrait(page, SANDWICH_PORTRAIT);
    await highFives(page, 10);
    await page.waitForTimeout(500);
    await expectPlain(page);

    await nameEl(page).click();
    await expectPortrait(page, "/images/profile.webp");
    await expectAssembled(page);
    expect(await frontOpacity(page)).toBe("0");
  });

  test("an animated image is shown as a plain image, and the portrait comes back", async ({ page }) => {
    await openHome(page);
    await unlockParticles(page);
    await nameEl(page).click();
    await expectPortrait(page, SANDWICH_PORTRAIT);
    await expectPlain(page);

    await nameEl(page).click();
    await expectPortrait(page, "/images/profile.webp");
    await expectAssembled(page);
    expect(await frontOpacity(page)).toBe("0");
  });

  test("an image swap morphs the facets into the new picture", async ({ page }) => {
    await openHome(page);
    await unlockParticles(page);
    const before = await canvas(page).getAttribute("data-pieces");
    await swapPortrait(page, "/images/printer.png");
    await expect(canvas(page)).toHaveAttribute("data-motion", "moving");
    await expectPortrait(page, "/images/printer.png");
    await expectAssembled(page);
    expect(await canvas(page).getAttribute("data-pieces")).not.toBe(before);
    expect(await frontOpacity(page)).toBe("0");
  });

  test("an image that cannot be read across origins is shown as a plain image", async ({ page, expectedErrors }) => {
    expectedErrors.push(/CORS policy/, /Failed to load resource: net::ERR_FAILED/);
    const png = readFileSync(resolve(__dirname, "../../public/images/printer.png"));
    const server = createServer((_, res) => {
      res.writeHead(200, { "content-type": "image/png" });
      res.end(png);
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/locked.png`;
    try {
      await page.route(url, (route) => route.continue());
      await openHome(page);
      await unlockParticles(page);
      await swapPortrait(page, url);
      await expectPortrait(page, url);
      await expectPlain(page);
    } finally {
      server.close();
    }
  });

  test("every copy turns into facets in recursion mode", async ({ page }) => {
    await openHome(page, "/?recursion=2");
    await expect(portraits(page)).toHaveCount(3);
    await unlockParticles(page);
    for (const img of (await portraits(page).all()).slice(1)) {
      expect(await img.evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
    }
    await expect(page.getByTestId("particle-echo")).toBeVisible();
  });

  test("printing shows the photo instead of the canvas", async ({ page }) => {
    await openHome(page);
    await unlockParticles(page);
    await page.emulateMedia({ media: "print" });
    await expect(canvas(page)).toBeHidden();
    expect(await frontOpacity(page)).toBe("1");
  });
});

test.describe("particle portrait without WebGL", () => {
  test("stays a plain photo after ten high fives", async ({ page }) => {
    await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
        if (this.dataset.testid === "particle-portrait") return null;
        return (getContext as any).apply(this, args);
      } as typeof getContext;
    });
    await openHome(page);
    await highFives(page, 10);
    await page.waitForTimeout(500);
    await expectPlain(page);
    await highFive(page).click();
    await expectPlain(page);
  });
});

test.describe("particle portrait with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("appears assembled on the tenth high five and stays still", async ({ page }) => {
    await openHome(page);
    await highFives(page, 9);
    await expectPlain(page);
    await highFive(page).click();
    await expect(canvas(page)).toHaveAttribute("data-portrait", "particles");
    await expect(canvas(page)).toHaveAttribute("data-motion", "still");
    await expect.poll(() => frontOpacity(page)).toBe("0");
    await highFive(page).click();
    await page.waitForTimeout(500);
    await expect(canvas(page)).toHaveAttribute("data-motion", "still");
  });
});
