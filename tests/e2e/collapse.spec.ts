import type { CDPSession, Page } from "@playwright/test";
import { test, expect, HIGH_FIVES_AFTER } from "../support/fixtures";
import { blurb, changelog, nameEl, navButton, openHome, waitForEntrance } from "../support/site";

const cord = (page: Page) => page.locator('[data-collapse="cord"]');
const handle = (page: Page) => page.getByTestId("collapse-cord");
const scene = (page: Page) => page.locator('[data-collapse="scene"]');
const typed = (page: Page) => page.getByTestId("secret-typing-text");

const skyDom = (page: Page) =>
  page.evaluate(() => {
    const sky = document.querySelector(".sky")!.cloneNode(true) as Element;
    sky.querySelectorAll("[data-collapse]").forEach((el) => el.remove());
    sky.querySelector('[data-testid="card-bell-3d"]')?.remove();
    sky.querySelector('[data-testid="card-bell"]')?.removeAttribute("data-model");
    return sky.outerHTML;
  });

const bellBehindCard = (page: Page) =>
  page.evaluate(() => {
    const bell = document.querySelector<HTMLElement>('[data-testid="card-bell"]')!;
    const r = bell.getBoundingClientRect();
    const parts = [bell, ...bell.querySelectorAll<HTMLElement>("*")];
    const was = parts.map((el) => el.style.pointerEvents);
    parts.forEach((el) => el.style.setProperty("pointer-events", "auto", "important"));
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    parts.forEach((el, i) => (el.style.pointerEvents = was[i]));
    return !!top?.closest('[data-testid="blurb"]');
  });

async function ready(page: Page, path = "/") {
  await openHome(page, path);
  await waitForEntrance(page);
  await expect(cord(page)).toHaveAttribute("data-available", "true");
  await expect.poll(async () => (await handle(page).boundingBox())?.y ?? -1).toBeGreaterThan(0);
}

