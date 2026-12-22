import { test, expect } from "../support/fixtures";
import { openHome, pageTime, waitForEntrance } from "../support/site";

// software compositing reads WebGL canvases back, and Chrome logs a GPU stall warning for it
test.use({ scene: "3d" });

test("loading the home page prints only the blurry face line to the console", async ({ page }) => {
  const lines: string[] = [];
  page.on("console", (m) => {
    if (!m.text().startsWith("[vite]")) lines.push(`${m.type()}: ${m.text()}`);
  });
  await openHome(page);
  await waitForEntrance(page);
  await pageTime(page, 1500);
  expect(lines).toEqual(["log: blurry face"]);
});
