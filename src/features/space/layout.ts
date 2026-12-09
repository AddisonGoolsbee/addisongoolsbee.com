export interface Home {
  x: number;
  y: number;
  r: number;
}

export function layout(w: number, h: number, party: boolean): Record<"ring" | "berry", Home> {
  const m = Math.min(w, h);
  if (w < 640) {
    return party
      ? { ring: { x: w * 0.72, y: h * 0.2, r: m * 0.075 }, berry: { x: w * 0.22, y: h * 0.33, r: m * 0.05 } }
      : { ring: { x: w * 0.93, y: h * 0.86, r: m * 0.06 }, berry: { x: w * 0.07, y: h * 0.77, r: m * 0.04 } };
  }
  const cardRight = w >= 1536 ? w - h * 0.125 : w * 0.95;
  return {
    ring: party ? { x: w * 0.13, y: h * 0.3, r: m * 0.048 } : { x: cardRight - w * 0.1, y: h * 0.92, r: m * 0.048 },
    berry: { x: (cardRight + w) / 2, y: h * 0.15, r: m * 0.03 },
  };
}
