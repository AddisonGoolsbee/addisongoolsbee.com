export const PORTRAIT_ASPECT = 2598 / 2233;
export const SANDWICH_LIFT = 0.035;

export function sandwichFit(boxW: number, boxH: number, aspect: number) {
  const lift = boxH * SANDWICH_LIFT;
  const ph = Math.min(boxH, boxW / PORTRAIT_ASPECT);
  const area = ph * PORTRAIT_ASPECT * ph;
  let width = Math.sqrt(area * aspect);
  const k = Math.min(1, boxW / width, (boxH - lift) / (width / aspect));
  width *= k;
  return { width, height: width / aspect, lift };
}
