import { test, expect, HIGH_FIVES_AFTER, HIGH_FIVES_BEFORE } from "../support/fixtures";
import { blurb, changelog, nameEl, navButton, openHome, portraits, waitForEntrance } from "../support/site";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("stacks the blurb above the portrait without horizontal overflow", async ({ page }) => {
  await openHome(page);
  await expect(blurb(page)).toBeVisible();
  await expect
    .poll(async () => {
      const blurbBox = (await blurb(page).boundingBox())!;
      const portraitBox = (await portraits(page).first().boundingBox())!;
      return Math.round(blurbBox.y + blurbBox.height - portraitBox.y);
    })
    .toBeLessThanOrEqual(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  for (const name of ["party", "changelog"]) await expect(navButton(page, name)).toBeInViewport();
  for (const href of ["https://www.linkedin.com/in/addisongoolsbee", "https://github.com/addisongoolsbee", "resume.pdf"]) {
    await expect(blurb(page).locator(`a[href="${href}"]`)).toBeInViewport();
  }
});

test("puts the name on its own line below 'My name is'", async ({ page }) => {
  await openHome(page);
  await waitForEntrance(page);
  const intro = (await page.getByText("My name is").boundingBox())!;
  const name = (await nameEl(page).boundingBox())!;
  expect(name.y).toBeGreaterThan(intro.y + 5);
});

const asSpeedClapper = () => {
  if (localStorage.getItem("high-fives") !== null) return;
  localStorage.setItem("high-fives", "1600");
  localStorage.setItem("high-fives-seal", ((1600 + 1) * 7919).toString(36));
  localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: ["high-five-25", "high-five-100", "high-five-400", "high-five-1600"], held: null }));
};

for (const [width, height] of [[320, 568], [360, 640], [375, 667], [390, 844], [414, 896]]) {
  test(`at ${width}x${height} the Speed Clapper's card fades into solid paper at both scroll edges, never into the sky`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(asSpeedClapper);
    await openHome(page, "/", "Speed Clapper");
    await waitForEntrance(page);
    const box = page.locator(".blurb-scroll");
    const offPaper = async (edge: "top" | "bottom") => {
      const fade = page.locator(`[data-fade=${edge}]`);
      await expect(fade).toHaveCSS("opacity", "1");
      const r = (await fade.boundingBox())!;
      const y = edge === "top" ? Math.ceil(r.y) + 1 : Math.floor(r.y + r.height) - 2;
      const inset = edge === "top" ? 24 : 4;
      const png = await page.screenshot({ clip: { x: Math.ceil(r.x) + inset, y, width: Math.floor(r.width) - 2 * inset, height: 1 } });
      return page.evaluate(async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const g = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height }).getContext("2d")!;
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, img.width, img.height).data;
        const paper = getComputedStyle(document.documentElement).getPropertyValue("--c-moonlit").trim();
        const [r, gr, b] = [1, 3, 5].map((i) => parseInt(paper.slice(i, i + 2), 16));
        let n = 0;
        for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - r) + Math.abs(d[i + 1] - gr) + Math.abs(d[i + 2] - b) > 40) n++;
        return n;
      }, `data:image/png;base64,${png.toString("base64")}`);
    };
    await expect(box).toHaveAttribute("data-more", "1");
    expect(await offPaper("bottom"), "pixels at the bottom edge that are not paper").toBe(0);
    await box.evaluate((el) => el.scrollBy(0, 80));
    expect(await offPaper("top"), "pixels at the top edge that are not paper").toBe(0);
  });
}

