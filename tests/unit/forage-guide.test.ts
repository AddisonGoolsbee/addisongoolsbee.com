import { describe, expect, it } from "vitest";
import { byLook, classify, closestEdible, EDIBLE_COUNT, generateGuide, twinsOf } from "../../src/worlds/arcade/games/forage/guide";
import { generateForest, PLAY_RADIUS, segmentDistance } from "../../src/worlds/arcade/games/forage/forest";
import { differingKeys, distance, TRAIT_KEYS, TRAITS } from "../../src/worlds/arcade/games/forage/traits";

const seeds = Array.from({ length: 60 }, (_, i) => i * 7919 + 13);

describe("forage field guide", () => {
  it("is reproducible from its seed", () => {
    expect(generateGuide(42)).toEqual(generateGuide(42));
    expect(generateGuide(42)).not.toEqual(generateGuide(43));
  });

  it("lists distinct edible species with deadly twins one detail away", () => {
    for (const seed of seeds) {
      const guide = generateGuide(seed);
      expect(guide.edible).toHaveLength(EDIBLE_COUNT);
      expect(new Set(guide.species.map((s) => s.name)).size).toBe(guide.species.length);
      expect(new Set(guide.edible.map((s) => s.traits.color)).size).toBe(EDIBLE_COUNT);
      for (const a of guide.species) {
        for (const key of TRAIT_KEYS) expect(TRAITS[key]).toContain(a.traits[key]);
        for (const b of guide.species) if (a !== b) expect(distance(a.traits, b.traits)).toBeGreaterThan(0);
      }
      for (const edible of guide.edible) {
        const twins = twinsOf(guide, edible);
        expect(twins).toHaveLength(3);
        expect(new Set(twins.map((t) => t.differs)).size).toBe(3);
        for (const twin of twins) {
          expect(twin.deadly).toBe(true);
          expect(differingKeys(edible.traits, twin.traits)).toEqual([twin.differs]);
          expect(twin.name.endsWith(edible.name)).toBe(true);
          for (const other of guide.edible) if (other !== edible) expect(distance(other.traits, twin.traits)).toBeGreaterThanOrEqual(2);
        }
      }
    }
  });
});

describe("forage death card", () => {
  it("names the edible a twin copies and the one detail that was off", () => {
    for (const seed of seeds) {
      const guide = generateGuide(seed);
      for (const twin of guide.twins) {
        const match = closestEdible(guide, twin.traits);
        expect(match.species.id).toBe(twin.parent);
        expect(match.off).toEqual([twin.differs]);
      }
    }
  });

  it("lists every differing detail for a stranger", () => {
    const guide = generateGuide(77);
    const traits = { ...guide.edible[0].traits, color: guide.edible[1].traits.color, stem: guide.edible[0].traits.stem === "bulb" ? "slender" : "bulb", ring: guide.edible[0].traits.ring === "bare" ? "ringed" : "bare" } as const;
    const match = closestEdible(guide, traits);
    expect(match.species).toBe(guide.edible[0]);
    expect(match.off.sort()).toEqual(["color", "ring", "stem"]);
  });

  it("puts the edible that looks alike first beside the specimen", () => {
    for (const seed of seeds) {
      const guide = generateGuide(seed);
      for (const twin of guide.twins) if (twin.tier >= 3) expect(byLook(guide, twin.traits)[0].id).toBe(twin.parent);
    }
  });
});

describe("forage forest", () => {
  it("is reproducible from its seed", () => {
    expect(generateForest(7)).toEqual(generateForest(7));
  });

  it("gives every mushroom the safety that the guide's rules imply", () => {
    for (const seed of seeds) {
      const forest = generateForest(seed);
      for (const spawn of forest.spawns) {
        const verdict = classify(forest.guide, spawn.traits);
        expect(spawn.deadly).toBe(verdict.deadly);
        expect(spawn.species).toBe(verdict.species);
        const edible = forest.guide.edible.find((e) => distance(e.traits, spawn.traits) === 0);
        expect(spawn.deadly).toBe(!edible);
        if (spawn.deadly && !spawn.species) {
          for (const e of forest.guide.edible) expect(distance(e.traits, spawn.traits)).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it("starts with every edible species within reach of the trailhead", () => {
    for (const seed of seeds) {
      const forest = generateForest(seed);
      const start = forest.spawns.filter((s) => s.emerge === 0);
      for (const edible of forest.guide.edible) {
        const near = start.filter((s) => s.species === edible && Math.hypot(s.x, s.z) < 9);
        expect(near.length, `seed ${seed} ${edible.name}`).toBeGreaterThanOrEqual(1);
      }
      expect(start.some((s) => s.deadly)).toBe(true);
    }
  });

  it("keeps mushrooms inside the woods, apart, and on wood only when they grow on wood", () => {
    for (const seed of seeds.slice(0, 20)) {
      const forest = generateForest(seed);
      expect(forest.spawns.length).toBeGreaterThan(70);
      for (const s of forest.spawns) {
        expect(Math.hypot(s.x, s.z)).toBeLessThan(PLAY_RADIUS);
        const onWood = forest.logs.some((l) => segmentDistance(l, s.x, s.z) < l.r) || forest.stumps.some((st) => Math.hypot(st.x - s.x, st.z - s.z) < st.r);
        expect(onWood).toBe(s.traits.substrate === "wood");
        expect(s.y > 0).toBe(s.traits.substrate === "wood");
        for (const t of forest.spawns) if (t !== s) expect(Math.hypot(t.x - s.x, t.z - s.z)).toBeGreaterThan(0.5);
        for (const tree of forest.trees) expect(Math.hypot(tree.x - s.x, tree.z - s.z)).toBeGreaterThan(tree.r);
      }
    }
  });
});
