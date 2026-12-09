export const TRAITS = {
  shape: ["dome", "bell", "flat", "funnel", "cone"],
  color: ["ivory", "ochre", "rust", "crimson", "violet", "slate"],
  spots: ["smooth", "spotted"],
  underside: ["gills", "pores", "teeth"],
  ring: ["bare", "ringed"],
  stem: ["slender", "stout", "bulb"],
  bruise: ["none", "blue", "red"],
  substrate: ["moss", "wood", "leaves"],
} as const;

export type TraitKey = keyof typeof TRAITS;
export type Traits = { [K in TraitKey]: (typeof TRAITS)[K][number] };

export const TRAIT_KEYS = Object.keys(TRAITS) as TraitKey[];

export const TIER: Record<TraitKey, number> = {
  color: 1,
  shape: 1,
  spots: 2,
  substrate: 2,
  stem: 2,
  underside: 3,
  ring: 3,
  bruise: 4,
};

const LABELS: { [K in TraitKey]: Record<Traits[K], string> } = {
  shape: { dome: "dome cap", bell: "bell cap", flat: "flat cap", funnel: "funnel cap", cone: "pointed cap" },
  color: { ivory: "ivory", ochre: "ochre", rust: "rust", crimson: "crimson", violet: "violet", slate: "slate blue" },
  spots: { smooth: "smooth cap", spotted: "spotted cap" },
  underside: { gills: "gills", pores: "pores", teeth: "teeth" },
  ring: { bare: "no ring", ringed: "ring on stem" },
  stem: { slender: "slender stem", stout: "stout stem", bulb: "bulb at base" },
  bruise: { none: "never bruises", blue: "bruises blue", red: "bruises red" },
  substrate: { moss: "on moss", wood: "on wood", leaves: "in leaf litter" },
};

export const describe = (key: TraitKey, traits: Traits): string => (LABELS[key] as Record<string, string>)[traits[key]];

export const CAP_HEX: Record<Traits["color"], string> = {
  ivory: "#efe4cc",
  ochre: "#d99a2b",
  rust: "#b4501f",
  crimson: "#c21f35",
  violet: "#7b4cb0",
  slate: "#557ea6",
};

export const BRUISE_HEX: Record<Traits["bruise"], string> = {
  none: "#8a7a66",
  blue: "#1f3fa8",
  red: "#9c1420",
};

export function distance(a: Traits, b: Traits) {
  let d = 0;
  for (const key of TRAIT_KEYS) if (a[key] !== b[key]) d++;
  return d;
}

export const sameTraits = (a: Traits, b: Traits) => distance(a, b) === 0;

export const differingKeys = (a: Traits, b: Traits) => TRAIT_KEYS.filter((key) => a[key] !== b[key]);
