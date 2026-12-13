import { describe, expect, it } from "vitest";
import { BORDER, CAP, layout, shortestAngle, START, TAU, wrap, type Item } from "../../src/worlds/projects/sphere";

const items = (n: number): Item[] => Array.from({ length: n }, (_, i) => ({ weight: (i * 7919) % 97, time: 1_000_000 + i * 86400 * ((i % 5) + 1) }));

describe("picture sphere layout", () => {
  for (const n of [1, 12, 41, 60, 92, 300]) {
    it(`gives each of ${n} projects its own slot, clear of every other and of the gap`, () => {
      const l = layout(items(n));
      expect(l.slots).toHaveLength(n);
      const all = [...l.slots, l.gap];
      for (let i = 0; i < all.length; i++)
        for (let j = i + 1; j < all.length; j++) {
          const a = all[i];
          const b = all[j];
          if (a.row !== b.row) continue;
          const row = l.rows[a.row];
          const room = (row.w + 2 * BORDER * row.h) / Math.cos(Math.abs(row.lat) + row.h * (0.5 + BORDER));
          expect(Math.abs(shortestAngle(a.lon, b.lon)), `${i} ${j}`).toBeGreaterThanOrEqual(room * 0.999);
        }
      for (let r = 1; r < l.rows.length; r++) {
        const [a, b] = [l.rows[r - 1], l.rows[r]];
        expect(b.lat - b.h * (0.5 + BORDER), String(r)).toBeGreaterThan(a.lat + a.h * (0.5 + BORDER));
      }
    });
  }

  it("tiles the whole sphere, up to a small cap at each pole", () => {
    for (const n of [12, 41, 92, 300]) {
      const { rows } = layout(items(n));
      const top = rows[rows.length - 1];
      const bottom = rows[0];
      expect(top.lat + top.h / 2, String(n)).toBeCloseTo(Math.PI / 2 - CAP, 3);
      expect(bottom.lat - bottom.h / 2, String(n)).toBeCloseTo(-(Math.PI / 2 - CAP), 3);
      expect(rows.some((r) => Math.abs(r.lat) < 1e-9), String(n)).toBe(true);
    }
  });

  it("keeps pictures as big as the count allows, and smaller toward the poles", () => {
    const h = (n: number) => Math.max(...layout(items(n)).rows.map((r) => r.h));
    expect(h(12)).toBeGreaterThan(h(60));
    expect(h(60)).toBeGreaterThan(h(300));
    expect(h(300)).toBeGreaterThan(0.09);
    const { rows } = layout(items(41));
    const equator = rows.find((r) => Math.abs(r.lat) < 1e-9)!;
    expect(rows[0].h).toBeLessThan(equator.h);
  });

  it("puts heavier projects nearer the equator", () => {
    const list = items(41);
    const l = layout(list);
    for (let i = 0; i < list.length; i++)
      for (let j = 0; j < list.length; j++)
        if (list[i].weight > list[j].weight) expect(Math.abs(l.slots[i].lat), `${i} ${j}`).toBeLessThanOrEqual(Math.abs(l.slots[j].lat) + 1e-9);
  });

  it("runs time left to right around every row, with the seam behind the starting view", () => {
    const list = items(60);
    const l = layout(list);
    const seam = START.yaw + Math.PI;
    l.rows.forEach((_, r) => {
      const row = list.map((it, i) => ({ it, s: l.slots[i] })).filter((x) => x.s.row === r);
      const times = row.sort((a, b) => wrap(a.s.lon - seam) - wrap(b.s.lon - seam)).map((x) => x.it.time);
      expect(times, String(r)).toEqual([...times].sort((a, b) => a - b));
    });
    const equator = l.rows.findIndex((r) => Math.abs(r.lat) < 1e-9);
    const mid = list.map((it, i) => ({ it, s: l.slots[i] })).filter((x) => x.s.row === equator).sort((a, b) => Math.abs(shortestAngle(a.s.lon, START.yaw)) - Math.abs(shortestAngle(b.s.lon, START.yaw)))[0];
    const ranks = [...list].sort((a, b) => a.time - b.time);
    expect(Math.abs(ranks.indexOf(mid.it) / list.length - 0.5)).toBeLessThan(0.25);
    expect(Math.abs(shortestAngle(mid.s.lon, START.yaw))).toBeLessThan(TAU / 12);
  });

  it("leaves the missing star its own empty slot high in the sky", () => {
    for (const n of [20, 41, 120, 300]) {
      const { gap, slots } = layout(items(n));
      expect(gap.lat, String(n)).toBeGreaterThan(0.6);
      expect(gap.lat, String(n)).toBeLessThan(1.0);
      expect(slots.some((s) => s.row === gap.row && Math.abs(shortestAngle(s.lon, gap.lon)) < 1e-6), String(n)).toBe(false);
    }
  });
});
