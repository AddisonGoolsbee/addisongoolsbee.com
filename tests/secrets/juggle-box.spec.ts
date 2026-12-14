import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test, expect } from "../support/fixtures";
import { openHome, portraits, secretMessage, waitForEntrance } from "../support/site";
import { secretsSourcePath } from "../support/secretHashes";

const words: Record<string, string> = existsSync(resolve(__dirname, "../passwords.local.json")) ? JSON.parse(readFileSync(resolve(__dirname, "../passwords.local.json"), "utf8")) : {};
const hashOf = (id: string) => readFileSync(secretsSourcePath, "utf8").match(new RegExp(`hash:\\s*"([0-9a-f]{64})",\\s*id:\\s*"${id}"`))![1];
const word = (id: string) => words[hashOf(id)];

type Hooked = { __juggle: { configure(o: { seed: number; manual: boolean }): void; state(): { phase: string } | null; step(ms: number): void } };

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("on a phone the juggle word typed into the portrait box gives the find and starts juggle mode", async ({ page }) => {
  await openHome(page);
  await waitForEntrance(page);
  await page.evaluate(() => (window as unknown as Hooked).__juggle.configure({ seed: 5, manual: true }));
  const box = (await portraits(page).first().boundingBox())!;
  const y = (Math.max(box.y, 0) + Math.min(box.y + box.height, 844)) / 2;
  for (let i = 0; i < 3; i++) await page.touchscreen.tap(box.x + box.width / 2, y);
  const field = page.getByPlaceholder("Type secret here...");
  await expect(field).toBeFocused();

  await field.pressSequentially(word("juggle"), { delay: 40 });
  await page.keyboard.press("Enter");
  await expect(secretMessage(page).filter({ hasText: "Juggle Mode" })).toBeVisible();
  await expect(page.getByTestId("juggle-overlay")).toHaveAttribute("data-phase", "cutscene");
  await expect(field).not.toBeFocused();
  for (let i = 0; i < 40 && (await page.evaluate(() => (window as unknown as Hooked).__juggle.state()!.phase)) === "cutscene"; i++)
    await page.evaluate(() => (window as unknown as Hooked).__juggle.step(100));
  expect(await page.evaluate(() => (window as unknown as Hooked).__juggle.state()!.phase)).toBe("playing");
});
