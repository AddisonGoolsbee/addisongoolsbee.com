export const palette = {
  ink: "#1a2138",
  abyss: "#0a0e1f",
  night: "#121838",
  dusk: "#303f6f",
  muted: "#4f556e",
  paper: "#fff5dc",
  "paper-dim": "#efe0b8",
  cream: "#fffdf6",
  gold: "#ffcf3f",
  "gold-hi": "#ffe07a",
  "gold-lo": "#f2bd2c",
  "gold-deep": "#b98a00",
  go: "#7fe283",
  berry: "#ff4d6d",
  crystal: "#6fe9ff",
  portal: "#a26bff",
  moon: "#fff1c9",
  turquoise: "#115e59",
  "turquoise-deep": "#0b4743",
  space: "#05070f",
  starlight: "#e8edff",
  moonlit: "#f3f2ee",
  "moonlit-hi": "#fbfbf9",
  "moonlit-lo": "#e6e5df",
  lagoon: "#2fc6b3",
  "lagoon-deep": "#1d9a8f",
  seafoam: "#a8f0dd",
  plum: "#8f55e8",
  "plum-deep": "#5e33a8",
} as const;

export type PaletteName = keyof typeof palette;

export const ramps = {
  teal: ["#a8f0dd", "#86e6d2", "#6fdfc9", "#4fd8c4", "#3fcfbb", "#2fc6b3", "#24a89b", "#1d9a8f", "#167f77", "#115e59"],
  gold: ["#fffdf6", "#ffe07a", "#ffcf3f", "#f2bd2c", "#e8ab17", "#b98a00"],
  moon: ["#fffdf6", "#fff1c9", "#efe0b8"],
  leather: ["#e0b47c", "#c99358", "#b07a40", "#8f5e2e", "#6e4522", "#4b2d16"],
  leaf: ["#c7e87f", "#a6d96a", "#86c95a", "#69b54b", "#52a043", "#3f8a3b", "#2f7333", "#245b2b"],
  clay: ["#e8a27a", "#d9875c", "#c46f45", "#a85a37", "#86452b", "#5a2f1e"],
} as const;

export const berryPlanet = {
  deep: "plum-deep",
  base: "plum",
  light: "portal",
  shard: "berry",
  moonlet: "crystal",
  belt: "ink",
  bulb: "dusk",
  lit: "cream",
} as const satisfies Record<string, PaletteName>;

export const cssVars = Object.fromEntries(Object.entries(palette).map(([name, hex]) => [`--c-${name}`, hex]));

export const rgb = (name: PaletteName): [number, number, number] => {
  const hex = palette[name];
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
};
