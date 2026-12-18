import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { openHome, settled, waitForEntrance } from "../support/site";

const RUNGS = [25, 100, 400, 1600, 6400, 25600, 102400, 409600];

const seed = (page: Page, n: number, extra: string[]) =>
  page.addInitScript(
    ([n, found, items]) => {
      if (localStorage.getItem("high-fives") !== null) return;
      localStorage.setItem("high-fives", String(n));
      localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
      localStorage.setItem("pocket", JSON.stringify({ v: 1, items, found, held: null }));
    },
    [n, [...RUNGS.filter((r) => r <= n).map((r) => `high-five-${r}`), ...extra], [...(n >= 6400 ? ["auto-clapper"] : []), ...extra.filter((id) => id === "quiet-power-mittens")]] as const,
  );

const VIEWPORTS = [
  [360, 800],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1024, 768],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
];

const TIERS = [
  { n: 0, name: "Addison Goolsbee", narrow: 112, wide: 104 },
  { n: 1600, name: "Speed Clapper", narrow: 132, wide: 124 },
  { n: 6400, name: "Speed Clapper", narrow: 164, wide: 136 },
  { n: 25600, name: "Speed Clapper", narrow: 164, wide: 136 },
  { n: 409600, name: "Speed Clapper", narrow: 164, wide: 136, extra: ["neighbor-noise-complaint", "neighbor-cease-and-desist", "quiet-power-mittens"] },
];

for (const tier of TIERS) {
  test(`at ${tier.n.toLocaleString("en-US")} claps the clap block stays compact, centred, inside the card and keeps the count under Clap at every size`, async ({ page }) => {
    await seed(page, tier.n, tier.extra ?? []);
    await openHome(page, "/", tier.name);
    await waitForEntrance(page);
    await expect(page.getByText(/global claps$/)).toBeVisible();
    for (const [width, height] of VIEWPORTS) {
      await page.setViewportSize({ width, height });
      await settled(page, "[data-testid=clap-block]");
      const m = await page.evaluate(async () => {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const block = document.querySelector<HTMLElement>("[data-testid=clap-block]")!;
        const box = document.querySelector(".blurb-scroll")!.getBoundingClientRect();
        const gem = block.querySelector("[data-high-five]")!.getBoundingClientRect();
        const room = block.parentElement!.getBoundingClientRect();
        const stats = block.querySelector("[data-testid=clap-stats]")!.getBoundingClientRect();
        const spill = [...block.querySelectorAll("*")].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && (r.left < box.left - 0.5 || r.right > box.right + 0.5);
        }).length;
        return {
          height: Math.round(block.getBoundingClientRect().height),
          wide: getComputedStyle(block).display === "grid",
          offCentre: Math.abs(gem.left + gem.width / 2 - (room.left + room.width / 2)),
          spill,
          countBelow: stats.top - gem.bottom,
        };
      });
      const label = `${width}x${height}`;
      expect(m.height, `${label} block height`).toBeLessThanOrEqual(m.wide ? tier.wide : tier.narrow);
      expect(m.offCentre, `${label} Clap off centre`).toBeLessThanOrEqual(2);
      expect(m.spill, `${label} pieces outside the card`).toBe(0);
      expect(m.countBelow, `${label} count sits under Clap, never beside it`).toBeGreaterThanOrEqual(0);
    }
  });
}
