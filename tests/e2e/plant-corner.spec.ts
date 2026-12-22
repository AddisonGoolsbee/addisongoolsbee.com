import { ALL_KEYS, test, expect } from "../support/fixtures";
import { openHome } from "../support/site";

const SIZES = ["1280x800", "1366x768", "1440x900", "1512x982", "1536x864", "1680x1050", "1728x1117", "1920x1080", "2560x1440", "1024x768", "1180x820", "820x1180", "768x1024", "430x932", "390x844", "375x667", "360x800"];
const SNUG = 4;
const FLUSH = [6, 16];
const behindCap = (w: number, h: number) => (w < 640 ? Infinity : w >= 1024 && w > h ? 16 : 32);

const spacing = () => {
  const canvas = document.querySelector<HTMLCanvasElement>("[data-testid=plant]")!;
  const box = canvas.getBoundingClientRect();
  const copy = Object.assign(document.createElement("canvas"), { width: canvas.width, height: canvas.height });
  const g = copy.getContext("2d")!;
  g.drawImage(canvas, 0, 0);
  const d = g.getImageData(0, 0, canvas.width, canvas.height).data;
  const W = canvas.width;
  let left = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  let beside = Infinity;
  const sx = box.width / W;
  const sy = box.height / canvas.height;
  const card = document.querySelector("[data-testid=blurb]")!.getBoundingClientRect();
  for (let i = 3; i < d.length; i += 4)
    if (d[i] > 8) {
      const p = (i - 3) / 4;
      const y = box.top + Math.floor(p / W) * sy;
      left = Math.min(left, p % W);
      right = Math.max(right, p % W);
      bottom = Math.max(bottom, Math.floor(p / W));
      if (y >= card.top && y <= card.bottom) beside = Math.min(beside, p % W);
    }
  const floor = document.querySelector("[data-testid=backstage-corner]")?.getBoundingClientRect().top ?? innerHeight;
  return {
    behind: beside === Infinity ? null : Math.round(card.right - (box.left + beside * sx)),
    edge: Math.round(innerWidth - (box.left + (right + 1) * sx)),
    bottom: Math.round(floor - (box.top + (bottom + 1) * sy)),
  };
};

for (const size of SIZES)
  test(`the Clappy Plant stands flush in the bottom right corner a tiny gap in from the edge, reaching only a little behind the card, at ${size}`, { tag: "@draw" }, async ({ page }) => {
    test.setTimeout(90_000);
    const [width, height] = size.split("x").map(Number);
    await page.setViewportSize({ width, height });
    for (const corner of [true, false])
      for (const n of [25, 2000, 100_000]) {
        await page.addInitScript(
          ([n, keys]) => {
            localStorage.setItem("high-fives", String(n));
            localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
            localStorage.setItem("keys", JSON.stringify({ v: 1, keys }));
          },
          [n, corner ? ALL_KEYS : ALL_KEYS.filter((k) => k !== "backstage")] as const,
        );
        await openHome(page);
        await expect(page.getByTestId("backstage-corner")).toHaveCount(corner ? 1 : 0);
        await expect(page.getByTestId("plant")).toHaveAttribute("data-entering", "0", { timeout: 20_000 });
        const at = `${size} ${n} claps${corner ? " on the corner entrance" : ""}`;
        const placed = async () => {
          const gap = await page.evaluate(spacing);
          const behind = gap.behind === null || gap.behind <= behindCap(width, height);
          return behind && gap.edge >= FLUSH[0] && gap.edge <= FLUSH[1] && gap.bottom >= 0 && gap.bottom <= SNUG ? "placed" : JSON.stringify(gap);
        };
        await expect.poll(placed, { message: at }).toBe("placed");
      }
  });
