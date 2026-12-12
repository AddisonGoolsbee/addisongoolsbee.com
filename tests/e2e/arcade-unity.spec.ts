import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "../support/fixtures";

const UNITY = [
  ["falling-blocks", "Falling Blocks"],
  ["ice-puzzle", "Ice Puzzle"],
  ["orange-addison", "Orange Addison"],
  ["headstrong", "Headstrong"],
  ["bicycle-scramble", "Bike Scramble"],
] as const;

for (const [id, title] of UNITY) {
  const built = existsSync(resolve(__dirname, `../../public/arcade-games/${id}/index.html`));

  test(`${title} has a cabinet exactly when its Unity build is in public/arcade-games/${id}`, async ({ page }) => {
    await page.goto(`/arcade?game=${id}`);
    await expect(page.getByTestId("arcade")).toHaveAttribute("data-room", "ready");
    await expect(page.getByTestId("arcade")).toHaveAttribute("data-game", built ? id : "");
    if (!built) await expect(page.getByRole("table", { name: /Your best run/ }).getByRole("rowheader", { name: title })).toHaveCount(0);
    else {
      await expect(page.frameLocator("[data-testid=arcade-stage] iframe").locator("canvas#unity-canvas")).toBeVisible();
      await page.getByTestId("arcade-exit").click();
      await expect(page.locator("iframe")).toHaveCount(0);
    }
  });
}
