import { test, expect } from "../support/fixtures";
import { openHome, portraits, typeSecret, waitForEntrance } from "../support/site";
import type { Page } from "@playwright/test";

const highFive = (page: Page) => page.getByRole("button", { name: "High five" });

const canvas = (page: Page) => page.getByTestId("particle-portrait");

async function shade(page: Page, x: number, y: number) {
  const png = await page.screenshot({ clip: { x: x - 30, y: y - 30, width: 60, height: 60 } });
  return page.evaluate(async (b64) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const g = new OffscreenCanvas(img.width, img.height).getContext("2d")!;
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, img.width, img.height).data;
    const lum: number[] = [];
    for (let i = 0; i < d.length; i += 4) lum.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
    return lum.sort((a, b) => a - b)[lum.length >> 1];
  }, png.toString("base64"));
}

async function face(page: Page) {
  const b = (await portraits(page).first().boundingBox())!;
  return { centre: [b.x + b.width / 2, b.y + b.height / 2] as const, b };
}

async function confettiPortrait(page: Page) {
  await openHome(page);
  await waitForEntrance(page);
  for (let i = 0; i < 9; i++) await highFive(page).click();
  await expect(canvas(page)).toHaveAttribute("data-portrait", "plain");
  await highFive(page).click();
  await expect(canvas(page)).toHaveAttribute("data-portrait", "particles");
}

test("the tenth high five blows the face out from its centre, it reforms as confetti for good, and later presses blow it apart and reform it again", async ({ page }) => {
  await openHome(page);
  await waitForEntrance(page);
  const { centre } = await face(page);
  const photo = await shade(page, ...centre);
  await confettiPortrait(page);
  await expect(canvas(page)).toHaveAttribute("data-motion", "moving");
  await expect.poll(() => shade(page, ...centre), { timeout: 4000 }).toBeLessThan(photo * 0.6);
  await expect(canvas(page)).toHaveAttribute("data-motion", "still", { timeout: 15_000 });
  expect(Math.abs((await shade(page, ...centre)) - photo)).toBeLessThan(photo * 0.35);
  for (let i = 0; i < 15; i++) await highFive(page).click();
  await expect(canvas(page)).toHaveAttribute("data-portrait", "particles");
  await expect(canvas(page)).toHaveAttribute("data-motion", "still", { timeout: 15_000 });
  expect(Math.abs((await shade(page, ...centre)) - photo)).toBeLessThan(photo * 0.35);
});

test("hand stars are the static stars swelling and shrinking, with no second moving layer", async ({ page }) => {
  await page.addInitScript(() => localStorage.getItem("high-fives") ?? localStorage.setItem("high-fives", "24"));
  await openHome(page);
  await highFive(page).click();
  const sprites = page.locator("[data-testid=starfield] .star[data-sprite]");
  await expect(sprites.first()).toHaveText("✋");
  expect(await sprites.first().evaluate((el) => getComputedStyle(el).animationName)).toBe("star-swell");
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const ink = await page.getByTestId("particles").evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let a = 0;
    for (let i = 3; i < d.length; i += 4) a += d[i];
    return a;
  });
  expect(ink).toBe(0);
});

for (const [w, h] of [
  [1280, 800],
  [390, 844],
]) {
  test(`the typed word sits optically centred on its card at ${w} wide`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await openHome(page);
    await waitForEntrance(page);
    await page.clock.install();
    await page.clock.pauseAt(Date.now() + 60_000);
    await typeSecret(page, "neon");
    const card = page.getByTestId("secret-typing-text");
    await expect(card).toHaveText("neon");
    const m = await card.evaluate((el) => {
      const cs = getComputedStyle(el);
      const g = document.createElement("canvas").getContext("2d")!;
      g.font = `${cs.fontWeight} ${cs.fontSize} Fredoka`;
      const x = g.measureText("x");
      const range = document.createRange();
      range.selectNodeContents(el);
      const text = range.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      const baseline = text.top + x.fontBoundingBoxAscent;
      return { band: baseline - x.actualBoundingBoxAscent / 2, mid: box.top + box.height / 2, family: cs.fontFamily, weight: cs.fontWeight };
    });
    expect(m.family.startsWith("Fredoka")).toBe(true);
    expect(m.weight).toBe("600");
    expect(Math.abs(m.band - m.mid)).toBeLessThan(1.5);
  });
}

for (const [w, h] of [
  [1280, 800],
  [390, 844],
]) {
  test(`with every hand star swollen to its peak, the nav, High five, name and card link all take a real click at ${w} wide`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.addInitScript(() => localStorage.getItem("high-fives") ?? localStorage.setItem("high-fives", "24"));
    await openHome(page);
    await highFive(page).click();
    await expect(page.locator("[data-testid=starfield] .star[data-sprite]").first()).toHaveText("✋");
    const peaked = await page.evaluate(() => {
      const stars = [...document.querySelectorAll<HTMLElement>("[data-testid=starfield] .star[data-sprite]")];
      for (const s of stars)
        for (const a of s.getAnimations()) {
          a.effect!.updateTiming({ delay: 0 });
          a.pause();
          a.currentTime = Number(a.effect!.getTiming().duration) / 2;
        }
      return stars.every((s) => Math.abs(parseFloat(getComputedStyle(s).scale) - parseFloat(s.style.getPropertyValue("--peak"))) < 0.01);
    });
    expect(peaked).toBe(true);
    await page.evaluate(() => {
      const w = window as any;
      w.__hits = [];
      for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"])
        window.addEventListener(
          type,
          (e) => {
            if (type === "click") w.__hits.push(e.target);
            e.stopPropagation();
            e.preventDefault();
          },
          true,
        );
    });
    const targets = [
      page.getByRole("button", { name: "secrets", exact: true }),
      page.getByRole("button", { name: "party", exact: true }),
      page.getByRole("link", { name: "projects", exact: true }),
      page.getByRole("button", { name: "changelog", exact: true }),
      highFive(page),
      page.getByTestId("name"),
      page.getByText("past versions of the site", { exact: true }),
    ];
    for (const target of targets) {
      await target.evaluate((el) => el.scrollIntoView({ block: "center" }));
      const b = (await target.boundingBox())!;
      const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
      const hit = await target.evaluate((el, [x, y]) => {
        const at = document.elementFromPoint(x, y);
        return el.contains(at) ? "" : `${at?.tagName}.${at?.getAttribute("class")} [${at?.parentElement?.getAttribute("class")}]`;
      }, [x, y]);
      expect(hit, `${target} is covered at ${x},${y}`).toBe("");
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.up();
      expect(await target.evaluate((el) => el.contains((window as any).__hits.pop()))).toBe(true);
    }
  });
}