async function handleCenter(page: Page) {
  const b = (await handle(page).boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

async function aim(page: Page) {
  const at = await handleCenter(page);
  const onHandle = await page.evaluate(
    ({ x, y }) => !!document.elementFromPoint(x, y)?.closest('[data-testid="collapse-cord"]'),
    at,
  );
  expect(onHandle).toBe(true);
  return at;
}

async function tug(page: Page, until: RegExp) {
  await expect(async () => {
    const { x, y } = await aim(page);
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 14; i++) {
      await page.mouse.move(x + i, y + i * 12);
      await page.waitForTimeout(16);
    }
    await page.mouse.up();
    await expect(cord(page)).toHaveAttribute("data-state", until, { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

async function touch(cdp: CDPSession, type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) {
  await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
}

async function swipe(cdp: CDPSession, from: { x: number; y: number }, dx: number, dy: number, steps = 12) {
  await touch(cdp, "touchStart", from.x, from.y);
  for (let i = 1; i <= steps; i++) await touch(cdp, "touchMove", from.x + (dx * i) / steps, from.y + (dy * i) / steps);
  await touch(cdp, "touchEnd", from.x + dx, from.y + dy);
}

async function flick(cdp: CDPSession, page: Page, until: RegExp) {
  await expect(async () => {
    await swipe(cdp, await aim(page), 0, 170);
    await expect(cord(page)).toHaveAttribute("data-state", until, { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

const SETTLE_GAME_MS = 6_000;

async function settles(page: Page, until: "down" | "idle", act: () => Promise<void>) {
  const calm = await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const start = until === "down" ? 0 : Number(await scene(page).getAttribute("data-time"));
  await act();
  await page.evaluate(
    (phases) =>
      new Promise<void>((done) => {
        const el = document.querySelector<HTMLElement>('[data-collapse="cord"]')!;
        const check = () => phases.includes(el.dataset.state!) && (watch.disconnect(), done());
        const watch = new MutationObserver(check);
        watch.observe(el, { attributes: true, attributeFilter: ["data-state"] });
        check();
      }),
    until === "down" ? ["falling", "down"] : ["rising", "idle"],
  );
  if (calm) {
    const state = await page.evaluate(async () => {
      const root = document.querySelector('[data-collapse="scene"]');
      if (root) await Promise.all(root.getAnimations({ subtree: true }).map((a) => a.finished));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return document.querySelector('[data-collapse="cord"]')?.getAttribute("data-state");
    });
    expect(state, `the cord is ${until} once the pile's animations end`).toBe(until);
    return;
  }
  let last = "";
  await expect
    .poll(
      async () => {
        const [state, time] = await page.evaluate(() => [
          document.querySelector('[data-collapse="cord"]')?.getAttribute("data-state"),
          Number(document.querySelector('[data-collapse="scene"]')?.getAttribute("data-time")),
        ]);
        last = state === until || Number(time) - start < SETTLE_GAME_MS ? String(state) : `late, still ${state}`;
        return last === until || last.startsWith("late");
      },
      { intervals: [100], timeout: 60_000 },
    )
    .toBe(true);
  expect(last, `the pile reaches ${until} within ${SETTLE_GAME_MS} ms of game time`).toBe(until);
}

async function collapse(page: Page) {
  await settles(page, "down", () => tug(page, /loading|falling|down/));
}

async function rebuild(page: Page) {
  await settles(page, "idle", () => tug(page, /rising|idle/));
  await expect(scene(page)).toHaveCount(0);
}

const pieceCenters = (page: Page) =>
  scene(page).evaluate((root) =>
    [...root.querySelectorAll<HTMLElement>(":scope > div > div")].map((el) => {
      const r = el.getBoundingClientRect();
      return r.top + r.height / 2;
    }),
  );

// the pile settles on its own game clock, which a warped page clock outruns
test.use({ warp: 1 });
test.describe("pull cord collapse", () => {
  test.slow();

  test("the cord hangs clear of the page and loads no physics until it is pulled", async ({ page }) => {
    const physics: string[] = [];
    page.on("request", (r) => /matter/.test(r.url()) && physics.push(r.url()));
    await ready(page);
    const b = (await handle(page).boundingBox())!;
    for (const el of [page.getByAltText("logo"), blurb(page), navButton(page, "party"), navButton(page, "changelog")]) {
      const o = (await el.boundingBox())!;
      const apart = b.x + b.width < o.x || o.x + o.width < b.x || b.y + b.height < o.y || o.y + o.height < b.y;
      expect(apart).toBe(true);
    }
    await page.waitForTimeout(500);
    expect(physics).toEqual([]);
    await collapse(page);
    expect(physics.length).toBeGreaterThan(0);
  });

  test("a tug drops the page into a pile, and a second tug rebuilds it exactly", async ({ page }) => {
    await ready(page);
    const before = await skyDom(page);
    await collapse(page);
    await expect(blurb(page)).toBeHidden();
    await expect(scene(page)).toHaveAttribute("data-impacts", /[1-9]/);
    expect(Number(await scene(page).getAttribute("data-pieces"))).toBeGreaterThan(80);
    await expect
      .poll(async () => {
        const ys = await pieceCenters(page);
        return ys.filter((y) => y > 450).length / ys.length;
      })
      .toBeGreaterThan(0.8);

    await rebuild(page);
    await expect(blurb(page)).toBeVisible();
    await expect.poll(() => skyDom(page), { timeout: 8_000 }).toBe(before);
    expect(await bellBehindCard(page), "the bell's model, mounted when the collapse showed it, is covered by the card again").toBe(true);

    await page.getByRole("button", { name: "Clap", exact: true }).click();
    await expect(page.getByText(`${HIGH_FIVES_AFTER.toLocaleString("en-US")} global claps`)).toBeVisible();
    await nameEl(page).click();
    await expect(nameEl(page)).toHaveText("Sandwich");
    await navButton(page, "changelog").click();
    await expect(changelog(page)).toBeVisible();
    await changelog(page).getByTestId("changelog-close").click();
    await expect(changelog(page)).toHaveCount(0);
    await navButton(page, "party").click();
    await expect(page.getByTestId("party-container")).toBeAttached();
  });

  test("pieces can be grabbed and thrown, keys steer gravity and the short cord turns it off", async ({ page }) => {
    await ready(page);
    await collapse(page);
    const word = scene(page).locator(":scope > div > div").last();
    const start = (await word.boundingBox())!;
    const from = { x: start.x + start.width / 2, y: start.y + start.height / 2 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(from.x - i * 30, from.y - i * 40);
    await page.mouse.up();
    await expect.poll(async () => (await word.boundingBox())!.y).not.toBeCloseTo(start.y, -1);

    const hanging = await handleCenter(page);
    await page.keyboard.press("ArrowLeft");
    await expect(cord(page)).toHaveAttribute("data-gravity", "left");
    await expect.poll(async () => hanging.x - (await handleCenter(page)).x, { timeout: 8_000 }).toBeGreaterThan(30);

    await page.keyboard.press("ArrowUp");
    await expect(cord(page)).toHaveAttribute("data-gravity", "up");
    await expect
      .poll(async () => {
        const ys = await pieceCenters(page);
        return ys.filter((y) => y < 450).length / ys.length;
      }, { timeout: 15_000 })
      .toBeGreaterThan(0.6);
    await page.keyboard.press("ArrowDown");
    await expect(cord(page)).toHaveAttribute("data-gravity", "down");

    await page.getByTestId("collapse-float").focus();
    await page.keyboard.press("Enter");
    await expect(cord(page)).toHaveAttribute("data-gravity", "zero");
    await page.keyboard.press("Enter");
    await expect(cord(page)).toHaveAttribute("data-gravity", "down");
    await rebuild(page);
  });

  test("typing while collapsed still reaches the page", async ({ page }) => {
    await ready(page);
    await collapse(page);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.type("hi there");
    await expect(typed(page)).toHaveText("hi there");
    await rebuild(page);
  });

  test("the keyboard can pull the cord both ways", async ({ page }) => {
    await ready(page);
    const before = await skyDom(page);
    await handle(page).focus();
    await settles(page, "down", () => page.keyboard.press("Enter"));
    await handle(page).focus();
    await settles(page, "idle", () => page.keyboard.press(" "));
    await expect.poll(() => skyDom(page), { timeout: 8_000 }).toBe(before);
  });

  test("a resize while collapsed rebuilds into the new layout", async ({ page }) => {
    await ready(page);
    await collapse(page);
    await page.setViewportSize({ width: 1024, height: 768 });
    await rebuild(page);
    await expect(blurb(page)).toBeVisible();
    expect(await blurb(page).getAttribute("style")).not.toMatch(/transform|opacity|visibility|position/);
    const card = (await blurb(page).boundingBox())!;
    expect(card.x + card.width).toBeLessThanOrEqual(1024);
  });

  test("recursion mode collapses and rebuilds like the plain page", async ({ page }) => {
    await ready(page, "/?recursion=2");
    const before = await skyDom(page);
    await collapse(page);
    await rebuild(page);
    await expect.poll(() => skyDom(page), { timeout: 8_000 }).toBe(before);
  });

  test("the cord politely retracts for the changelog, party mode and the secrets tab", async ({ page }) => {
    await ready(page);
    const retracted = async () => {
      await expect(cord(page)).toHaveAttribute("data-available", "false");
      await expect.poll(async () => (await handleCenter(page)).y).toBeLessThan(0);
    };
    const back = async () => {
      await expect(cord(page)).toHaveAttribute("data-available", "true");
      await expect.poll(async () => (await handleCenter(page)).y).toBeGreaterThan(0);
    };
    await navButton(page, "changelog").click();
    await retracted();
    await changelog(page).getByTestId("changelog-close").click();
    await back();
    await navButton(page, "party").click();
    await retracted();
    await navButton(page, "party").click();
    await back();
    await page.getByRole("button", { name: "secrets", exact: true }).click();
    await retracted();
    await page.getByRole("button", { name: "secrets", exact: true }).click();
    await back();
  });

  test("fallen buttons still work on a plain click while a drag still grabs them", async ({ page }) => {
    await ready(page);
    await collapse(page);
    const tile = (name: string) => scene(page).locator("button", { hasText: name }).first();
    const at = async (name: string) => {
      const b = (await tile(name).boundingBox())!;
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    };
    const five = await at("Clap");
    await page.mouse.click(five.x, five.y);
    await expect(blurb(page)).toContainText(`${HIGH_FIVES_AFTER.toLocaleString("en-US")} global claps`);
    await expect(cord(page)).toHaveAttribute("data-state", "down");

    const log = await at("changelog");
    await page.mouse.move(log.x, log.y);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(log.x - i * 12, log.y - i * 10);
    await page.mouse.up();
    await expect(changelog(page)).toHaveCount(0);
    await expect.poll(async () => Math.hypot((await at("changelog")).x - log.x, (await at("changelog")).y - log.y)).toBeGreaterThan(30);

    const moved = await at("changelog");
    await settles(page, "idle", async () => {
      await page.mouse.click(moved.x, moved.y);
      await expect(changelog(page)).toBeVisible();
    });
  });

  test("the page corner still turns the page while it lies in a pile, which rebuilds it first", async ({ page }) => {
    const corner = page.getByTestId("backstage-corner");
    await ready(page);
    await collapse(page);
    await expect(corner).toHaveAttribute("aria-hidden", "false");
    const b = (await corner.boundingBox())!;
    expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.getAttribute("data-testid"), { x: b.x + b.width - 6, y: b.y + b.height - 6 })).toBe(
      "backstage-corner",
    );
    await settles(page, "idle", async () => {
      await corner.focus();
      await page.keyboard.press("Enter");
      await expect(corner).not.toHaveAttribute("data-state", "front");
    });
    await expect(scene(page)).toHaveCount(0);
  });

  test("the planets still lead to their worlds while the page lies in a pile", async ({ page }) => {
    await ready(page);
    const box = (await page.getByTestId("planet-berry").boundingBox())!;
    await collapse(page);
    await expect(page.getByTestId("destination-moon")).toHaveAttribute("tabindex", "0");
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page).toHaveURL("/arcade", { timeout: 15_000 });
    await expect(page.locator("[data-collapse]")).toHaveCount(0);
  });

  test("a thrown planet knocks the pile, and pieces flying up swing the cord", async ({ page }) => {
    const spots = () =>
      scene(page).evaluate((root) =>
        [...root.querySelectorAll<HTMLElement>(":scope > div > div")].map((el) => {
          const r = el.getBoundingClientRect();
          return [r.left + r.width / 2, r.top + r.height / 2];
        }),
      );
    const berry = page.getByTestId("planet-berry");
    const berryAt = async () => {
      const b = (await berry.boundingBox())!;
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    };
    const { width, height } = page.viewportSize()!;
    await ready(page);
    const perch = { x: width * 0.9, y: height * 0.2 };
    const home = await berryAt();
    await page.mouse.move(home.x, home.y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(home.x + ((perch.x - home.x) * i) / 10, home.y + ((perch.y - home.y) * i) / 10);
    await expect.poll(async () => { const at = await berryAt(); return Math.hypot(at.x - perch.x, at.y - perch.y); }, { message: "the berry held up above where the pile will land" }).toBeLessThan(10);
    await page.mouse.move(perch.x, perch.y);
    await page.mouse.move(perch.x, perch.y);
    await page.mouse.up();
    await expect(berry).toHaveAttribute("data-state", "rest", { timeout: 15_000 });
    await collapse(page);
    await page.waitForTimeout(1_500);
    const pile = await spots();
    const impacts = Number(await scene(page).getAttribute("data-impacts"));
    const from = await berryAt();
    expect(from.y, "the berry waits above the pile").toBeLessThan(height * 0.3);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(from.x + ((width * 0.6 - from.x) * i) / 10, from.y + ((height * 0.75 - from.y) * i) / 10);
    await page.mouse.up();
    await expect(berry).toHaveAttribute("data-state", "rest", { timeout: 15_000 });
    expect(Number(await scene(page).getAttribute("data-impacts"))).toBeGreaterThan(impacts);
    const moved = (await spots()).filter(([x, y], i) => Math.hypot(x - pile[i][0], y - pile[i][1]) > 15).length;
    expect(moved).toBeGreaterThan(0);

    const rest = await handleCenter(page);
    await page.keyboard.press("ArrowUp");
    await expect
      .poll(async () => Math.abs((await handleCenter(page)).x - rest.x), { timeout: 8_000, intervals: [50] })
      .toBeGreaterThan(10);
    await page.keyboard.press("ArrowDown");
    await rebuild(page);
  });

  test("leaving the page while collapsed restores and cleans up everything", async ({ page }) => {
    await ready(page);
    await collapse(page);
    await page.evaluate(() => {
      history.pushState(null, "", "/v1_2");
      dispatchEvent(new PopStateEvent("popstate"));
    });
    await expect(page).toHaveURL(/\/v1_2$/);
    await expect(page.locator("[data-collapse]")).toHaveCount(0);
    await page.goBack();
    await ready(page);
  });

  test("reduced motion settles gently and fades home without loading physics", async ({ page }) => {
    const physics: string[] = [];
    page.on("request", (r) => /matter/.test(r.url()) && physics.push(r.url()));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await ready(page);
    const before = await skyDom(page);
    await collapse(page);
    await expect(blurb(page)).toBeHidden();
    await expect(page.getByTestId("collapse-float")).toHaveCount(0);
    await rebuild(page);
    await expect.poll(() => skyDom(page), { timeout: 8_000 }).toBe(before);
    expect(physics).toEqual([]);
  });
});

test.describe("pull cord collapse on a phone", () => {
  test.slow();
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("touch tugs collapse and rebuild the page, and pieces can be flung", async ({ page }) => {
    await ready(page);
    const before = await skyDom(page);
    const cdp = await page.context().newCDPSession(page);
    await settles(page, "down", () => flick(cdp, page, /loading|falling|down/));
    expect(Number(await scene(page).getAttribute("data-pieces"))).toBeGreaterThan(60);

    const word = scene(page).locator(":scope > div > div").last();
    const start = (await word.boundingBox())!;
    await swipe(cdp, { x: start.x + start.width / 2, y: start.y + start.height / 2 }, 120, -300, 10);
    await expect.poll(async () => (await word.boundingBox())!.y).not.toBeCloseTo(start.y, -1);

    const words = scene(page).locator(":scope > div > div");
    const n = await words.count();
    for (let k = 0; k < 4; k++) {
      const b = (await words.nth(n - 2 - k * 7).boundingBox())!;
      await swipe(cdp, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, 40 - (b.x + b.width / 2), 800 - (b.y + b.height / 2), 10);
    }
    const bag = await page.getByTestId("pocket").evaluate((host) => {
      const r = host.shadowRoot!.querySelector('[data-testid="pocket-pouch"]')!.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await page.waitForTimeout(1_000);
    expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.getAttribute("data-testid"), bag)).toBe("pocket");

    await settles(page, "idle", () => flick(cdp, page, /rising|idle/));
    await expect(scene(page)).toHaveCount(0);
    await expect.poll(() => skyDom(page), { timeout: 8_000 }).toBe(before);
    await nameEl(page).tap();
    await expect(nameEl(page)).toHaveText("Sandwich");
  });
});

test("the cord lifts out of the way while a neighbor letter is open and drops back once it is folded", async ({ page }) => {
  await ready(page);
  const letter = "neighbor-noise-complaint";
  await page.evaluate((id) => (window as any).__pocket.give(id), letter);
  await page.evaluate((id) => (window as any).__pocket.hold(id), letter);
  const view = page.getByTestId("neighbor-letter");
  await expect(view).toHaveAttribute("data-phase", "open");
  await expect.poll(async () => (await handleCenter(page)).y).toBeLessThan(0);
  await page.getByTestId("neighbor-letter-close").click();
  await expect(view).toHaveCount(0, { timeout: 3_000 });
  await expect.poll(async () => (await handleCenter(page)).y).toBeGreaterThan(0);
});
