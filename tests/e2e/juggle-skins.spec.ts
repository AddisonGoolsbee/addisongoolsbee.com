import { expect, test } from "../support/fixtures";

const SHOTS = process.env.SKIN_SHOTS;

for (const [name, viewport] of [
  ["desktop", { width: 1440, height: 900 }],
  ["phone", { width: 390, height: 844 }],
] as const) {
  test(`skin preview draws every skin's balls and thumbnails (${name})`, { tag: "@draw" }, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(viewport);
    await page.goto("/juggle-skins?t=1.3");
    const preview = page.getByTestId("skin-preview");
    await expect(preview).toHaveAttribute("data-ready", "true");
    for (const id of ["balls", "dice", "paper", "saucers", "donuts", "home-planets", "juggle-planets"]) {
      await expect(preview.locator(`[data-row="${id}"]`)).toHaveCount(1);
      await expect(preview.locator(`img[data-thumb="${id}"]`)).toHaveAttribute("src", /^data:image\/png;base64,/);
    }
    await expect(page.locator("p", { hasText: "draw calls" })).toContainText("triangles");
    const empty = await page.evaluate(() => {
      const gl = document.querySelector<HTMLCanvasElement>("[data-testid=skin-preview] canvas")!;
      const copy = Object.assign(document.createElement("canvas"), { width: gl.width, height: gl.height }).getContext("2d")!;
      copy.drawImage(gl, 0, 0);
      const k = gl.width / gl.getBoundingClientRect().width;
      const base = gl.getBoundingClientRect();
      return [...document.querySelectorAll<HTMLElement>("[data-slot]")]
        .filter((slot) => {
          const r = slot.getBoundingClientRect();
          const x = Math.round((r.left - base.left + r.width / 2) * k);
          const y = Math.round((r.top - base.top + r.height / 2) * k);
          let hit = 0;
          for (let dx = -3; dx <= 3; dx++) for (let dy = -3; dy <= 3; dy++) hit = Math.max(hit, copy.getImageData(x + dx * 2, y + dy * 2, 1, 1).data[3]);
          return hit === 0;
        })
        .map((slot) => `${slot.dataset.skin}#${slot.dataset.slot}`);
    });
    expect(empty).toEqual([]);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/preview-${name}.png`, fullPage: true });
  });
}
