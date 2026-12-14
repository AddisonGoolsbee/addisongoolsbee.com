import type { PaletteName } from "../../../palette";
import { rgb, type RGB } from "../../../engine/style/shapes";

export const mix = (a: PaletteName, b: PaletteName, t: number): RGB => {
  const x = rgb(a);
  const y = rgb(b);
  return [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t];
};
