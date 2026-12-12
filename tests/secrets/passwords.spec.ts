import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test, expect, readProbe } from "../support/fixtures";
import { expectPortrait, nameEl, openHome, typeSecret } from "../support/site";
import { secretHashes } from "../support/secretHashes";
import { sha256 } from "../../src/utils/cryptography";
import type { Page } from "@playwright/test";

const PASSWORDS_FILE = "tests/passwords.local.json";
const passwordsPath = resolve(__dirname, "..", "passwords.local.json");

function passwordFor(hash: string): string {
  if (!existsSync(passwordsPath)) {
    throw new Error(`${PASSWORDS_FILE} does not exist. Copy tests/passwords.example.json there and fill in the password for ${hash}.`);
  }
  const passwords: Record<string, string> = JSON.parse(readFileSync(passwordsPath, "utf8"));
  const password = passwords[hash];
  if (typeof password !== "string" || password.trim() === "") {
    throw new Error(`${PASSWORDS_FILE} has no password for ${hash}.`);
  }
  return password;
}

async function observableState(page: Page) {
  const probe = await readProbe(page);
  return JSON.stringify({
    title: await page.title(),
    url: page.url(),
    body: await page.evaluate(() => document.body.innerHTML),
    played: probe.played,
    opened: probe.opened,
    canvasText: probe.canvasText,
    canvasImages: probe.canvasImages,
  });
}

async function expectSettled(page: Page) {
  await expect
    .poll(async () => {
      const before = await observableState(page);
      await page.waitForTimeout(300);
      return before === (await observableState(page));
    })
    .toBe(true);
}

test.use({ allowExternalRequests: true, access: "none" });

for (const hash of secretHashes) {
  test(`secret ${hash}`, async ({ page }) => {
    const password = passwordFor(hash);
    expect(await sha256(password.toLowerCase().replace(/\s+/g, "")), `${PASSWORDS_FILE} entry for ${hash} does not hash to it`).toBe(hash);

    await openHome(page);
    await nameEl(page).click();
    await expect(nameEl(page)).toHaveText("Sandwich");
    await expectPortrait(page, "/images/sandwich.webp");
    await expectSettled(page);
    const before = await observableState(page);

    await typeSecret(page, password);
    await expect(page.getByTestId("secret-unlock-pulse"), "the unlock did not fire").toBeAttached();
    await expect(page.getByTestId("secret-typing-text")).toHaveCount(0, { timeout: 3_000 });
    await expect.poll(async () => (await readProbe(page)).cryptoInFlight, { timeout: 15_000 }).toBe(0);
    expect((await readProbe(page)).cryptoFailures, "decryption failed").toEqual([]);
    await expect.poll(() => observableState(page), { message: "nothing observable changed", timeout: 15_000 }).not.toBe(before);
  });
}
