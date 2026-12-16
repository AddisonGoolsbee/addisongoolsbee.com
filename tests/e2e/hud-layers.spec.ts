import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { openHome } from "../support/site";

test.use({ scene: "3d" });

const SHOTS = process.env.HUD_SHOTS;
const FOUND = ["high-five-25", "high-five-100", "quiet-power-mittens", "neighbor-noise-complaint", "neighbor-cease-and-desist", "neighbor-postcard", "neighbor-invitation"];

const say = (page: Page, text: string) =>
  page.evaluate(async (t) => ((await import("/src/utils/message.ts" as string)) as typeof import("../../src/utils/message")).showSecretMessage(t, 60_000), text);

const seed = (page: Page, claps = 0) =>
  page.addInitScript(
    ([found, n]) => {
      if (localStorage.getItem("pocket") !== null) return;
      localStorage.setItem("pocket", JSON.stringify({ v: 1, items: found, found, held: null }));
      localStorage.setItem("quiet-mittens", "off");
      if (!n) return;
      localStorage.setItem("high-fives", String(n));
      localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
    },
    [FOUND, claps] as const,
  );

const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

for (const [label, device] of [
  ["desktop", {}],
  ["a phone", phone],
] as const) {
  test.describe(label, () => {
    test.use(device);

    test("a toast sits above the concert Clap button", async ({ page }) => {
      test.setTimeout(90_000);
      await seed(page);
      await page.goto("/hush");
      await page.waitForFunction(() => !!window.__concert && !!window.__far, null, { timeout: 30_000 });
      const [x, , z] = await page.evaluate(() => window.__concert!.state().stage);
      await page.evaluate(([x, z]) => window.__far!.stand(x, 0.4, z), [x, z] as const);
      await expect(page.getByTestId("hush")).toHaveAttribute("data-concert", "greet");
      await page.evaluate(() => window.__concert!.begin());
      const clap = page.getByTestId("concert-clap");
      await expect(clap).toBeVisible();
      await say(page, "Next thing at 10,000,000.");
      const card = page.getByTestId("message").locator(".message");
      await expect(card).toBeVisible();
      await page.waitForTimeout(600);
      const c = (await card.boundingBox())!;
      const b = (await clap.boundingBox())!;
      expect(c.y + c.height, "the toast ends above the Clap button and its cue ring").toBeLessThanOrEqual(b.y - 10);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/concert-toast-${label.replace(/ /g, "-")}.png` });
    });
  });
}

test.describe("a phone", () => {
  test.use(phone);

  for (const [name, button, open] of [
    ["jukebox", "jukebox", "jukebox-panel"],
    ["pocket", "pocket-pouch", "pocket-panel"],
  ] as const) {
    test(`an open ${name} sits above the clap confetti`, async ({ page }) => {
      await seed(page, 6_553_600);
      await openHome(page);
      const clap = page.locator("[data-high-five]");
      const claps = async () => {
        for (let i = 0; i < 8; i++) {
          await clap.press("Enter");
          await page.waitForTimeout(60);
        }
      };
      await claps();
      await page.waitForTimeout(1_000);
      await page.keyboard.press("Escape");
      await page.getByTestId(button).click();
      const panel = page.getByTestId(open);
      await expect(panel).toBeVisible();
      await claps();
      await expect(panel).toBeVisible();
      const confetti = page.getByTestId("high-five-confetti");
      await expect.poll(async () => Number(await confetti.getAttribute("data-pieces"))).toBeGreaterThan(0);
      const z = (el: Element) => Number(getComputedStyle(el).zIndex);
      expect(await panel.evaluate(z)).toBeGreaterThan(await confetti.evaluate(z));
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-confetti-phone.png` });
    });
  }

  test("the pocket and the jukebox never stay open together", async ({ page }) => {
    await seed(page, 6_553_600);
    await openHome(page);
    await page.getByTestId("jukebox").click();
    await expect(page.getByTestId("jukebox-panel")).toBeVisible();
    await page.getByTestId("pocket-pouch").click();
    await expect(page.getByTestId("pocket-panel")).toBeVisible();
    await expect(page.getByTestId("jukebox-panel")).toHaveCount(0);
    await page.getByTestId("jukebox").click();
    await expect(page.getByTestId("jukebox-panel")).toBeVisible();
    await expect(page.getByTestId("pocket-panel")).toHaveCount(0);
  });
});
