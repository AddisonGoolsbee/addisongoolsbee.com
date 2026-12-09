import { describe, expect, it } from "vitest";
import { decode, type RawData } from "../../src/worlds/projects/data";
import raw from "../../src/worlds/projects/data/projects.json";
import {
  angles,
  buildLayout,
  direction,
  lonOf,
  MAX_LAT,
  nearestEarlier,
  pOfLon,
  regionAt,
  SEAM,
  spread,
  TAU,
} from "../../src/worlds/projects/layout";
import { GAP_LAT, GAP_LON } from "../../src/worlds/projects/scene";
import { createTimeline } from "../../src/worlds/projects/timeline";

const projects = decode(raw as RawData);
const start = Date.UTC(2019, 0, 1) / 1000;
const timeline = createTimeline(projects.commits.map((c) => c.time), start, projects.generated);
const layout = buildLayout(projects, timeline);

describe("timeline", () => {
  it("warps time monotonically from 0 to 1 and back", () => {
    expect(timeline.warp(0)).toBe(0);
    expect(timeline.warp(1)).toBe(1);
    let prev = -1;
    for (let u = 0; u <= 1; u += 0.001) {
      const p = timeline.warp(u);
      expect(p).toBeGreaterThan(prev);
      expect(timeline.unwarp(p)).toBeCloseTo(u, 6);
      prev = p;
    }
  });

  it("gives busy stretches more room than quiet ones", () => {
    const quiet = timeline.toU(Date.UTC(2022, 6, 1) / 1000);
    const busy = timeline.toU(Date.UTC(2023, 9, 15) / 1000);
    const width = (u: number) => timeline.warp(u + 0.005) - timeline.warp(u);
    expect(width(busy)).toBeGreaterThan(width(quiet) * 2);
  });

  it("lists each new year inside the range", () => {
    expect(timeline.years.map((y) => y.year)).toEqual([2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]);
    expect(timeline.years[0].u).toBe(0);
  });
});

describe("sphere math", () => {
  it("round trips longitude and latitude through a direction", () => {
    for (const [lon, lat] of [[0.3, 0.2], [3.1, -0.9], [6.0, 0.0], [1.57, 1.2]]) {
      const [x, y, z] = direction(lon, lat);
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 9);
      const back = angles(x * 5, y * 5, z * 5);
      expect(back.lon).toBeCloseTo(lon, 9);
      expect(back.lat).toBeCloseTo(lat, 9);
    }
  });

  it("looks down -z at longitude 0 and leaves a seam between now and the start", () => {
    expect(direction(0, 0)).toEqual([0, 0, -1]);
    expect(lonOf(0)).toBeCloseTo(SEAM / 2);
    expect(lonOf(1)).toBeCloseTo(TAU - SEAM / 2);
    expect(pOfLon(lonOf(0.42))).toBeCloseTo(0.42);
  });

  it("spreads crowded points to a minimum gap inside bounds", () => {
    const out = spread([1, 1, 1, 1, 2], 0.5, 2.5, 0.1);
    for (let i = 1; i < out.length; i++) expect(out[i] - out[i - 1]).toBeGreaterThanOrEqual(0.1 - 1e-12);
    expect(out[4]).toBeCloseTo(2);
    const squeezed = spread([1, 1, 1, 1, 1], 0.95, 1.05, 0.1);
    expect(squeezed[0]).toBeGreaterThanOrEqual(0.95 - 1e-12);
    expect(squeezed[4]).toBeLessThanOrEqual(1.05 + 1e-12);
  });

  it("links each point to its nearest earlier point", () => {
    const pts = [0, 1, 0.1, 1.2].map((lon) => ({ lon, lat: 0, depth: 1 }));
    expect([...nearestEarlier(pts)]).toEqual([-1, 0, 0, 1]);
  });
});

