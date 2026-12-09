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
  "gold-deep": "#b98a00",
  go: "#7fe283",
  berry: "#ff4d6d",
  crystal: "#6fe9ff",
  portal: "#a26bff",
  moon: "#fff1c9",
  turquoise: "#115e59",
  space: "#05070f",
  starlight: "#e8edff",
  moonlit: "#f3f2ee",
  "moonlit-hi": "#fbfbf9",
} as const;

export type PaletteName = keyof typeof palette;

export const rgb = (name: PaletteName): [number, number, number] => {
  const hex = palette[name];
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
};
