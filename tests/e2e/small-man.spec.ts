import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { nameEl, openHome, waitForEntrance } from "../support/site";

const sizes = (page: Page) =>
  page.evaluate(() => {
    const h = (s: string) => Math.round(document.querySelector(s)!.getBoundingClientRect().height);
    return { portrait: h("img[data-portrait]"), moon: h("[data-testid=moon]"), ring: h("[data-testid=planet-ring]"), card: Math.round(document.querySelector("[data-testid=blurb]")!.getBoundingClientRect().width) };
  });

async function settled(page: Page) {
  await waitForEntrance(page);
  await expect(page.getByTestId("moon")).toHaveAttribute("data-state", "home");
  await page.waitForTimeout(1_200);
}

test("zooming the page out to small man shrinks the portrait, moon and planets with the card", async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1600 });
  await openHome(page);
  await settled(page);
  const full = await sizes(page);

  await page.setViewportSize({ width: 1280, height: 800 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 2560, height: 1600, deviceScaleFactor: 0.5, mobile: false });
  await openHome(page, "/", null);
  await expect(nameEl(page)).toHaveText("Small Man");
  await settled(page);
  const small = await sizes(page);
  for (const part of ["portrait", "moon", "ring"] as const) expect(small[part] / full[part]).toBeCloseTo(0.45, 1);
  expect(small.card).toBe(full.card);
});
