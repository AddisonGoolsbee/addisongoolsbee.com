import { describe, expect, it, vi } from "vitest";
import { createPocket } from "../../src/pocket/core";
import { findRecipe, matchUse, recipeOutcome } from "../../src/pocket/rules";

const store = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};

describe("pocket recipes", () => {
  const recipes = [
    { a: "dust", b: "ice", makes: "comet" },
    { a: "lint", b: "ice", hint: "wrong dust" },
    { a: "x", b: "y", unlock: "z", keep: ["x"] },
  ];

  it("finds a recipe in either order", () => {
    expect(findRecipe(recipes, "ice", "dust")?.makes).toBe("comet");
    expect(findRecipe(recipes, "dust", "ice")?.makes).toBe("comet");
    expect(findRecipe(recipes, "dust", "lint")).toBeUndefined();
  });

  it("turns a recipe into an outcome", () => {
    expect(recipeOutcome(undefined)).toEqual({ kind: "none" });
    expect(recipeOutcome(recipes[1])).toEqual({ kind: "hint", text: "wrong dust" });
    expect(recipeOutcome(recipes[0])).toEqual({ kind: "made", made: ["comet"] });
  });

  it("combines owned items, consumes them unless kept and emits the outcome", () => {
    const p = createPocket(store());
    p.register({ recipes });
    const events = vi.fn();
    p.on("combine", events);
    p.give("dust");
    expect(p.combine("dust", "ice")).toEqual({ kind: "none" });
    p.give("ice");
    expect(p.combine("dust", "dust")).toEqual({ kind: "none" });
    expect(p.combine("ice", "dust")).toEqual({ kind: "made", made: ["comet"] });
    expect(p.items()).toEqual(["comet"]);
    p.give("x");
    p.give("y");
    p.combine("x", "y");
    expect(p.items()).toEqual(["comet", "x"]);
    expect(p.found("z")).toBe(true);
    expect(events).toHaveBeenCalledTimes(2);
  });

  it("gives hints without consuming", () => {
    const p = createPocket(store());
    p.register({ recipes });
    const hints: string[] = [];
    p.on("hint", (h) => hints.push(h.text));
    p.give("lint");
    p.give("ice");
    expect(p.combine("lint", "ice").kind).toBe("hint");
    expect(p.items()).toEqual(["lint", "ice"]);
    expect(hints).toEqual(["wrong dust"]);
  });

  it("matches nothing when nothing is held", () => {
    expect(matchUse([{ item: "a" }], { held: null, world: "w", places: new Set(), has: () => true })).toBeUndefined();
  });
});
