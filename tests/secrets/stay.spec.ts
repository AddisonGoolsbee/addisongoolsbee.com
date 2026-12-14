import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { test, expect, readProbe } from "../support/fixtures";
import { navButton, nameEl, openHome, typeSecret } from "../support/site";
import { secretHashes, secretsSourcePath } from "../support/secretHashes";

const passwordsPath = resolve(__dirname, "..", "passwords.local.json");
const words: Record<string, string> = existsSync(passwordsPath) ? JSON.parse(readFileSync(passwordsPath, "utf8")) : {};
const after = new Map(
  [...readFileSync(secretsSourcePath, "utf8").matchAll(/hash:\s*"([0-9a-f]{64})",\s*id:\s*"[^"]+",\s*after:\s*"([^"]+)"/g)].map((m) => [m[1], m[2]]),
);

const card = async (page: Page) => [await nameEl(page).textContent(), await page.getByTestId("blurb-start").textContent()].join("\n");
const secretsPage = (page: Page) => page.getByText("Maybe there are some secrets hidden in this very window");
const onSecrets = (page: Page) => secretsPage(page).isVisible();

test.use({ allowExternalRequests: true, access: "none" });

for (const hash of secretHashes.filter((h) => words[h]?.trim())) {
  test(`${hash.slice(0, 6)} leaves the secrets page only if it changes the name or the blurb`, async ({ page }) => {
    const before = after.get(hash);
    if (before) await page.addInitScript((id) => localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: [`word:${id}`], held: null })), before);
    await openHome(page);
    const was = await card(page);
    await navButton(page, "secrets").click();
    await expect(secretsPage(page)).toBeVisible();
    const home = page.url();

    await typeSecret(page, words[hash]);
    await expect(page.getByTestId("secret-unlock-pulse"), "the unlock did not fire").toBeAttached();
    await expect.poll(async () => (await readProbe(page)).cryptoInFlight, { timeout: 15_000 }).toBe(0);
    await page.waitForTimeout(1200);
    if (page.url() !== home) return console.log(`STAY ${hash.slice(0, 6)} goes somewhere else`);
    const stayed = await onSecrets(page);
    if (!(await navButton(page, "secrets").isVisible()) || (!stayed && !(await nameEl(page).count()))) return console.log(`STAY ${hash.slice(0, 6)} takes over the whole page`);
    if (await page.getByTestId("changelog").isVisible()) {
      console.log(`STAY ${hash.slice(0, 6)} opens the changelog over the page, ${stayed ? "stayed" : "left"}`);
      return expect(stayed, "the changelog opened but the secrets page under it closed").toBe(true);
    }
    if (await page.getByTestId("total-reset").isVisible()) {
      console.log(`STAY ${hash.slice(0, 6)} asks over the page, ${stayed ? "stayed" : "left"}`);
      return expect(stayed, "the prompt opened but the secrets page under it closed").toBe(true);
    }
    if (stayed) await navButton(page, "secrets").click();
    const changed = (await card(page)) !== was;
    console.log(`STAY ${hash.slice(0, 6)} ${changed ? "changes the card" : "keeps the card"}, ${stayed ? "stayed" : "left"}`);
    expect(stayed, changed ? "the card changed but the secrets page stayed open" : "the card is the same but the secrets page closed").toBe(!changed);
  });
}
