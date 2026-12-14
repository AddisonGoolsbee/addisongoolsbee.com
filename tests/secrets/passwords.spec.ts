import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test, expect, readProbe } from "../support/fixtures";
import { BLURB_OPENING, expectPortrait, SANDWICH_PORTRAIT, nameEl, openHome, typeSecret } from "../support/site";
import { secretHashes, secretsSourcePath } from "../support/secretHashes";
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

const after = new Map(
  [...readFileSync(secretsSourcePath, "utf8").matchAll(/hash:\s*"([0-9a-f]{64})",\s*id:\s*"[^"]+",\s*after:\s*"([^"]+)"/g)].map((m) => [m[1], m[2]]),
);

const TRANSIENT = new Set(["secret-typing-text", "secret-unlock-pulse"]);

async function observableState(page: Page) {
  const probe = await readProbe(page);
  const dom = await page.evaluate((transient) => {
    const root = document.documentElement;
    const attrs = Object.fromEntries([...root.attributes].map((a) => [a.name, a.value]));
    const text = (id: string) => document.querySelector(`[data-testid="${id}"]`)?.textContent ?? null;
    const pictures = [...document.querySelectorAll<HTMLImageElement>('img[alt="Addison"]')].map((i) => [i.getAttribute("src"), i.getAttribute("style")]);
    const ids = [...new Set([...document.querySelectorAll("[data-testid]")].map((e) => e.getAttribute("data-testid")!))].filter((id) => !transient.includes(id)).sort();
    const store = (s: Storage) => Object.fromEntries(Object.keys(s).sort().map((k) => [k, s.getItem(k)]));
    const sheets = [...document.styleSheets].filter((s) => s.disabled).length;
    const message = document.querySelector('div[role="status"]')?.textContent ?? null;
    return { attrs, name: text("name"), blurb: text("blurb"), pictures, ids, local: store(localStorage), session: store(sessionStorage), sheets, message, links: [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")).sort() };
  }, [...TRANSIENT]);
  return JSON.stringify({ title: await page.title(), url: page.url(), ...dom, played: probe.played, opened: probe.opened, canvasText: [...new Set(probe.canvasText)].sort() });
}

async function expectSettled(page: Page) {
  await expect
    .poll(async () => {
      const before = await observableState(page);
      await page.waitForTimeout(500);
      return before === (await observableState(page));
    })
    .toBe(true);
}

test.use({ allowExternalRequests: true, access: "none" });

for (const hash of secretHashes) {
  test(`secret ${hash}`, async ({ page }) => {
    const password = passwordFor(hash);
    expect(await sha256(password.toLowerCase().replace(/\s+/g, "")), `${PASSWORDS_FILE} entry for ${hash} does not hash to it`).toBe(hash);

    const before = after.get(hash);
    if (before) await page.addInitScript((id) => localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: [`word:${id}`], held: null })), before);
    await openHome(page);
    await nameEl(page).click();
    await expect(nameEl(page)).toHaveText("Sandwich");
    await expectPortrait(page, SANDWICH_PORTRAIT);
    await expectSettled(page);
    const settled = await observableState(page);

    await typeSecret(page, password);
    await expect(page.getByTestId("secret-unlock-pulse"), "the unlock did not fire").toBeAttached();
    await expect(page.getByTestId("secret-typing-text")).toHaveCount(0, { timeout: 3_000 });
    await expect.poll(async () => (await readProbe(page)).cryptoInFlight, { timeout: 15_000 }).toBe(0);
    expect((await readProbe(page)).cryptoFailures, "decryption failed").toEqual([]);
    await expect.poll(() => observableState(page), { message: "nothing observable changed", timeout: 15_000 }).not.toBe(settled);
    await page.waitForTimeout(300);
    const start = page.getByTestId("blurb-start");
    if (await start.count()) {
      const text = (await start.textContent())!;
      if (text.startsWith("Howdy")) expect(text.startsWith(BLURB_OPENING), "only the home blurb opens with the greeting").toBe(true);
    }
  });
}
