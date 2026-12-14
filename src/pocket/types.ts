export type Shape = "gem" | "orb" | "box" | "shard" | "ring" | "disc";

export interface ModelSpec {
  shape: Shape;
  color: string;
  accent?: string;
}

export interface ItemDef {
  id: string;
  name: string;
  blurb: string;
  model: string | ModelSpec;
}

export interface PlaceDef {
  id: string;
  world: string;
}

export interface Recipe {
  a: string;
  b: string;
  makes?: string;
  unlock?: string;
  hint?: string;
  keep?: string[];
}

export interface Use {
  item: string;
  world?: string;
  place?: string;
  with?: string;
  makes?: string;
  unlock?: string;
  hint?: string;
  keep?: boolean;
  delay?: number;
  word?: string;
}

export interface Defs {
  items?: ItemDef[];
  unlocks?: ItemDef[];
  places?: PlaceDef[];
  recipes?: Recipe[];
  uses?: Use[];
  holds?: string[];
}

export interface Saved {
  v: 1;
  items: string[];
  found: string[];
  held: string | null;
}

export type Outcome = { kind: "made"; made: string[] } | { kind: "hint"; text: string } | { kind: "none" };

export interface UseContext {
  item: string;
  world: string;
  place?: string;
  rule: Use;
}

export interface PocketEvents {
  change: void;
  give: { id: string; fresh: boolean };
  take: { id: string };
  discover: { id: string; kind: "item" | "unlock"; count: number };
  combine: { a: string; b: string; outcome: Outcome };
  hint: { text: string };
  hold: { id: string | null };
  use: UseContext;
  place: { id: string; here: boolean };
  world: { id: string };
  say: { hash: string };
}
