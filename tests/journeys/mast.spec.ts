import { test, expect } from "../support/fixtures";
import { Hand, add, cross, found, norm, scale } from "./drive";

test.use({ access: "none" });

test("carry the flag to the lamp post by the hatch and fly it there", async ({ page }, info) => {
  await page.goto("/moon");
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-mode", "play", { timeout: 60_000 });
  const hand = await Hand.on(page, info);
  const map = await hand.map();
  let seen = false;
  for (let k = 0; k < 6 && !seen; k++) {
    const up = norm(map.hatch);
    const side = norm(cross(up, [0, 0, 1]));
    const round = add(map.hatch, add(scale(side, Math.cos(k)), scale(cross(up, side), Math.sin(k))), 2.8);
    await hand.walkTo(round, 0.8, { run: true, limit: 60_000 });
    await hand.face(map.hatch, -0.1);
    await hand.snap(`hatch-${k}`);
    seen = await hand.sweepFor(/^mast$/, [0.1, 0.4, -0.2]);
  }
  expect(seen).toBe(true);
  await hand.snap("post");
  await hand.tap();
  await expect(page.getByTestId("moon-world")).toHaveAttribute("data-flag", "mast", { timeout: 3_000 });
  await page.waitForTimeout(1200);
  await hand.snap("full-mast");
  expect(await found(page)).toContain("moon-full-mast");
});
