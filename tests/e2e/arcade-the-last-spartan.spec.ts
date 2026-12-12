import type { Frame } from "@playwright/test";
import { expect, test } from "../support/fixtures";
import { exitsSolo, gameFrame, inked, phone, stepsAway } from "./arcade-frame-kit";

const title = (frame: Frame) => frame.evaluate(() => getComputedStyle(document.getElementById("tt")!).display);

test.describe("The Last Spartan", () => {
  test("loads its title over the battlefield and starts on Enter", async ({ page }) => {
    await page.goto("/arcade?solo=the-last-spartan");
    const frame = await gameFrame(page, "the-last-spartan");
    await expect.poll(() => title(frame)).toBe("flex");
    await expect(frame.locator("#i")).toBeHidden();
    await page.getByTestId("arcade-frame").focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => title(frame)).toBe("none");
    await expect.poll(() => inked(frame, "#c")).toBeGreaterThan(200);
    expect(await page.evaluate(() => localStorage.getItem("mjf_tls"))).toBeNull();
  });

  test.describe("on a phone", () => {
    test.use(phone);
    test("the on-screen buttons send the game's keys", async ({ page }) => {
      await page.goto("/arcade?solo=the-last-spartan");
      const frame = await gameFrame(page, "the-last-spartan");
      await expect.poll(() => title(frame)).toBe("flex");
      const box = (await page.getByTestId("arcade-frame").boundingBox())!;
      const enter = (await frame.locator("[data-key=Enter]").boundingBox())!;
      await page.touchscreen.tap(enter.x + enter.width / 2, enter.y + enter.height / 2);
      await expect.poll(() => title(frame)).toBe("none");
      expect(box.width).toBeLessThan(390);
    });
  });

  exitsSolo("the-last-spartan");
  stepsAway("the-last-spartan", (frame) => expect.poll(() => title(frame)).toBe("flex"));
});