describe("layout on the real history", () => {
  it("places every repo without overlaps and inside the band", () => {
    const { regions } = layout;
    expect(regions).toHaveLength(projects.repos.length);
    for (const r of regions) {
      expect(Math.abs(r.lat) + r.height / 2).toBeLessThanOrEqual(MAX_LAT);
      expect(r.lon0).toBeGreaterThan(0);
      expect(r.lon1).toBeLessThan(TAU);
    }
    for (let i = 0; i < regions.length; i++) {
      for (let j = i + 1; j < regions.length; j++) {
        const a = regions[i];
        const b = regions[j];
        const lonOverlap = a.lon0 < b.lon1 && b.lon0 < a.lon1;
        const latOverlap = Math.abs(a.lat - b.lat) < (a.height + b.height) / 2;
        expect(lonOverlap && latOverlap, `${projects.repos[i].name} overlaps ${projects.repos[j].name}`).toBe(false);
      }
    }
  });

  it("gives the biggest project the equator and bigger projects taller regions", () => {
    const biggest = [...projects.repos].sort((a, b) => b.commits.length - a.commits.length)[0];
    expect(layout.regions[biggest.index].lat).toBeCloseTo(0, 12);
    const tiny = projects.repos.find((r) => r.commits.length === 1)!;
    expect(layout.regions[biggest.index].height).toBeGreaterThan(layout.regions[tiny.index].height * 2);
  });

  it("keeps commits inside their region and in time order", () => {
    projects.repos.forEach((repo) => {
      const region = layout.regions[repo.index];
      const placed = layout.placed[repo.index];
      expect(placed).toHaveLength(repo.commits.length);
      placed.forEach((p, i) => {
        expect(p.lon).toBeGreaterThanOrEqual(region.lon0);
        expect(p.lon).toBeLessThanOrEqual(region.lon1);
        expect(Math.abs(p.lat - region.lat)).toBeLessThanOrEqual(region.height / 2);
        if (i) expect(p.lon).toBeGreaterThan(placed[i - 1].lon);
      });
    });
  });

  it("puts each year's commits after that year's meridian", () => {
    for (const c of projects.commits) {
      const year = new Date(c.time * 1000).getUTCFullYear();
      const meridian = lonOf(timeline.warp(timeline.toU(Date.UTC(year, 0, 1) / 1000)));
      const region = layout.regions[c.repo];
      if (region.lon1 - region.lon0 > 0.2) expect(layout.placed[c.repo][c.index].lon).toBeGreaterThan(meridian - 0.08);
    }
  });

  it("finds the region under a point on the shell", () => {
    for (const r of layout.regions) {
      expect(regionAt(layout.regions, (r.lon0 + r.lon1) / 2, r.lat)).toBe(r.repo);
    }
    expect(regionAt(layout.regions, 0, 0)).toBe(-1);
    expect(regionAt(layout.regions, 1, MAX_LAT + 0.2)).toBe(-1);
  });

  it("lights every blob during its own repo's history", () => {
    for (const b of layout.blobs) {
      const repo = projects.repos[b.repo];
      expect(b.u0).toBeGreaterThanOrEqual(timeline.toU(repo.first) - 1e-9);
      expect(b.u1).toBeLessThanOrEqual(timeline.toU(repo.last) + 1e-9);
      expect(b.u1).toBeGreaterThanOrEqual(b.u0);
    }
  });
});

describe("the missing star", () => {
  it("sits east of the seam, high up, in sky no commit reaches", () => {
    expect(GAP_LON).toBeGreaterThan(lonOf(0));
    expect(GAP_LAT).toBeGreaterThan(0.8);
    const gap = direction(GAP_LON, GAP_LAT);
    const nearest = Math.min(
      ...layout.placed.flat().map((place) => {
        const d = direction(place.lon, place.lat);
        return Math.acos(Math.min(1, d[0] * gap[0] + d[1] * gap[1] + d[2] * gap[2]));
      }),
    );
    expect(nearest).toBeGreaterThan(0.06);
  });
});