for (const [width, height] of [[390, 844], [375, 667], [360, 800], [430, 932], [480, 854], [540, 720], [600, 960]]) {
  test(`at ${width}x${height} the Clap button and the global count show without scrolling, before and after a clap`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openHome(page);
    await waitForEntrance(page);
    const clap = page.getByRole("button", { name: "Clap", exact: true });
    const shown = () =>
      page.evaluate(() => {
        const box = document.querySelector(".blurb-scroll")!;
        const fade = box.hasAttribute("data-more") ? 2.5 * parseFloat(getComputedStyle(document.documentElement).fontSize) : 0;
        const { top, bottom } = box.getBoundingClientRect();
        const count = [...box.querySelectorAll("p")].find((p) => p.textContent!.endsWith("global claps"))!;
        const inside = (el: Element) => ((r) => r.top >= top && r.bottom <= bottom - fade)(el.getBoundingClientRect());
        return {
          overflow: box.hasAttribute("data-more"),
          button: inside(box.querySelector("[data-high-five]")!),
          count: inside(count),
          page: document.documentElement.scrollHeight - innerHeight,
          card: Math.round(document.querySelector("[data-testid=blurb]")!.getBoundingClientRect().height),
        };
      });
    await expect(page.getByText(`${HIGH_FIVES_BEFORE.toLocaleString("en-US")} global claps`)).toBeVisible();
    const before = await shown();
    expect(before).toMatchObject({ overflow: true, button: true, count: true, page: 0 });
    await clap.tap();
    await expect(page.getByText(`${HIGH_FIVES_AFTER.toLocaleString("en-US")} global claps`)).toBeVisible();
    await expect(page.getByTestId("my-high-fives")).toBeVisible();
    expect(await shown()).toEqual(before);
  });
}

test("the Clap button mounts once and leaves one confetti canvas when the card turns Speed Clapper and the phone turns sideways", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("high-fives") !== null) return;
    localStorage.setItem("high-fives", "1599");
    localStorage.setItem("high-fives-seal", ((1599 + 1) * 7919).toString(36));
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: ["high-five-25", "high-five-100", "high-five-400"], held: null }));
  });
  await openHome(page);
  await waitForEntrance(page);
  const clap = page.locator("[data-high-five]");
  await clap.evaluate((el) => ((el as HTMLElement & { first?: boolean }).first = true));
  const claps = async () => {
    for (let i = 0; i < 4; i++) {
      await clap.press("Enter");
      await page.waitForTimeout(60);
    }
  };
  await claps();
  await expect(nameEl(page)).toHaveText("Speed Clapper");
  await page.setViewportSize({ width: 700, height: 900 });
  await claps();
  await page.setViewportSize({ width: 390, height: 844 });
  await claps();
  await expect(page.getByTestId("high-five-confetti")).toHaveCount(1);
  await expect(clap).toHaveCount(1);
  expect(await clap.evaluate((el) => (el as HTMLElement & { first?: boolean }).first)).toBe(true);
});

test("the changelog fits on a phone", async ({ page }) => {
  await openHome(page);
  await navButton(page, "changelog").tap();
  await expect(changelog(page)).toBeInViewport({ ratio: 0.8 });
  await changelog(page).getByTestId("changelog-close").tap();
  await expect(changelog(page)).toHaveCount(0);
});

test("triple tapping the portrait opens a secret field that unlocks secrets", { tag: "@realtime" }, async ({ page }) => {
  await openHome(page);
  await waitForEntrance(page);
  const box = (await portraits(page).first().boundingBox())!;
  const x = box.x + box.width / 2;
  const y = (Math.max(box.y, 0) + Math.min(box.y + box.height, page.viewportSize()!.height)) / 2;
  for (let i = 0; i < 3; i++) await page.touchscreen.tap(x, y);
  const field = page.getByPlaceholder("Type secret here...");
  await expect(field).toBeVisible();
  await expect(field).toBeFocused();
  await field.fill("Bicycle Man");
  await expect(page.getByTestId("secret-typing-text")).toHaveText("Bicycle Man");
  await expect(page.getByTestId("secret-unlock-pulse")).toBeAttached();
  await expect(page.locator("[data-testid=starfield] .star[data-sprite]").first()).not.toBeEmpty();
  await field.press("Enter");
  await expect(field).toHaveValue("");
  await page.getByTestId("blurb").tap();
  await expect(field).toBeHidden();
});

