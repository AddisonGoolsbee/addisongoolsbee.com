import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "../support/fixtures";
import { leaveAndCount, terminal } from "./arcade-terminal";

test.use({ allowExternalRequests: true });
test.describe.configure({ timeout: 90_000 });

const names = (JSON.parse(readFileSync(resolve(__dirname, "../../public/arcade-games/pokemon-quiz/pokemon.json"), "utf8")) as { name: string }[]).map((p) => p.name);
const asked = async (text: Promise<string>) => Number(/(\d+):\s*$/.exec(await text)![1]);

test("the quiz runs unchanged in Python on the cabinet, moves through its menus and steps away on Escape", async ({ page }) => {
  await page.goto("/arcade?solo=pokemon-quiz");
  const term = terminal(page, "pokemon-quiz");
  await expect(term.screen).toHaveAttribute("data-state", "running", { timeout: 45_000 });
  await expect(term.rows).toContainText("Choose Mode:");
  await expect(term.rows).toContainText("> Name 'em");
  await page.keyboard.press("ArrowDown");
  await expect(term.rows).toContainText("> By number");
  await page.keyboard.press("Enter");
  await expect(term.rows).toContainText("Choose Selection Type");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(term.rows).toContainText(/\d+:\s*$/);
  await page.keyboard.type(names[await asked(term.rows.innerText())].slice(0, 5));
  await page.keyboard.press("Control+C");
  await expect(term.rows).toContainText("Hooray!");
  await expect(term.screen).toHaveAttribute("data-state", "done");
  await page.keyboard.press("x");
  await expect(term.screen).toHaveAttribute("data-state", "running");
  await expect(term.rows).toContainText("Choose Mode:");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-exited", "true");
});

test("a touch player gets a key row whose end key stops a by-number run", async ({ page }) => {
  await page.goto("/arcade-games/pokemon-quiz/index.html?reduced=0&touch=1");
  const screen = page.getByTestId("pokemon-quiz");
  await expect(screen).toHaveAttribute("data-state", "running", { timeout: 45_000 });
  const rows = page.locator(".xterm-rows");
  await expect(rows).toContainText("> Name 'em");
  const key = (name: string) => page.locator(`#keys button[data-key="${name}"]`);
  await expect(page.locator("#keys button")).toHaveText(["↑", "↓", "⌫", "⏎", "end"]);
  await key("down").click();
  await expect(rows).toContainText("> By number");
  await key("enter").click();
  await key("enter").click();
  await expect(rows).toContainText(/\d+:\s*$/);
  await page.keyboard.type(names[await asked(rows.innerText())].slice(0, 5));
  await expect(rows).toContainText(/\d+:\s*$/);
  await key("end").click();
  await expect(rows).toContainText("Hooray!");
  await expect(rows).toContainText("Accuracy: 100.0%");
});

test("at the cabinet in the room the terminal comes up, and leaving takes the frame and its Python worker with it", async ({ page }) => {
  await page.goto("/arcade?game=pokemon-quiz");
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-mode", "game");
  const term = terminal(page, "pokemon-quiz");
  await expect(term.screen).toHaveAttribute("data-state", "running", { timeout: 45_000 });
  await expect(term.rows).toContainText("Choose Mode:");
  expect(await leaveAndCount(page)).toEqual({ frames: 0, workers: 0 });
});
