import { test, expect } from "../support/fixtures";
import { changelog, expectPortrait, SANDWICH_PORTRAIT, nameEl, navButton, openHome, portraits, waitForEntrance } from "../support/site";
import type { Page } from "@playwright/test";

declare global {
  interface Window {
    __portraitContexts: number;
    __moved?: boolean;
  }
}

const canvas = (page: Page) => page.getByTestId("particle-portrait");
const frontOpacity = (page: Page) => portraits(page).first().evaluate((img) => getComputedStyle(img).opacity);
const highFive = (page: Page) => page.getByRole("button", { name: "Clap", exact: true });
const swapPortrait = (page: Page, src: string) =>
  page.evaluate(`import("/src/utils/handlers.ts").then((m) => { m.setProfileImage(${JSON.stringify(src)}); })`);

async function highFives(page: Page, count: number) {
  for (let i = 0; i < count; i++) await highFive(page).click();
}

async function expectAssembled(page: Page) {
  await expect(canvas(page)).toHaveAttribute("data-portrait", "particles", { timeout: 20_000 });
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
    window.__portraitContexts = 0;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (this.dataset.testid === "particle-portrait") window.__portraitContexts++;
      return (getContext as (...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof getContext;
  });
}

async function pullCord(page: Page, state: "down" | "idle") {
  await page.getByTestId("collapse-cord").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-collapse="cord"]')).toHaveAttribute("data-state", state, { timeout: 20_000 });
}

const portraitContexts = (page: Page) => page.evaluate(() => window.__portraitContexts);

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
    await expect(canvas(page)).toHaveAttribute("data-portrait", "particles", { timeout: 20_000 });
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

  test("high fives after the tenth leave the reformed facets still", async ({ page }) => {
    await openHome(page);
    await unlockParticles(page);
    await canvas(page).evaluate((c) => {
      new MutationObserver(() => {
        if (c.dataset.motion === "moving") window.__moved = true;
      }).observe(c, { attributes: true, attributeFilter: ["data-motion"] });
    });
    await highFives(page, 15);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.__moved ?? false)).toBe(false);
    await expectAssembled(page);
    expect(Number(await page.getByTestId("high-five-confetti").getAttribute("data-pieces"))).toBeGreaterThan(0);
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

  test("every other mode turns the facets off, and the face comes back whole after each", async ({ page }) => {
    test.setTimeout(240_000);
    const state = (code: string) => page.evaluate(`import("/src/utils/state.ts").then((m) => { ${code} })`);
    await openHome(page);
    await waitForEntrance(page);
    await unlockParticles(page);
    const pieces = await page.evaluate(() => window.__portrait!.count());
    const off = () => expect(page.locator('[data-testid="particle-portrait"]:not([data-pieces="0"])')).toHaveCount(0);
    const whole = async () => {
      await expectAssembled(page);
      expect(await page.evaluate(() => window.__portrait!.count())).toBe(pieces);
      expect((await page.evaluate(() => window.__portrait!.modes()))[1]).toBe(pieces);
      expect(await frontOpacity(page)).toBe("0");
    };
    const trips: [string, () => Promise<unknown>, () => Promise<unknown>][] = [
      ["party", () => navButton(page, "party").click(), () => navButton(page, "party").click()],
      ["recursion", () => state("m.setRecursionLevel(2)"), () => state("m.setRecursionLevel(0)")],
      ["collapse", () => pullCord(page, "down"), () => pullCord(page, "idle")],
      ["persona", () => nameEl(page).click(), () => nameEl(page).click()],
      ["changelog", () => navButton(page, "changelog").click(), () => changelog(page).getByTestId("changelog-close").click()],
      ["route", () => page.getByRole("link", { name: "projects", exact: true }).click(), () => page.goBack()],
    ];
    for (const [mode, on, back] of trips) {
      await test.step(mode, async () => {
        await on();
        await off();
        if (mode === "route") expect(await frontOpacity(page)).toBe("1");
        await back();
        await whole();
      });
    }
    await test.step("resize", async () => {
      const size = page.viewportSize()!;
      await page.setViewportSize({ width: size.width - 200, height: size.height - 100 });
      await whole();
      await page.setViewportSize(size);
      await whole();
    });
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
        return (getContext as (...a: unknown[]) => unknown).apply(this, args);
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
    await expect(canvas(page)).toHaveAttribute("data-portrait", "particles", { timeout: 20_000 });
    await expect(canvas(page)).toHaveAttribute("data-motion", "still");
    await expect.poll(() => frontOpacity(page)).toBe("0");
    await highFive(page).click();
    await page.waitForTimeout(500);
    await expect(canvas(page)).toHaveAttribute("data-motion", "still");
  });
});