test("the secret field opens clear of the moon and the planets, and the moon still takes taps", async ({ page }) => {
  await openHome(page);
  await waitForEntrance(page);
  const box = (await portraits(page).first().boundingBox())!;
  const x = box.x + box.width / 2;
  const y = (Math.max(box.y, 0) + Math.min(box.y + box.height, page.viewportSize()!.height)) / 2;
  for (let i = 0; i < 3; i++) await page.touchscreen.tap(x, y);
  const field = page.getByPlaceholder("Type secret here...");
  await expect(field).toBeVisible();
  const moon = page.getByTestId("moon").first();
  await expect(moon).toBeVisible();
  const layout = await page.evaluate(() => {
    const field = document.querySelector("#secret-input")!.getBoundingClientRect();
    const others = [
      document.querySelector('canvas[data-testid="moon"]'),
      document.querySelector('a[aria-label="home"]'),
      document.querySelector('[data-testid="name"]'),
      ...document.querySelectorAll('[data-testid^="planet-"]'),
    ].filter((el): el is Element => !!el);
    const hits = others.filter((el) => {
      const o = el.getBoundingClientRect();
      return o.left < field.right && field.left < o.right && o.top < field.bottom && field.top < o.bottom;
    });
    return { checked: others.length, hits: hits.map((el) => el.getAttribute("data-testid") ?? el.tagName), inView: field.top >= 0 && field.bottom <= innerHeight };
  });
  expect(layout.checked).toBeGreaterThanOrEqual(5);
  expect(layout.hits).toEqual([]);
  expect(layout.inView).toBe(true);
  const m = (await moon.boundingBox())!;
  await page.touchscreen.tap(m.x + m.width / 2, m.y + m.height / 2);
  for (let i = 0; i < 9 && !page.url().endsWith("/moon"); i++) {
    await page.waitForTimeout(500);
    const b = await moon.boundingBox({ timeout: 1000 }).catch(() => null);
    if (!b) break;
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  }
  await expect(page).toHaveURL(/\/moon$/, { timeout: 10_000 });
});

test("the secret field starts fresh after each word, so the next word counts", async ({ page }) => {
  await openHome(page);
  await waitForEntrance(page);
  const box = (await portraits(page).first().boundingBox())!;
  const x = box.x + box.width / 2;
  const y = (Math.max(box.y, 0) + Math.min(box.y + box.height, page.viewportSize()!.height)) / 2;
  for (let i = 0; i < 3; i++) await page.touchscreen.tap(x, y);
  const field = page.getByPlaceholder("Type secret here...");
  await expect(field).toBeFocused();
  await field.pressSequentially("bicycle man", { delay: 40 });
  await expect(field).toHaveValue("");
  await expect(page.locator("[data-testid=starfield] .star[data-sprite]").first()).toBeAttached();
  await page.waitForTimeout(2000);
  await field.pressSequentially("tidy", { delay: 40 });
  await expect(field).toHaveValue("");
  await expect(page.locator("[data-testid=starfield] .star[data-sprite]")).toHaveCount(0);
});

test("three slow taps still open the field", async ({ page }) => {
  await openHome(page);
  await waitForEntrance(page);
  const box = (await portraits(page).first().boundingBox())!;
  const x = box.x + box.width / 2;
  const y = (Math.max(box.y, 0) + Math.min(box.y + box.height, page.viewportSize()!.height)) / 2;
  const field = page.getByPlaceholder("Type secret here...");
  await expect(field).toBeHidden();
  const taps = async () => {
    for (let i = 0; i < 3; i++) {
      await page.touchscreen.tap(x, y);
      await page.waitForTimeout(250);
    }
  };
  await taps();
  await expect(field).toBeVisible();
  await expect(field).toBeFocused();
});

test("a long press on the portrait spins it like an Alt click, and a quick tap does not", { tag: "@realtime" }, async ({ page }) => {
  await openHome(page);
  await waitForEntrance(page);
  const box = (await portraits(page).first().boundingBox())!;
  const x = box.x + box.width / 2;
  const y = (Math.max(box.y, 0) + Math.min(box.y + box.height, page.viewportSize()!.height)) / 2;
  const spun = () => page.evaluate(() => (JSON.parse(localStorage.getItem("pocket") ?? "{}").found ?? []).includes("alt:spin"));
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchEnd") => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  await touch("touchStart");
  await page.waitForTimeout(150);
  await touch("touchEnd");
  await page.waitForTimeout(900);
  expect(await spun()).toBe(false);
  await touch("touchStart");
  await page.waitForTimeout(900);
  await touch("touchEnd");
  await expect.poll(spun).toBe(true);
  await expect(page.getByPlaceholder("Type secret here...")).toBeHidden();
});
