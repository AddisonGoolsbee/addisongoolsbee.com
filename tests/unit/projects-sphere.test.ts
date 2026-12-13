import { describe, expect, it } from "vitest";
import { GAP_LAT, GAP_LON, grid, LAT_LIMIT, separation, shortestAngle, START } from "../../src/worlds/projects/sphere";

const overlaps = (a: { lon: number; lat: number }, b: { lon: number; lat: number }, w: number, h: number) =>
  Math.abs(a.lat - b.lat) < h * 0.999 && Math.abs(shortestAngle(a.lon, b.lon)) * Math.cos(Math.abs(a.lat) + h / 2) < w * 0.999;

describe("picture sphere grid", () => {
  for (const n of [1, 12, 60, 92, 300]) {
    it(`gives each of ${n} projects its own slot without overlaps`, () => {
      const g = grid(n);
      expect(g.slots).toHaveLength(n);
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) expect(overlaps(g.slots[i], g.slots[j], g.w, g.h), `${i} ${j}`).toBe(false);
      for (const s of g.slots) expect(Math.abs(s.lat) + g.h / 2).toBeLessThanOrEqual(LAT_LIMIT + 1e-9);
    });
  }

  it("keeps pictures as big as the count allows and still legible at a few hundred", () => {
    expect(grid(12).h).toBeGreaterThan(grid(60).h);
    expect(grid(60).h).toBeGreaterThan(grid(300).h);
    expect(grid(300).h).toBeGreaterThan(0.09);
  });

  it("puts the first slots in front of the starting view, spiralling outwards", () => {
    const d = grid(80).slots.map((s) => separation(s.lon, s.lat, START.yaw, START.pitch));
    expect(d[0]).toBeLessThan(0.05);
    expect(d).toEqual([...d].sort((a, b) => a - b));
  });

  it("leaves the missing star's patch of wall bare", () => {
    for (const n of [20, 60, 120, 300]) {
      const g = grid(n);
      const near = g.slots.filter((s) => separation(s.lon, s.lat, GAP_LON, GAP_LAT) < Math.min(g.w, g.h) * 0.6);
      expect(near, String(n)).toEqual([]);
    }
  });
});
