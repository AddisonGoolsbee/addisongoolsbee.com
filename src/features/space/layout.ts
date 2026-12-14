export interface Home {
  x: number;
  y: number;
  r: number;
}

export type PlanetId = "moon" | "ring" | "berry";

export function portraitBox(w: number, h: number, size = 1) {
  const wide = w >= 640;
  const frameW = ((w * 5) / 6) * size;
  const frameH = h * 0.9 * size;
  const height = Math.min(frameW * (wide ? 1 : 5 / 6) * PORTRAIT_ASPECT, frameH);
  const width = height / PORTRAIT_ASPECT;
  const left = (wide ? portraitX(w, h) : w / 2) - width / 2;
  const top = h + FRAME_DROP - height;
  return { left, top, width, height };
}

export function layout(w: number, h: number, party: boolean, size = 1): Record<PlanetId, Home> {
  const m = Math.min(w, h) * size;
  const face = portraitBox(w, h, size);
  const moon = { x: face.left + face.width * 0.31, y: face.top + face.height * 0.075, r: face.width * 0.056 };
  if (w < 640) {
    return party
      ? { moon, ring: { x: w * 0.72, y: h * 0.2, r: m * 0.075 }, berry: { x: w * 0.22, y: h * 0.33, r: m * 0.05 } }
      : { moon, ring: { x: w * 0.93, y: h * 0.86, r: m * 0.06 }, berry: { x: w * 0.1, y: h * 0.77, r: m * 0.055 } };
  }
  const card = cardSpan(w, h);
  return {
    moon,
    ring: party ? { x: w * 0.13, y: h * 0.3, r: m * 0.048 } : { x: card.right - w * 0.1, y: h * 0.92, r: m * 0.048 },
    berry: w - card.right > m * 0.5 ? { x: (card.right + w) / 2, y: h * 0.22, r: m * 0.048 } : { x: card.left + h * 0.27, y: h * 0.935, r: m * 0.048 },
  };
}

export const PORTRAIT_ASPECT = 2233 / 2598;
const EAR = 0.2;
const FRAME_DROP = 4;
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
