import type { Page } from "@playwright/test";
import { expect } from "../support/fixtures";

export function terminal(page: Page, id: string) {
  const frame = page.frameLocator("[data-testid=arcade-stage] iframe");
  return { screen: frame.getByTestId(id), rows: frame.locator(".xterm-rows") };
}

export async function leaveAndCount(page: Page) {
  await page.getByTestId("arcade-exit").click();
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-mode", "room");
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect.poll(() => page.workers().length).toBe(0);
  return { frames: await page.locator("iframe").count(), workers: page.workers().length };
}
