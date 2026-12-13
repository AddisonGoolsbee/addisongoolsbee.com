import { test, expect } from "../support/fixtures";
import { nameEl, openHome } from "../support/site";

const huePerFrame = (page: import("@playwright/test").Page) =>
  page.evaluate(
    () =>
      new Promise<number>((done) => {
        const hueOf = () => {
          const c = (document.querySelector('[data-testid="name"] span') as HTMLElement).style.color;
          const [r, g, b] = /rgb\((\d+), (\d+), (\d+)\)/.exec(c)!.slice(1).map((v) => Number(v) / 255);
          const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
          const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
          return (h * 60 + 360) % 360;
        };
        let last = hueOf(), total = 0, frames = 0;
        const step = () => {
          const now = hueOf();
          total += (now - last + 360) % 360;
          last = now;
          if (++frames < 40) requestAnimationFrame(step);
          else done(total / frames);
        };
        requestAnimationFrame(step);
      }),
  );

test("the rainbow name keeps one speed however often the name swaps", async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("looks")) return;
    sessionStorage.setItem("looks", JSON.stringify({ v: 1, persona: [], particles: [], backdrop: [], filter: [], name: ["rainbow"], marks: [], props: [], scene: [] }));
  });
  await openHome(page);
  const before = await huePerFrame(page);
  expect(before).toBeGreaterThan(1);
  for (let i = 0; i < 10; i++) {
    await nameEl(page).click();
    await page.waitForTimeout(60);
  }
  const after = await huePerFrame(page);
  expect(after).toBeLessThan(before * 1.5);
});
