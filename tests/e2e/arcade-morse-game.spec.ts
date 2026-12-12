import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "../support/fixtures";
import { leaveAndCount, terminal } from "./arcade-terminal";

test.use({ allowExternalRequests: true });
test.describe.configure({ timeout: 90_000 });

const source = readFileSync(resolve(__dirname, "../../public/arcade-games/morse-game/morseGame.py"), "utf8");
const letters = Object.fromEntries([...source.matchAll(/"([.-]+)": "([A-Z])"/g)].map(([, code, letter]) => [code, letter]));
const codes = Object.fromEntries(Object.entries(letters).map(([code, letter]) => [letter, code]));
const lastLine = async (text: Promise<string>) => (await text).trimEnd().split("\n").at(-1)!.trim();

test("the morse quiz runs unchanged, takes a letter for a code and ends on Ctrl+C, then Escape steps away", async ({ page }) => {
  await page.goto("/arcade?solo=morse-game");
  const term = terminal(page, "morse-game");
  await expect(term.screen).toHaveAttribute("data-state", "running", { timeout: 45_000 });
  await expect(term.rows).toContainText("Would you like to answer with the character or with the code?");
  await page.keyboard.type("char");
  await page.keyboard.press("Enter");
  await expect.poll(() => lastLine(term.rows.innerText())).toMatch(/^[.-]+$/);
  const shown = await lastLine(term.rows.innerText());
  await page.keyboard.type(letters[shown].toLowerCase());
  await expect(term.rows).toContainText(`${letters[shown]} is correct!`);
  await page.keyboard.press("Control+C");
  await expect(term.rows).toContainText("Accuracy: 100.0%");
  await expect(term.screen).toHaveAttribute("data-state", "done");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-exited", "true");
});

test("a touch player taps out a code on the key row and ends the run with end", async ({ page }) => {
  await page.goto("/arcade-games/morse-game/index.html?reduced=0&touch=1");
  const screen = page.getByTestId("morse-game");
  const rows = page.locator(".xterm-rows");
  await expect(screen).toHaveAttribute("data-state", "running", { timeout: 45_000 });
  await expect(page.locator("#keys button")).toHaveText(["•", "−", "⌫", "⏎", "end"]);
  await page.keyboard.type("code");
  await page.locator('#keys button[data-key="enter"]').click();
  await expect.poll(() => lastLine(rows.innerText())).toMatch(/^[A-Z]$/);
  const letter = await lastLine(rows.innerText());
  for (const mark of codes[letter]) await page.locator(`#keys button[data-key="${mark === "." ? "dot" : "dash"}"]`).click();
  await expect(rows).toContainText(codes[letter]);
  await page.locator('#keys button[data-key="enter"]').click();
  await expect(rows).toContainText(`${codes[letter]} is correct!`);
  await page.locator('#keys button[data-key="end"]').click();
  await expect(rows).toContainText("Accuracy: 100.0%");
});

test("at the cabinet in the room the quiz comes up, and leaving takes the frame and its Python worker with it", async ({ page }) => {
  await page.goto("/arcade?game=morse-game");
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-mode", "game");
  const term = terminal(page, "morse-game");
  await expect(term.screen).toHaveAttribute("data-state", "running", { timeout: 45_000 });
  await expect(term.rows).toContainText("Press CTRL+C to quit");
  expect(await leaveAndCount(page)).toEqual({ frames: 0, workers: 0 });
});
