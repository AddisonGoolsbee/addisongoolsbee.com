export type V3 = [number, number, number];

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface Bed extends Rect {
  id: string;
  top: number;
}

export const CELL = 0.5;
export const SOIL = 0.42;

export const CORRIDOR = { half: 0.7, height: 2.4, length: 8.2, jog: 2.6, bend: [-2.6, -4.6] as [number, number] };
export const ENTRY_X = CORRIDOR.jog;
export const ROOM = { x0: -8, x1: 8, z0: -28.2, z1: -8.2, wall: 2.6, ridge: 8.4 };

export const BEDS: Bed[] = [
  { id: "a", x0: -7.2, x1: -2.6, z0: -15.4, z1: -10.2, top: SOIL },
  { id: "b", x0: 2.6, x1: 7.2, z0: -15.4, z1: -10.2, top: SOIL },
  { id: "c", x0: -7.2, x1: -2.6, z0: -25.6, z1: -18.4, top: SOIL },
  { id: "d", x0: 2.6, x1: 7.2, z0: -25.6, z1: -18.4, top: SOIL },
];

export const ELDER = { x: 0, z: -17.4, r: 1.5, top: 0.5 };
export const POND = { x: 0, z: -25.2, r: 1.9, level: 0.22, depth: 0.7 };

export const PERGOLA = { x0: -7.4, x1: -2.4, z0: -25.8, z1: -18.2, top: 2.55 };
export const SHADE: (Rect & { light: number })[] = [{ ...PERGOLA, light: 0.32 }];

export const STAND = { x: -7.55, z0: -15.5, steps: 7, rise: 0.36, depth: 0.38, width: 1.1 };
export const RAIL = { y: 6.1, z0: -9.6, z1: -26.8 };
export const HATCH = { half: 0.6, z0: -28.2, z1: -26.0 };
export const LEDGE = { half: 0.6, z0: -28.2, z1: -26.2, top: 6.15, crates: [[-27.6, -27.0, 7.0], [-28.2, -27.6, 7.85]] as [number, number, number][] };
export const CATWALK = { half: 0.8, deck: 8.62, z0: HATCH.z1, z1: -8.3, rail: 1.8 };
export const HANGING: V3[] = [[-5.0, 3.35, -24.6], [-3.2, 4.15, -26.2], [-1.3, 4.95, -25.4]];
export const NEST: V3 = [-2.9, PERGOLA.top + 0.07, -22.0];

export const DOOR = { width: 1.2, height: 2.2 };

export const inRect = (r: Rect, x: number, z: number, pad = 0) => x >= r.x0 - pad && x <= r.x1 + pad && z >= r.z0 - pad && z <= r.z1 + pad;

export const bedAt = (x: number, z: number) => BEDS.find((b) => inRect(b, x, z)) ?? null;

export const inElder = (x: number, z: number) => Math.hypot(x - ELDER.x, z - ELDER.z) < ELDER.r - 0.12;
export const inPond = (x: number, z: number) => Math.hypot(x - POND.x, z - POND.z) < POND.r - 0.15;

export function soilTop(x: number, z: number) {
  const bed = bedAt(x, z);
  if (bed) return bed.top;
  if (inElder(x, z)) return ELDER.top;
  return null;
}

export const COLS = Math.round((ROOM.x1 - ROOM.x0) / CELL);
export const ROWS = Math.round((ROOM.z1 - ROOM.z0) / CELL);

export function cellAt(x: number, z: number) {
  if (soilTop(x, z) === null) return -1;
  const c = Math.floor((x - ROOM.x0) / CELL);
  const r = Math.floor((z - ROOM.z0) / CELL);
  if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return -1;
  return r * COLS + c;
}

export const cellCenter = (i: number): [number, number] => [ROOM.x0 + ((i % COLS) + 0.5) * CELL, ROOM.z0 + (Math.floor(i / COLS) + 0.5) * CELL];

export const SOIL_CELLS: number[] = Array.from({ length: COLS * ROWS }, (_, i) => i).filter((i) => {
  const [x, z] = cellCenter(i);
  return cellAt(x, z) === i;
});

export function shadeAt(x: number, z: number) {
  let light = 1;
  for (const s of SHADE) if (inRect(s, x, z)) light = Math.min(light, s.light);
  return light;
}
