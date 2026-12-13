export type SpeciesId = "bell" | "cane" | "fern" | "lantern" | "plate" | "moss" | "elder" | "cap";

export type Clock = "any" | "night" | "noon" | "dawn";

export interface Species {
  id: SpeciesId;
  name: [string, string];
  young: number;
  grown: number;
  bloom: number;
  cycle: number;
  life: number;
  germinate: number;
  thirst: number;
  sun: number;
  rot: number;
  spread: number;
  shoots: number;
  opens: Clock;
  hue: number;
  tall: number;
  glow: number;
  seeds: number;
  size: number;
}

const s = (o: Species) => o;

export const SPECIES: Record<SpeciesId, Species> = {
  bell: s({ id: "bell", name: ["Pip", "bell"], young: 0.05, grown: 0.5, bloom: 2, cycle: 5, life: 96, germinate: 0.01, thirst: 0.5, sun: 0.75, rot: 0.6, spread: 0.32, shoots: 0, opens: "any", hue: 0.47, tall: 1, glow: 0, seeds: 3, size: 1.8 }),
  fern: s({ id: "fern", name: ["Curl", "frond"], young: 0.03, grown: 1, bloom: 8, cycle: 12, life: Infinity, germinate: 0.02, thirst: 0.75, sun: 0.25, rot: 0.15, spread: 0.55, shoots: 0, opens: "dawn", hue: 0.36, tall: 1, glow: 0, seeds: 2, size: 1.6 }),
  cane: s({ id: "cane", name: ["Reed", "spire"], young: 0.1, grown: 3, bloom: 24, cycle: 18, life: Infinity, germinate: 0.05, thirst: 0.9, sun: 0.8, rot: 0, spread: 0.45, shoots: 7, opens: "any", hue: 0.12, tall: 1, glow: 0, seeds: 2, size: 1 }),
  lantern: s({ id: "lantern", name: ["Lamp", "vine"], young: 0.2, grown: 6, bloom: 18, cycle: 12, life: Infinity, germinate: 0.1, thirst: 0.5, sun: 0.45, rot: 0.4, spread: 0.6, shoots: 6, opens: "night", hue: 0.09, tall: 1, glow: 1, seeds: 2, size: 1.1 }),
  plate: s({ id: "plate", name: ["Noon", "plate"], young: 0.1, grown: 4, bloom: 12, cycle: 24, life: 240, germinate: 0.05, thirst: 0.3, sun: 1, rot: 1, spread: 0.5, shoots: 0, opens: "noon", hue: 0.13, tall: 1, glow: 0, seeds: 4, size: 1.3 }),
  moss: s({ id: "moss", name: ["Hush", "moss"], young: 0.2, grown: 6, bloom: 30, cycle: 24, life: Infinity, germinate: 0.3, thirst: 0.7, sun: 0.1, rot: 0, spread: 0.4, shoots: 0, opens: "night", hue: 0.42, tall: 1, glow: 0.5, seeds: 1, size: 1.6 }),
  elder: s({ id: "elder", name: ["Old", "wood"], young: 1, grown: 48, bloom: 150, cycle: 72, life: Infinity, germinate: 1, thirst: 0.55, sun: 0.7, rot: 0.3, spread: 1.4, shoots: 5, opens: "any", hue: 0.92, tall: 1, glow: 0, seeds: 1, size: 1 }),
  cap: s({ id: "cap", name: ["Night", "cap"], young: 0.3, grown: 3, bloom: 6, cycle: 10, life: 120, germinate: 0.5, thirst: 0.8, sun: 0, rot: 0, spread: 0.25, shoots: 0, opens: "night", hue: 0.78, tall: 1, glow: 0.7, seeds: 2, size: 1.8 }),
};

export const SOWN: SpeciesId[] = ["bell", "fern", "cane", "lantern", "plate"];
