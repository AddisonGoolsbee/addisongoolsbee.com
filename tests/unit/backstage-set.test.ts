import { describe, expect, it } from "vitest";
import type { Layer } from "../../src/features/backstage/discover";
import { bounds, LOOSE } from "../../src/features/backstage/looseItems";
import { apply, planeToScreen } from "../../src/features/backstage/plane";
import { placeLabel, plan } from "../../src/features/backstage/set";
import { stageMetrics } from "../../src/features/backstage/spring";

const card: Layer = {
  index: 0,
  kind: "flat",
  z: 300,
  label: "CARD, MOONLIT",
  rect: { x: 600, y: 100, w: 500, h: 500 },
  radius: "0px",
  images: [],
  props: [],
  wire: null,
  stars: [],
};

const TALLY_W = 13.4;
const SIZES = [
  [1440, 900],
  [1280, 800],
  [390, 844],
  [320, 568],
];

describe.each(SIZES)("the set at %ix%i", (W, H) => {
  const m = stageMetrics(W, H);
  const p = plan(m, [card]);
  const screen = (x: number, y: number, z = p.z) => apply(planeToScreen(m, Math.PI, z), x, y);

  it("stands the case, table and door on the floor inside the screen", () => {
    for (const [r, z] of [
      [p.roadCase, p.z],
      [p.table, p.z],
      [p.door.rect, p.door.z],
    ] as const) {
      const a = screen(r.x, r.y, z);
      const b = screen(r.x + r.w, r.y + r.h, z);
      expect(a.x).toBeGreaterThanOrEqual(-1);
      expect(b.x).toBeLessThanOrEqual(W + 1);
      expect(a.y).toBeGreaterThan(0);
      expect(b.y).toBeLessThanOrEqual(H + 0.5);
      expect(b.y).toBeGreaterThan(H - 60);
    }
  });

  it("gives every loose prop its own room on a surface and keeps it on screen", () => {
    const placed = LOOSE.filter((d) => p.spots[d.id]).map((d) => {
      const s = p.spots[d.id]!;
      const w = (d.w || TALLY_W) * p.k;
      const h = (d.h || bounds(d.shapes).h || 3) * p.k;
      return { id: d.id, x0: s.x - w / 2, x1: s.x + w / 2, y0: s.y - h, y1: s.y };
    });
    expect(placed.map((q) => q.id)).toEqual(expect.arrayContaining(["jug", "ghost", "tally", "sandbag-a", "basket", "soap"]));
    for (const q of placed) {
      expect(q.x0).toBeGreaterThanOrEqual(p.sides[0]);
      expect(q.x1).toBeLessThanOrEqual(p.sides[1]);
      expect(screen(q.x0, q.y1).y).toBeLessThanOrEqual(H + 0.5);
    }
    for (const a of placed)
      for (const b of placed) {
        if (a === b) continue;
        const overlap = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.5 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.5;
        expect(overlap, `${a.id} overlaps ${b.id}`).toBe(false);
      }
  });

  it("keeps loose props out of the solid scenery", () => {
    for (const d of LOOSE) {
      const s = p.spots[d.id];
      if (!s) continue;
      const w = (d.w || TALLY_W) * p.k;
      const h = (d.h || 3) * p.k;
      for (const r of p.solids) {
        const overlap = Math.min(s.x + w / 2, r.x + r.w) - Math.max(s.x - w / 2, r.x) > 0.5 && Math.min(s.y, r.y + r.h) - Math.max(s.y - h, r.y) > 0.5;
        expect(overlap, `${d.id} inside a solid`).toBe(false);
      }
    }
  });
});

describe("placeLabel", () => {
  it("leaves a clear label where it is", () => {
    expect(placeLabel(500, 60, 100, 120, 1280, [{ x0: 700, x1: 760, y0: 90, y1: 150 }])).toBe(0);
  });

  it("slides a label off a hung planet to whichever side has room", () => {
    expect(placeLabel(640, 70, 150, 165, 1280, [{ x0: 695, x1: 793, y0: 153, y1: 249 }])).toBe(695 - 12 - 70 - 640);
    expect(placeLabel(140, 70, 150, 165, 1280, [{ x0: 120, x1: 180, y0: 140, y1: 200 }])).toBe(180 + 12 + 70 - 140);
  });

  it("keeps a label inside the screen and clear of the curtain strips", () => {
    expect(placeLabel(20, 70, 0, 10, 390, [])).toBeCloseTo(70 + 390 * 0.08 - 20, 6);
  });
});
