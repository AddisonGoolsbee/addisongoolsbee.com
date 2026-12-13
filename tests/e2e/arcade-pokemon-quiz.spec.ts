import { expect, test } from "../support/fixtures";

test("name all 809 explains itself, takes typed names in order and ends on three wrong names", async ({ page }) => {
  await page.goto("/arcade?solo=pokemon-quiz");
  const game = page.getByTestId("pokemon-quiz");
  await expect(game).toHaveAttribute("data-state", "intro");
  await expect(game).toContainText("Name every one in order, starting at #1.");
  await page.keyboard.press("Enter");
  await expect(game).toHaveAttribute("data-state", "play");
  await expect(game).toHaveAttribute("data-next", "1");
  await page.keyboard.type("Bulbasaur");
  await page.keyboard.press("Enter");
  await expect(game).toHaveAttribute("data-score", "3");
  await expect(game).toHaveAttribute("data-next", "4");
  await expect(game.locator(".pq-chip")).toHaveText(["1Bulbasaur", "2Ivysaur", "3Venusaur"]);
  for (const [i, name] of ["pikachu", "eevee", "ditto"].entries()) {
    await page.keyboard.type(name);
    await expect(game).toHaveAttribute("data-strikes", String(i + 1));
    if (i < 2) await page.keyboard.press("Enter");
  }
  await expect(game).toHaveAttribute("data-state", "over");
  await expect(game).toContainText("#4 was Charmander");
  await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", "3");
});

test("at the cabinet Escape pauses a run, a second Escape steps away", async ({ page }) => {
  await page.goto("/arcade?game=pokemon-quiz");
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-mode", "game");
  const game = page.getByTestId("pokemon-quiz");
  await expect(game).toHaveAttribute("data-state", "intro");
  await page.keyboard.press("Enter");
  await expect(game).toHaveAttribute("data-state", "play");
  await page.keyboard.press("Escape");
  await expect(game).toHaveAttribute("data-state", "paused");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-mode", "room");
  await expect(page.getByTestId("pokemon-quiz")).toHaveCount(0);
});
