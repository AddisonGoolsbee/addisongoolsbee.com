import { test, expect } from "../support/fixtures";
import { openHome, waitForEntrance } from "../support/site";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, scene: "3d" });

const asSpeedClapper = () => {
  if (localStorage.getItem("high-fives") !== null) return;
  localStorage.setItem("high-fives", "1600");
  localStorage.setItem("high-fives-seal", ((1600 + 1) * 7919).toString(36));
  localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found: ["high-five-25", "high-five-100", "high-five-400", "high-five-1600"], held: null }));
};

for (const [width, height] of [[320, 568], [360, 640], [375, 667], [390, 844], [414, 896]]) {
  test(`at ${width}x${height} the Speed Clapper's card fades into solid paper at both scroll edges, never into the sky`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(asSpeedClapper);
    await openHome(page, "/", "Speed Clapper");
    await waitForEntrance(page);
    const box = page.locator(".blurb-scroll");
    const offPaper = async (edge: "top" | "bottom") => {
      const fade = page.locator(`[data-fade=${edge}]`);
      await expect(fade).toHaveCSS("opacity", "1");
      const r = (await fade.boundingBox())!;
      const y = edge === "top" ? Math.ceil(r.y) + 1 : Math.floor(r.y + r.height) - 2;
      const inset = edge === "top" ? 24 : 4;
      const png = await page.screenshot({ clip: { x: Math.ceil(r.x) + inset, y, width: Math.floor(r.width) - 2 * inset, height: 1 } });
      return page.evaluate(async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const g = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height }).getContext("2d")!;
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, img.width, img.height).data;
        const paper = getComputedStyle(document.documentElement).getPropertyValue("--c-moonlit").trim();
        const [r, gr, b] = [1, 3, 5].map((i) => parseInt(paper.slice(i, i + 2), 16));
        let n = 0;
        for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - r) + Math.abs(d[i + 1] - gr) + Math.abs(d[i + 2] - b) > 40) n++;
        return n;
      }, `data:image/png;base64,${png.toString("base64")}`);
    };
    await expect(box).toHaveAttribute("data-more", "1");
    expect(await offPaper("bottom"), "pixels at the bottom edge that are not paper").toBe(0);
    await box.evaluate((el) => el.scrollBy(0, 80));
    expect(await offPaper("top"), "pixels at the top edge that are not paper").toBe(0);
  });
}
