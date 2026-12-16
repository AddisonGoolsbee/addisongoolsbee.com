import { expect, test } from "../support/fixtures";
import type { Page } from "@playwright/test";

test.use({ scene: "3d" });

const FOUND = ["quiet-power-mittens", "neighbor-noise-complaint", "neighbor-cease-and-desist", "neighbor-postcard", "neighbor-invitation"];

async function walk(page: Page, to: RegExp) {
  await page.keyboard.down("KeyW");
  await expect(page).toHaveURL(to, { timeout: 15_000 });
  await page.keyboard.up("KeyW");
}

async function concertClaps(page: Page) {
  const root = page.getByTestId("hush");
  await page.waitForFunction(() => !!window.__far && !!window.__concert, null, { timeout: 10_000 });
  await expect(root).toHaveAttribute("data-concert", "wait");
  const [x, , z] = await page.evaluate(() => window.__concert!.state().stage);
  await page.evaluate(([x, z]) => window.__far!.stand(x, 0.4, z), [x, z] as const);
  await expect(root).toHaveAttribute("data-concert", "greet");
  await page.evaluate(() => window.__concert!.begin());
  const clap = page.getByTestId("concert-clap");
  await expect(clap).toBeVisible();
  await page.evaluate(() => document.exitPointerLock());
  for (let guard = 0; guard < 200; guard++) {
    const [s, now] = await page.evaluate(() => [window.__concert!.state(), performance.now()] as const);
    expect(s.phase).toBe("play");
    if (s.total > 0) return;
    if (s.next === null || s.next - now > 300) {
      await page.waitForTimeout(s.next === null ? 50 : Math.min(250, s.next - now - 250));
      continue;
    }
    await page.waitForTimeout(Math.max(0, s.next - now - 40));
    await clap.click();
    await page.waitForTimeout(150);
  }
  throw new Error("no clap counted");
}

test("walking into Hush through the back doorway, and back again, the concert keeps its Clap button", { tag: "@realtime" }, async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript((found) => {
    if (localStorage.getItem("pocket") !== null) return;
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: found, found, held: null }));
    localStorage.setItem("quiet-mittens", "off");
  }, FOUND);
  await page.goto("/neighbor");
  await page.waitForFunction(() => !!window.__house, null, { timeout: 30_000 });
  await expect(page.getByTestId("neighbor-house")).toHaveAttribute("data-house", "empty");
  await page.waitForFunction(() => window.__realm!.stats().ready.includes("hush"), null, { timeout: 40_000 });
  const size = page.viewportSize()!;
  await page.mouse.click(size.width / 2, size.height / 2);

  const throughBack = async () => {
    await page.evaluate(() => {
      window.__house!.stand(0, 0, -5.6);
      window.__house!.face(0, 1.5, -12);
    });
    await walk(page, /\/hush$/);
  };
  await throughBack();
  await concertClaps(page);

  await page.evaluate(() => {
    window.__far!.stand(0, 0, 12.6);
    window.__far!.face(0, 1.5, 20);
  });
  await walk(page, /\/neighbor$/);
  await page.waitForFunction(() => !!window.__house, null, { timeout: 10_000 });
  await expect(page.getByTestId("concert-clap")).toHaveCount(0);
  await throughBack();
  await concertClaps(page);
});
