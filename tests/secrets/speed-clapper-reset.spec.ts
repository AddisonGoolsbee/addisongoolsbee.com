import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test, expect } from "../support/fixtures";
import { DEFAULT_NAME, nameEl, openHome, typeSecret } from "../support/site";
import { secretsSourcePath } from "../support/secretHashes";

const passwordsPath = resolve(__dirname, "..", "passwords.local.json");
const words: Record<string, string> = existsSync(passwordsPath) ? JSON.parse(readFileSync(passwordsPath, "utf8")) : {};
const hash = readFileSync(secretsSourcePath, "utf8").match(/hash:\s*"([0-9a-f]{64})",\s*id:\s*"normalize"/)?.[1];

test("going back to normal at seventeen hundred claps keeps the Speed Clapper off across a reload and the next clap", async ({ page }) => {
  const word = hash && words[hash];
  test.skip(!word, "needs the reset word in tests/passwords.local.json");
  await page.addInitScript(() => {
    if (localStorage.getItem("high-fives") !== null) return;
    localStorage.setItem("high-fives", "1700");
    localStorage.setItem("high-fives-seal", ((1700 + 1) * 7919).toString(36));
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: ["high-five-25", "high-five-100", "high-five-400", "high-five-1600"], held: null }));
  });
  await openHome(page, "/", "Speed Clapper");
  await typeSecret(page, word!);
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
  await page.reload();
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
  await expect(page.getByTestId("speed-clap")).toHaveCount(0);
  await page.getByRole("button", { name: "Clap", exact: true }).click();
  await page.waitForTimeout(300);
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
});

test("a tab that was open before going back to normal drops the Speed Clapper on its next load too", async ({ page, context }) => {
  const word = hash && words[hash];
  test.skip(!word, "needs the reset word in tests/passwords.local.json");
  await context.addInitScript(() => {
    if (!location.protocol.startsWith("http") || localStorage.getItem("high-fives") !== null) return;
    localStorage.setItem("high-fives", "1700");
    localStorage.setItem("high-fives-seal", ((1700 + 1) * 7919).toString(36));
    localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: ["high-five-25", "high-five-100", "high-five-400", "high-five-1600"], held: null }));
  });
  await openHome(page, "/", "Speed Clapper");
  const other = await context.newPage();
  await openHome(other, "/", "Speed Clapper");
  await page.bringToFront();
  await typeSecret(page, word!);
  await expect(nameEl(page)).toHaveText(DEFAULT_NAME);
  await expect(nameEl(other)).toHaveText(DEFAULT_NAME);
  await other.reload();
  await expect(nameEl(other)).toHaveText(DEFAULT_NAME);
  await expect(other.getByTestId("speed-clap")).toHaveCount(0);
});
