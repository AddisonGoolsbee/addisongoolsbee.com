import { expect, test } from "../support/fixtures";
import { exitsSolo, gameFrame, inked, stepsAway } from "./arcade-frame-kit";

type Roygbiv = Window & { mode: string; wdEnd: (won: number) => void };
const mode = (frame: import("@playwright/test").Frame) => frame.evaluate(() => (window as unknown as Roygbiv).mode);

test.describe("ROYGBIV", () => {
  test("loads its title, starts on a key and reports the run", async ({ page }) => {
    await page.goto("/arcade?solo=roygbiv");
    const frame = await gameFrame(page, "roygbiv");
    await expect.poll(() => mode(frame)).toBe("title");
    await expect.poll(() => inked(frame, "#c")).toBeGreaterThan(200);
    await page.getByTestId("arcade-frame").focus();
    await page.keyboard.press("Space");
    await expect.poll(() => mode(frame)).not.toBe("title");
    await frame.evaluate(() => (window as unknown as Roygbiv).wdEnd(0));
    await expect(page.getByTestId("arcade-solo")).toHaveAttribute("data-best", /^\d+$/);
  });

  exitsSolo("roygbiv");
  stepsAway("roygbiv", (frame) => expect.poll(() => mode(frame)).toBe("title"));
});
