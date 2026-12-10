import { describe, expect, it } from "vitest";
import { CEILING_CM, moodOf, placard } from "../../src/worlds/arcade/games/jugs/placard";
import { dealJugs, forecastFor, gustProfile, SUPPLY } from "../../src/worlds/arcade/games/jugs/queue";
import { seeded } from "../../src/worlds/arcade/games/jugs/rng";
import { POINTS, scorePiece } from "../../src/worlds/arcade/games/jugs/score";
import type { Features } from "../../src/worlds/arcade/games/jugs/structure";

const hang = (cm: number) => ({ x: 86 + cm * 2, y: -40, edge: 86, cm });

const features = (over: Partial<Features> = {}): Features => ({
  heightCm: 0,
  standing: 0,
  overhangs: [],
  corners: 0,
  inverted: 0,
  bridges: 0,
  heavyOverLight: 0,
  gildedTop: false,
  ...over,
});

describe("scoring", () => {
  it("scores nothing when nothing stands", () => {
    expect(scorePiece(features(), 3, 0, 0)).toEqual({ lines: [], total: 0 });
  });

  it("pays for height and gallons", () => {
    const { lines, total } = scorePiece(features({ heightCm: 147, standing: 3 }), 3, 2, 3);
    expect(lines.map((l) => l.label)).toEqual(["Height 1.47 m", "15 gallons standing"]);
    expect(total).toBe(147 * POINTS.perCm + 3 * POINTS.perJug);
  });

  it("adds every style bonus", () => {
    const f = features({
      heightCm: 100,
      standing: 4,
      overhangs: [hang(12), hang(8)],
      corners: 1,
      inverted: 2,
      bridges: 1,
      heavyOverLight: 1,
      gildedTop: true,
    });
    const { total, lines } = scorePiece(f, 5, 4, 4);
    expect(lines).toHaveLength(8);
    expect(total).toBe(1000 + 200 + 20 * 15 + 250 + 300 + 200 + 200 + 500);
  });

  it("multiplies only when the gust took nothing", () => {
    const f = features({ heightCm: 100, standing: 2 });
    const plain = scorePiece(f, 3, 2, 2).total;
    const unmoved = scorePiece(f, 2, 2, 2);
    expect(unmoved.total).toBe(Math.round(plain * POINTS.unmoved));
    expect(unmoved.lines.at(-1)?.label).toMatch(/Unmoved/);
  });

  it("charges for every jug that did not end on the plinth, down to zero", () => {
    const f = features({ heightCm: 49, standing: 1 });
    const { lines, total } = scorePiece(f, 1, 1, 4);
    expect(lines.at(-1)).toEqual({ label: "3 jugs off the plinth", points: -3 * POINTS.perFallen });
    expect(total).toBe(Math.round((490 + 50) * POINTS.unmoved) - 3 * POINTS.perFallen);
    expect(scorePiece(features(), 0, 0, 10).total).toBe(0);
  });
});

describe("placard", () => {
  const outcome = { features: features({ heightCm: 160, standing: 4 }), placed: 5, before: 4, after: 4 };

  it("is deterministic for a seed and fills every blank", () => {
    const a = placard(outcome, seeded(42), 3);
    expect(placard(outcome, seeded(42), 3)).toEqual(a);
    expect(a.mood).toBe("tall");
    expect(a.title).not.toMatch(/[{}]/);
    expect(a.medium).toMatch(/^Five gallon jugs, tap water and /);
    expect(a.critic.length).toBeGreaterThan(10);
  });

  it("reads the outcome", () => {
    expect(moodOf({ ...outcome, features: features() })).toBe("ruin");
    expect(moodOf({ ...outcome, before: 6, after: 2, features: features({ standing: 2 }) })).toBe("collapse");
    expect(moodOf({ ...outcome, features: features({ standing: 2, gildedTop: true }) })).toBe("gilded");
    expect(moodOf({ ...outcome, features: features({ standing: 2, overhangs: [hang(9)] }) })).toBe("cantilever");
    expect(moodOf({ ...outcome, before: 1, after: 1, features: features({ standing: 1, heightCm: 49 }) })).toBe("modest");
  });

  it("never leaves a template blank across many pieces", () => {
    for (let i = 0; i < 200; i++) {
      const rand = seeded(i);
      const p = placard({ ...outcome, features: features({ standing: i % 3 }), before: i % 5, after: i % 3 }, rand, i);
      expect(p.title).not.toMatch(/[{}]/);
    }
  });
});

describe("jug supply", () => {
  it("starts with a full jug and gilds at most one", () => {
    for (let s = 0; s < 50; s++) {
      const jugs = dealJugs(seeded(s));
      expect(jugs).toHaveLength(SUPPLY);
      expect(jugs[0].kind).toBe("full");
      expect(jugs.filter((j) => j.gilded).length).toBeLessThanOrEqual(1);
      const f = forecastFor(seeded(s));
      expect(Math.abs(f.dir)).toBe(1);
      expect(f.strength).toBeGreaterThanOrEqual(2);
      expect(f.strength).toBeLessThanOrEqual(4);
    }
  });

  it("blows from nothing, peaks, and dies away", () => {
    expect(gustProfile(0)).toBe(0);
    expect(gustProfile(1)).toBe(0);
    expect(gustProfile(0.5)).toBeGreaterThan(0.7);
  });
});

describe("easter eggs", () => {
  it("notices a piece that pokes through the ceiling, and a lone jug", () => {
    expect(moodOf({ features: features({ standing: 9, heightCm: CEILING_CM + 5 }), placed: 10, before: 9, after: 9 })).toBe("orbit");
    expect(moodOf({ features: features({ standing: 1, heightCm: 49 }), placed: 1, before: 1, after: 1 })).toBe("minimal");
  });
});
