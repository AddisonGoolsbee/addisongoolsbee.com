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
      : { ring: { x: w * 0.93, y: h * 0.86, r: m * 0.06 }, berry: { x: w * 0.1, y: h * 0.77, r: m * 0.055 } };
  }
  const card = cardSpan(w, h);
  return {
    ring: party ? { x: w * 0.13, y: h * 0.3, r: m * 0.048 } : { x: card.right - w * 0.1, y: h * 0.92, r: m * 0.048 },
    berry: w - card.right > m * 0.5 ? { x: (card.right + w) / 2, y: h * 0.22, r: m * 0.048 } : { x: card.left + h * 0.27, y: h * 0.935, r: m * 0.048 },
  };
}

export const portraitX = (w: number, h: number) => Math.min(w * 0.22, h * 0.36);

export function cardSpan(w: number, h: number) {
  const left = Math.min(portraitX(w, h) + h * 0.31, w * 0.45);
  const max = w >= 1536 && h >= 1000 ? 864 : 768;
  return { left, right: Math.min(left + max, w * 0.95) };
}
