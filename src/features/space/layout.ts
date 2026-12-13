export interface Home {
  x: number;
  y: number;
  r: number;
}

export function layout(w: number, h: number, party: boolean, size = 1): Record<"ring" | "berry", Home> {
  const m = Math.min(w, h) * size;
  if (w < 640) {
    return party
      ? { ring: { x: w * 0.72, y: h * 0.2, r: m * 0.075 }, berry: { x: w * 0.22, y: h * 0.33, r: m * 0.05 } }
      : { ring: { x: w * 0.93, y: h * 0.86, r: m * 0.06 }, berry: { x: w * 0.07, y: h * 0.77, r: m * 0.04 } };
  }
  const cardRight = cardSpan(w, h).right;
  return {
    ring: party ? { x: w * 0.13, y: h * 0.3, r: m * 0.048 } : { x: cardRight - w * 0.1, y: h * 0.92, r: m * 0.048 },
    berry: { x: (cardRight + w) / 2, y: h * 0.15, r: m * 0.03 },
  };
}

export const PORTRAIT_ASPECT = 2233 / 2598;
const EAR = 0.2;
const FILL = 0.82;

export const portraitX = (w: number, h: number) => Math.min(w * 0.22, h * 0.36);

export const earX = (w: number, h: number) => portraitX(w, h) + EAR * Math.min((w * 5) / 6, (h * 0.9) / PORTRAIT_ASPECT);

export function cardSpan(w: number, h: number) {
  const ear = earX(w, h);
  const gap = w - ear;
  const width = Math.min(w >= 1536 && h >= 1000 ? 864 : 768, gap * FILL);
  const left = ear + (gap - width) / 2;
  return { left, right: left + width };
}
