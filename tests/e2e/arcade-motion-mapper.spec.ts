import type { Page } from "@playwright/test";
import { expect, test } from "../support/fixtures";

test.describe.configure({ timeout: 90_000 });

const frame = (page: Page) => page.frameLocator("[data-testid=arcade-stage] iframe");

async function distinctColors(page: Page) {
  const shot = await page.getByTestId("arcade-stage").screenshot();
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, img.width, img.height).data;
    const colors = new Set<number>();
    for (let i = 0; i < px.length; i += 4 * 37) colors.add(((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4));
    return colors.size;
  }, shot.toString("base64"));
}

test("motion mapper runs from its own build, loads the arm, scores through the arcade and steps away on Escape", async ({ page }) => {
  await page.goto("/arcade?solo=motion-mapper");
  const game = frame(page);
  await expect(game.locator("canvas").first()).toBeVisible();
  await expect.poll(() => page.frames().at(-1)!.evaluate(() => performance.getEntriesByType("resource").filter((e) => e.name.endsWith(".glb")).length), { timeout: 60_000 }).toBe(17);
  await expect.poll(() => distinctColors(page), { timeout: 30_000 }).toBeGreaterThan(12);
  await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", "");
  await game.getByText("Reset", { exact: true }).click();
  await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", /^\d+$/);
  await game.locator("body").press("Escape");
  await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-exited", "true");
});

test("at the cabinet in the room the arm comes up, and leaving takes the frame with it", async ({ page }) => {
  await page.goto("/arcade?game=motion-mapper");
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-mode", "game");
  await expect(frame(page).locator("canvas").first()).toBeVisible();
  await page.getByTestId("arcade-exit").click();
  await expect(page.getByTestId("arcade")).toHaveAttribute("data-mode", "room");
  await expect(page.locator("iframe")).toHaveCount(0);
});
