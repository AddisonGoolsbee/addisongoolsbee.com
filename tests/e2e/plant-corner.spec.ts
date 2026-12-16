import { ALL_KEYS, test, expect } from "../support/fixtures";
import { openHome } from "../support/site";

const SIZES = ["1280x800", "1366x768", "1440x900", "1512x982", "1536x864", "1680x1050", "1728x1117", "1920x1080", "2560x1440", "1024x768", "1180x820", "820x1180", "768x1024", "430x932", "390x844", "375x667", "360x800"];
const SNUG = 4;

const potGap = () => {
  const canvas = document.querySelector<HTMLCanvasElement>("[data-testid=plant]")!;
  const box = canvas.getBoundingClientRect();
  const copy = Object.assign(document.createElement("canvas"), { width: canvas.width, height: canvas.height });
  const g = copy.getContext("2d")!;
  g.drawImage(canvas, 0, 0);
  const d = g.getImageData(0, 0, canvas.width, canvas.height).data;
  const W = canvas.width;
  const sx = box.width / W;
  const sy = box.height / canvas.height;
  const inked = (y: number) => {
    for (let x = W - 1; x >= 0; x--) if (d[(y * W + x) * 4 + 3] > 8) return x;
    return -1;
  };
  let bottom = canvas.height - 1;
  while (bottom >= 0 && inked(bottom) < 0) bottom--;
  let right = -1;
  for (let y = bottom; y >= 0 && bottom - y <= (26 * Number(canvas.dataset.fit)) / sy; y--) right = Math.max(right, inked(y));
  const corner = document.querySelector("[data-testid=backstage-corner]")?.getBoundingClientRect();
  return { right: (corner ? corner.left : innerWidth) - (box.left + (right + 1) * sx), bottom: innerHeight - (box.top + (bottom + 1) * sy) };
};

for (const size of SIZES)
  test(`the Clappy Plant's pot sits in the bottom right corner at ${size}`, { tag: "@draw" }, async ({ page }) => {
    test.setTimeout(90_000);
    const [width, height] = size.split("x").map(Number);
    await page.setViewportSize({ width, height });
    for (const corner of [true, false])
      for (const n of [25, 1000]) {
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
        const at = `${size} ${n} claps${corner ? " beside the corner entrance" : ""}`;
        const placed = async () => {
          const gap = await page.evaluate(potGap);
          return gap.right >= 0 && gap.right <= SNUG && gap.bottom >= 0 && gap.bottom <= SNUG ? "in the corner" : JSON.stringify(gap);
        };
        await expect.poll(placed, { message: at }).toBe("in the corner");
      }
  });
