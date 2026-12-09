export const LOADS = ["lights", "gravity", "bay", "shutters", "uv"] as const;
export type Load = (typeof LOADS)[number];

export const DRAW: Record<Load, number> = { lights: 1, gravity: 2, bay: 1, shutters: 1, uv: 1 };

export const LABEL: Record<Load, string> = {
  lights: "Cabin lights",
  gravity: "Orientation room plating",
  bay: "Cargo bay door",
  shutters: "Observation shutters",
  uv: "DO NOT",
};

export const BASE_CAPACITY = 3;
export const CELL_CAPACITY = 6;

export interface Grid {
  on: Record<Load, boolean>;
  fuse: boolean;
  cell: boolean;
}

export type FlipResult = "on" | "off" | "trip" | "dead";

export const createGrid = (fuse = false, cell = false): Grid => ({
  on: { lights: false, gravity: false, bay: false, shutters: false, uv: false },
  fuse,
  cell,
});

export const capacity = (g: Grid) => (g.cell ? CELL_CAPACITY : BASE_CAPACITY);
export const drawn = (g: Grid) => LOADS.reduce((sum, l) => sum + (g.on[l] ? DRAW[l] : 0), 0);
export const live = (g: Grid, l: Load) => g.on[l];

export function flip(g: Grid, load: Load): FlipResult {
  if (g.on[load]) {
    g.on[load] = false;
    return "off";
  }
  if (load === "uv" && !g.fuse) return "dead";
  if (drawn(g) + DRAW[load] > capacity(g)) return "trip";
  g.on[load] = true;
  return "on";
}

export const headroom = (g: Grid) => capacity(g) - drawn(g);
