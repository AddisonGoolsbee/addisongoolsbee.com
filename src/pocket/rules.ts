import type { Outcome, Recipe, Use } from "./types";

export const findRecipe = (recipes: readonly Recipe[], a: string, b: string) =>
  recipes.find((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a));

export const recipeOutcome = (recipe: Recipe | undefined): Outcome => {
  if (!recipe) return { kind: "none" };
  if (recipe.hint !== undefined && !recipe.makes && !recipe.unlock) return { kind: "hint", text: recipe.hint };
  return { kind: "made", made: [recipe.makes, recipe.unlock].filter((x): x is string => !!x) };
};

export interface Situation {
  held: string | null;
  world: string;
  places: ReadonlySet<string>;
  has: (id: string) => boolean;
}

const specificity = (u: Use) => (u.place ? 4 : 0) + (u.world ? 2 : 0) + (u.with ? 1 : 0);

export function matchUse(uses: readonly Use[], s: Situation): Use | undefined {
  if (!s.held) return undefined;
  let best: Use | undefined;
  for (const u of uses) {
    if (u.item !== s.held) continue;
    if (u.world && u.world !== s.world) continue;
    if (u.place && !s.places.has(u.place)) continue;
    if (u.with && !s.has(u.with)) continue;
    if (!best || specificity(u) > specificity(best)) best = u;
  }
  return best;
}

export const consumes = (u: Use) => !u.keep && !!(u.makes || u.unlock);
